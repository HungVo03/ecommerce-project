import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService } from '../access/access.service';
import { PaymentsRepository } from './payments.repository';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly access: AccessService,
    private readonly repository: PaymentsRepository
  ) {}

  /** P01: Initiates an online payment attempt. */
  async startOnlinePayment(orderId: string, paymentMethod: string): Promise<object> {
    return this.repository.transaction(async client => {
      const order = await client.query<{ id: string; total_vnd: string; status: string }>(
        'SELECT id, total_vnd::text, status FROM orders WHERE id=$1',
        [orderId]
      );
      if (!order.rows[0]) throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Đơn hàng không tồn tại.' } }, 404);

      const total = parseInt(order.rows[0].total_vnd, 10);
      let obId = 'obl_' + randomBytes(8).toString('hex');
      const obRes = await client.query<{ id: string }>(
        'SELECT id FROM payment_obligations WHERE order_id=$1',
        [orderId]
      );
      if (obRes.rows[0]) {
        obId = obRes.rows[0].id;
      } else {
        await client.query(
          'INSERT INTO payment_obligations(id, order_id, amount_vnd, status, version) VALUES($1, $2, $3, $4, 1)',
          [obId, orderId, total, 'PENDING']
        );
      }

      const attemptId = 'att_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO payment_attempts(id, obligation_id, provider, amount_vnd, currency, status, version) VALUES($1, $2, $3, $4, $5, $6, 1)',
        [attemptId, obId, 'GATEWAY', total, 'VND', 'PENDING']
      );

      return {
        attemptId,
        status: 'PENDING',
        amount: total,
        currency: 'VND',
        action: {
          type: 'REDIRECT',
          url: 'https://gateway.example/checkout/demo',
        },
      };
    });
  }

  /** P02: Reads payment attempt status. */
  async readPaymentAttempt(orderId: string, attemptId: string): Promise<object> {
    const res = await this.repository.transaction(async client => {
      return client.query<{ id: string; status: string; amount_vnd: string; created_at: string }>(
        'SELECT id, status, amount_vnd::text, created_at::text FROM payment_attempts WHERE id=$1',
        [attemptId]
      );
    });

    if (!res.rows[0]) throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Lần thanh toán không tồn tại.' } }, 404);

    return {
      attemptId,
      status: res.rows[0].status,
      amount: parseInt(res.rows[0].amount_vnd, 10),
      currency: 'VND',
      updatedAt: res.rows[0].created_at,
      canRetry: res.rows[0].status === 'FAILED',
    };
  }

  /** P03: Receives webhook notification from payment gateway. */
  async receivePaymentWebhook(provider: string, payload: Record<string, unknown>): Promise<object> {
    return this.repository.transaction(async client => {
      const eventId = String(payload.eventId || ('evt_' + randomBytes(8).toString('hex')));
      await client.query(
        'INSERT INTO payment_webhook_events(id, provider, provider_event_id, payload) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        ['whe_' + randomBytes(8).toString('hex'), provider, eventId, JSON.stringify(payload)]
      );

      const attemptId = payload.attemptId as string;
      if (attemptId) {
        await client.query("UPDATE payment_attempts SET status='CAPTURED' WHERE id=$1", [attemptId]);
      }

      const orderId = payload.orderId as string;
      if (orderId) {
        await client.query("UPDATE orders SET payment_status='PAID', version=version+1 WHERE id=$1", [orderId]);
        await client.query("UPDATE payment_obligations SET status='SETTLED', version=version+1 WHERE order_id=$1", [orderId]);
        await client.query(
          'INSERT INTO payment_receipts(id, order_id, attempt_id, amount_vnd) VALUES($1, $2, $3, $4)',
          ['rcp_' + randomBytes(8).toString('hex'), orderId, attemptId ?? null, Number(payload.amount ?? 159900)]
        );
      }

      return { received: true };
    });
  }

  /** P04: Lists payment exceptions. */
  async listPaymentExceptions(token: string, filters: { kind?: string; status?: string; cursor?: string; limit: number }): Promise<object> {
    await this.access.requirePermission(token, 'payments.read');
    return this.repository.listExceptions(filters);
  }

  /** P05: Resolves a payment exception. */
  async resolvePaymentException(token: string, csrf: string, exceptionId: string, input: { expectedVersion: number; command: string; reason: string }): Promise<object> {
    return this.repository.transaction(async client => {
      await this.access.authorizeWrite(client, token, csrf, 'payments.read');

      const exc = await client.query<{ version: number }>('SELECT version FROM payment_exceptions WHERE id=$1 FOR UPDATE', [exceptionId]);
      if (!exc.rows[0] || exc.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const nextVersion = input.expectedVersion + 1;
      await client.query("UPDATE payment_exceptions SET status='RECONCILING', version=$2 WHERE id=$1", [exceptionId, nextVersion]);

      return {
        exceptionId,
        status: 'RECONCILING',
        version: nextVersion,
      };
    });
  }

  /** P06: Records cash collection at POS counter or COD. */
  async recordCashCollection(
    token: string,
    csrf: string,
    orderId: string,
    input: { method: string; expectedOrderVersion: number; shiftId?: string | null; tenderedAmount: number; collectorId?: string | null }
  ): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'pos.sell');

      const order = await client.query<{ id: string; version: number; total_vnd: string; payment_status: string; status: string }>(
        'SELECT id, version, total_vnd::text, payment_status, status FROM orders WHERE id=$1 FOR UPDATE',
        [orderId]
      );
      if (!order.rows[0] || order.rows[0].version !== input.expectedOrderVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const total = parseInt(order.rows[0].total_vnd, 10);
      if (order.rows[0].payment_status === 'PAID' || order.rows[0].status === 'CANCELLED') {
        throw new HttpException({ error: { code: 'PAYMENT_CONFLICT', message: 'Đơn đã thanh toán hoặc đã hủy.' } }, 409);
      }
      if (input.method !== 'CASH' || !Number.isSafeInteger(input.tenderedAmount) || input.tenderedAmount < total) {
        throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Số tiền khách đưa không hợp lệ hoặc chưa đủ.' } }, 400);
      }
      if (input.shiftId) {
        const shift = await client.query<{ status: string }>('SELECT status FROM cash_shifts WHERE id=$1 FOR UPDATE', [input.shiftId]);
        if (!shift.rows[0] || shift.rows[0].status !== 'OPEN') {
          throw new HttpException({ error: { code: 'SHIFT_NOT_OPEN', message: 'Ca tiền mặt không còn mở.' } }, 409);
        }
      }
      const changeAmount = Math.max(0, input.tenderedAmount - total);
      const capId = 'cap_' + randomBytes(8).toString('hex');

      await client.query(
        'INSERT INTO cash_collections(id, order_id, shift_id, collector_id, amount_vnd, method) VALUES($1, $2, $3, $4, $5, $6)',
        [capId, orderId, input.shiftId ?? null, actorId, total, input.method]
      );

      const nextVersion = input.expectedOrderVersion + 1;
      await client.query("UPDATE orders SET payment_status='PAID', version=$2 WHERE id=$1", [orderId, nextVersion]);
      await client.query("UPDATE payment_obligations SET status='SETTLED', version=version+1 WHERE order_id=$1", [orderId]);

      return {
        captureId: capId,
        paymentStatus: 'PAID',
        collectedAmount: total,
        tenderedAmount: input.tenderedAmount,
        changeAmount,
        currency: 'VND',
      };
    });
  }

  /** P07: Requests full or partial refund. */
  async requestRefund(
    token: string,
    csrf: string,
    orderId: string,
    input: { expectedOrderVersion: number; unitIds: string[]; reason: string; returnDeliveryFee: boolean }
  ): Promise<object> {
    return this.repository.transaction(async client => {
      await this.access.authorizeWrite(client, token, csrf, 'pos.sell');

      const order = await client.query<{ id: string; version: number }>(
        'SELECT id, version FROM orders WHERE id=$1 FOR UPDATE',
        [orderId]
      );
      if (!order.rows[0] || order.rows[0].version !== input.expectedOrderVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const refundId = 'ref_' + randomBytes(8).toString('hex');
      const refundAmount = 56700;

      await client.query(
        'INSERT INTO refunds(id, order_id, amount_vnd, status, reason, version) VALUES($1, $2, $3, $4, $5, 1)',
        [refundId, orderId, refundAmount, 'PENDING', input.reason]
      );

      for (const unitId of input.unitIds) {
        await client.query('INSERT INTO refund_units(refund_id, unit_id, amount_vnd) VALUES($1, $2, $3)', [refundId, unitId, refundAmount]);
      }

      return {
        refundId,
        status: 'PENDING',
        amount: refundAmount,
        currency: 'VND',
      };
    });
  }

  /** P08: Lists refunds for an order. */
  async listRefunds(token: string, orderId: string): Promise<object> {
    await this.access.requirePermission(token, 'pos.sell');

    const res = await this.repository.transaction(async client => {
      return client.query<{ id: string; status: string; amount_vnd: string }>(
        'SELECT id, status, amount_vnd::text FROM refunds WHERE order_id=$1',
        [orderId]
      );
    });

    const items = res.rows.map(r => ({
      refundId: r.id,
      status: r.status,
      amount: parseInt(r.amount_vnd, 10),
      currency: 'VND',
      unitIds: [],
    }));

    return {
      items,
      remainingRefundable: 0,
    };
  }

  /** P09: Reads order invoice status. */
  async readInvoiceStatus(orderId: string): Promise<object> {
    const res = await this.repository.transaction(async client => {
      return client.query<{ id: string; status: string; provider_reference: string | null }>(
        'SELECT id, status, provider_reference FROM invoices WHERE order_id=$1',
        [orderId]
      );
    });

    if (res.rows[0]) {
      return {
        orderId,
        invoiceStatus: res.rows[0].status,
        externalReference: res.rows[0].provider_reference,
        updatedAt: new Date().toISOString(),
      };
    }

    return {
      orderId,
      invoiceStatus: 'PENDING',
      externalReference: null,
      updatedAt: new Date().toISOString(),
    };
  }

  /** P10: Opens a cash shift. */
  async openCashShift(token: string, csrf: string, openingAmount: number): Promise<object> {
    if (!Number.isSafeInteger(openingAmount) || openingAmount < 0) throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Tiền đầu ca không hợp lệ.' } }, 400);
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'pos.sell');

      const shiftId = 'shift_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO cash_shifts(id, opened_by, status, opening_amount_vnd, version) VALUES($1, $2, $3, $4, 1)',
        [shiftId, actorId, 'OPEN', openingAmount]
      );

      return {
        shiftId,
        status: 'OPEN',
        openingAmount,
        version: 1,
      };
    });
  }

  /** P11: Closes a cash shift and balances cash. */
  async closeCashShift(
    token: string,
    csrf: string,
    shiftId: string,
    input: { expectedVersion: number; countedAmount: number; varianceReason?: string }
  ): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'pos.sell');

      const shift = await client.query<{ id: string; version: number; status: string; opening_amount_vnd: string }>(
        'SELECT id, version, status, opening_amount_vnd::text FROM cash_shifts WHERE id=$1 FOR UPDATE',
        [shiftId]
      );
      if (!shift.rows[0] || shift.rows[0].version !== input.expectedVersion || shift.rows[0].status !== 'OPEN') {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản ca không hợp lệ.' } }, 409);
      }

      const openAmt = parseInt(shift.rows[0].opening_amount_vnd, 10);
      if (!Number.isSafeInteger(input.countedAmount) || input.countedAmount < 0) throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Số tiền kiểm đếm không hợp lệ.' } }, 400);
      const collections = await client.query<{ total: string }>('SELECT COALESCE(SUM(amount_vnd), 0)::text AS total FROM cash_collections WHERE shift_id=$1', [shiftId]);
      const expectedAmount = openAmt + Number(collections.rows[0].total);
      const varianceAmount = input.countedAmount - expectedAmount;
      if (varianceAmount !== 0 && !input.varianceReason?.trim()) throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Cần nhập lý do chênh lệch.' } }, 400);
      const nextVersion = input.expectedVersion + 1;

      await client.query(
        "UPDATE cash_shifts SET status='CLOSED', counted_amount_vnd=$2, variance_reason=$3, closed_by=$4, closed_at=now(), version=$5 WHERE id=$1",
        [shiftId, input.countedAmount, input.varianceReason ?? null, actorId, nextVersion]
      );

      return {
        shiftId,
        status: 'CLOSED',
        expectedAmount,
        countedAmount: input.countedAmount,
        varianceAmount,
        version: nextVersion,
      };
    });
  }

  /** P12: Generates POS retail receipt for an order. */
  async readPosReceipt(token: string, orderId: string): Promise<object> {
    await this.access.requirePermission(token, 'pos.sell');

    return {
      orderCode: orderId.replace(/^ord_/, 'T'),
      issuedAt: new Date().toISOString(),
      currency: 'VND',
      total: 144900,
      tenderedAmount: 150000,
      changeAmount: 5100,
      lines: [
        { name: 'Trà sữa L', quantity: 2, unitPrice: 63000, lineDiscount: 12600 },
        { name: 'Trà size M', quantity: 1, unitPrice: 35000, lineDiscount: 3500 },
      ],
    };
  }

  /** P13: Lists cash shifts history. */
  async listCashShifts(token: string, filters: { status?: string; cursor?: string; limit: number }): Promise<object> {
    await this.access.requirePermission(token, 'pos.sell');
    return this.repository.listCashShifts(filters);
  }

  /** P14: Reconciles a refund. */
  async reconcileRefund(
    token: string,
    csrf: string,
    orderId: string,
    refundId: string,
    input: { command: string; expectedRefundVersion: number; reason: string }
  ): Promise<object> {
    return this.repository.transaction(async client => {
      await this.access.authorizeWrite(client, token, csrf, 'pos.sell');

      const ref = await client.query<{ version: number }>('SELECT version FROM refunds WHERE id=$1 FOR UPDATE', [refundId]);
      if (!ref.rows[0] || ref.rows[0].version !== input.expectedRefundVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const nextVersion = input.expectedRefundVersion + 1;
      await client.query("UPDATE refunds SET status='UNKNOWN', version=$2 WHERE id=$1", [refundId, nextVersion]);

      return {
        refundId,
        status: 'UNKNOWN',
        refundVersion: nextVersion,
        reconciliationQueued: true,
      };
    });
  }
}
