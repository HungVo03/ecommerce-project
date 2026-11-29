import { HttpException, Injectable } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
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
      const order = await client.query<{ id: string; total_vnd: string; status: string; payment_status: string }>(
        'SELECT id, total_vnd::text, status, payment_status FROM orders WHERE id=$1 FOR UPDATE',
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
        const activeAttempt = await client.query<{ id: string; status: string }>(
          `SELECT id, status FROM payment_attempts
           WHERE obligation_id = $1 AND status IN ('PENDING', 'UNKNOWN')
           LIMIT 1`,
          [obId]
        );
        if (activeAttempt.rows[0]) {
          throw new HttpException(
            { error: { code: 'PAYMENT_ATTEMPT_IN_PROGRESS', message: 'Đang có giao dịch thanh toán chưa hoàn tất cho đơn hàng này.' } },
            409
          );
        }
      } else {
        await client.query(
          'INSERT INTO payment_obligations(id, order_id, amount_vnd, status, version) VALUES($1, $2, $3, $4, 1)',
          [obId, orderId, total, 'PENDING']
        );
      }

      const attemptId = 'att_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO payment_attempts(id, obligation_id, provider, amount_vnd, currency, status, version) VALUES($1, $2, $3, $4, $5, $6, 1)',
        [attemptId, obId, paymentMethod || 'GATEWAY', total, 'VND', 'PENDING']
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
  async receivePaymentWebhook(provider: string, payload: Record<string, unknown>, signature = ''): Promise<object> {
    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (webhookSecret) {
      const expectedSig = createHmac('sha256', webhookSecret).update(JSON.stringify(payload)).digest('hex');
      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
        throw new HttpException({ error: { code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Chữ ký webhook không hợp lệ.' } }, 401);
      }
    }

    return this.repository.transaction(async client => {
      const eventId = String(payload.eventId || ('evt_' + randomBytes(8).toString('hex')));
      const inserted = await client.query(
        'INSERT INTO payment_webhook_events(id, provider, provider_event_id, payload) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id',
        ['whe_' + randomBytes(8).toString('hex'), provider, eventId, JSON.stringify(payload)]
      );
      if (!inserted.rowCount) {
        return { received: true, duplicate: true };
      }

      const attemptId = payload.attemptId as string | undefined;
      let resolvedOrderId = payload.orderId as string | undefined;
      let resolvedAmount = payload.amount !== undefined ? Number(payload.amount) : NaN;
      if (attemptId) {
        const attRes = await client.query<{ amount_vnd: string; obligation_id: string }>(
          "UPDATE payment_attempts SET status='CAPTURED', version=version+1 WHERE id=$1 RETURNING amount_vnd::text, obligation_id",
          [attemptId]
        );
        if (!Number.isFinite(resolvedAmount) && attRes.rows[0]) {
          resolvedAmount = parseInt(attRes.rows[0].amount_vnd, 10);
        }
        if (!resolvedOrderId && attRes.rows[0]?.obligation_id) {
          const obRes = await client.query<{ order_id: string }>(
            'SELECT order_id FROM payment_obligations WHERE id=$1',
            [attRes.rows[0].obligation_id]
          );
          resolvedOrderId = obRes.rows[0]?.order_id;
        }
      }

      if (resolvedOrderId) {
        const ordCheck = await client.query<{ id: string; total_vnd: string; status: string; payment_status: string }>(
          'SELECT id, total_vnd::text, status, payment_status FROM orders WHERE id=$1 FOR UPDATE',
          [resolvedOrderId]
        );
        const ord = ordCheck.rows[0];
        if (ord) {
          const resvCheck = await client.query<{ has_expired: boolean; has_active: boolean }>(
            `SELECT
               EXISTS(
                 SELECT 1 FROM stock_reservations sr
                 JOIN order_units u ON u.id = sr.order_unit_id
                 WHERE u.order_id = $1 AND sr.status = 'EXPIRED'
               ) AS has_expired,
               EXISTS(
                 SELECT 1 FROM stock_reservations sr
                 JOIN order_units u ON u.id = sr.order_unit_id
                 WHERE u.order_id = $1 AND sr.status IN ('HELD', 'CONSUMED')
               ) AS has_active`,
            [resolvedOrderId]
          );
          const isLatePayment =
            ord.status === 'CANCELLED' ||
            (Boolean(resvCheck.rows[0]?.has_expired) && !resvCheck.rows[0]?.has_active);

          if (isLatePayment) {
            await client.query(
              `INSERT INTO payment_exceptions(id, order_id, attempt_id, kind, status)
               VALUES($1, $2, $3, 'LATE_PAYMENT', 'OPEN')`,
              ['exc_' + randomBytes(8).toString('hex'), resolvedOrderId, attemptId ?? null]
            );
            return { received: true, exceptionKind: 'LATE_PAYMENT' };
          }

          if (ord.payment_status === 'PAID') {
            await client.query(
              `INSERT INTO payment_exceptions(id, order_id, attempt_id, kind, status)
               VALUES($1, $2, $3, 'OVERPAYMENT', 'OPEN')`,
              ['exc_' + randomBytes(8).toString('hex'), resolvedOrderId, attemptId ?? null]
            );
            return { received: true, exceptionKind: 'OVERPAYMENT' };
          }

          await client.query(
            "UPDATE orders SET payment_status='PAID', version=version+1 WHERE id=$1",
            [resolvedOrderId]
          );
          if (!Number.isFinite(resolvedAmount)) {
            resolvedAmount = parseInt(ord.total_vnd, 10);
          }
          const finalAmount = Number.isFinite(resolvedAmount) && resolvedAmount >= 0 ? Math.round(resolvedAmount) : 0;

          await client.query("UPDATE payment_obligations SET status='SETTLED', version=version+1 WHERE order_id=$1", [resolvedOrderId]);
          await client.query(
            'INSERT INTO payment_receipts(id, order_id, attempt_id, amount_vnd) VALUES($1, $2, $3, $4)',
            ['rcp_' + randomBytes(8).toString('hex'), resolvedOrderId, attemptId ?? null, finalAmount]
          );

          // G5: Emit outbox event
          await client.query(
            `INSERT INTO outbox_events(id, event_type, schema_version, aggregate_id, payload, status)
             VALUES($1, $2, 1, $3, $4, 'PENDING')`,
            [
              'evt_' + randomBytes(8).toString('hex'),
              'payment.captured',
              resolvedOrderId,
              JSON.stringify({ orderId: resolvedOrderId, attemptId, amount: finalAmount, provider })
            ]
          );
        }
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
    await this.repository.ensureReceiptColumns();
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
      const allowedMethods = new Set(['CASH', 'BANK_TRANSFER', 'QR', 'COD']);
      if (!allowedMethods.has(input.method) || !Number.isSafeInteger(input.tenderedAmount) || input.tenderedAmount < total) {
        throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Số tiền khách đưa hoặc phương thức thanh toán không hợp lệ.' } }, 400);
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

      await client.query(
        `INSERT INTO payment_receipts(id, order_id, attempt_id, amount_vnd, tendered_amount, change_amount)
         VALUES($1, $2, NULL, $3, $4, $5)`,
        ['rcp_' + randomBytes(8).toString('hex'), orderId, total, input.tenderedAmount, changeAmount]
      );

      const nextVersion = input.expectedOrderVersion + 1;
      await client.query("UPDATE orders SET payment_status='PAID', version=$2 WHERE id=$1", [orderId, nextVersion]);
      await client.query("UPDATE payment_obligations SET status='SETTLED', version=version+1 WHERE order_id=$1", [orderId]);

      // G5: Emit outbox event
      await client.query(
        `INSERT INTO outbox_events(id, event_type, schema_version, aggregate_id, payload, status)
         VALUES($1, $2, 1, $3, $4, 'PENDING')`,
        [
          'evt_' + randomBytes(8).toString('hex'),
          'payment.captured',
          orderId,
          JSON.stringify({ orderId, amount: total, method: input.method, collectorId: actorId })
        ]
      );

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

      const order = await client.query<{ id: string; version: number; total_vnd: string; payment_status: string }>(
        'SELECT id, version, total_vnd::text, payment_status FROM orders WHERE id=$1 FOR UPDATE',
        [orderId]
      );
      if (!order.rows[0]) {
        throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Đơn hàng không tồn tại.' } }, 404);
      }
      if (order.rows[0].version !== input.expectedOrderVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      if (!input.unitIds || input.unitIds.length === 0) {
        throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Cần chọn ít nhất một ly để hoàn tiền.' } }, 400);
      }

      // Check already-refunded units (including PENDING / UNKNOWN)
      const alreadyRefundedUnits = await client.query<{ unit_id: string }>(
        `SELECT ru.unit_id
         FROM refund_units ru
         JOIN refunds r ON r.id = ru.refund_id
         WHERE r.order_id = $1
           AND ru.unit_id = ANY($2::text[])
           AND r.status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')`,
        [orderId, input.unitIds]
      );
      if (alreadyRefundedUnits.rows.length > 0) {
        throw new HttpException(
          { error: { code: 'REFUND_LIMIT_EXCEEDED', message: 'Một hoặc nhiều ly đã được yêu cầu hoàn tiền trước đó.' } },
          409
        );
      }

      // Calculate dynamic per-unit refund amounts scoped to this order
      let refundAmount = 0;
      const perUnitAmounts = new Map<string, number>();

      const unitsRes = await client.query<{ id: string; price_snapshot: Record<string, unknown> | string }>(
        'SELECT id, price_snapshot FROM order_units WHERE id = ANY($1::text[]) AND order_id = $2',
        [input.unitIds, orderId]
      );
      if (unitsRes.rows.length !== input.unitIds.length) {
        throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Danh sách ly không hợp lệ cho đơn hàng này.' } }, 400);
      }

      for (const u of unitsRes.rows) {
        const snap = typeof u.price_snapshot === 'string' ? JSON.parse(u.price_snapshot) : (u.price_snapshot || {});
        const rawPrice = snap.unitPrice ?? snap.unitPriceVnd ?? snap.amount ?? 0;
        const unitRefund = Math.max(0, Number(rawPrice) - Number(snap.discount ?? 0));
        perUnitAmounts.set(u.id, unitRefund);
        refundAmount += unitRefund;
      }

      if (refundAmount <= 0) {
        throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Số tiền hoàn phải lớn hơn 0.' } }, 400);
      }

      // Compute netCaptured and maxRefundableAmount
      const receiptsRes = await client.query<{ total: string }>(
        'SELECT COALESCE(SUM(amount_vnd), 0)::text AS total FROM payment_receipts WHERE order_id = $1',
        [orderId]
      );
      const cashRes = await client.query<{ total: string }>(
        'SELECT COALESCE(SUM(amount_vnd), 0)::text AS total FROM cash_collections WHERE order_id = $1',
        [orderId]
      );
      const receiptsTotal = Number(receiptsRes.rows[0]?.total ?? 0);
      const cashTotal = Number(cashRes.rows[0]?.total ?? 0);
      let capturedTotal = Math.max(receiptsTotal, cashTotal);
      if (capturedTotal === 0 && order.rows[0].payment_status === 'PAID') {
        capturedTotal = parseInt(order.rows[0].total_vnd, 10);
      }

      const existingRefundRes = await client.query<{ total: string }>(
        `SELECT COALESCE(SUM(amount_vnd), 0)::text AS total
         FROM refunds
         WHERE order_id = $1
           AND status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')`,
        [orderId]
      );
      const existingRefunded = Number(existingRefundRes.rows[0]?.total ?? 0);
      const netCaptured = Math.max(0, capturedTotal - existingRefunded);
      const maxRefundableAmount = Math.max(0, parseInt(order.rows[0].total_vnd, 10) - existingRefunded);

      if (refundAmount > netCaptured || refundAmount > maxRefundableAmount) {
        throw new HttpException(
          { error: { code: 'REFUND_LIMIT_EXCEEDED', message: 'Số tiền hoàn vượt quá hạn mức có thể hoàn của đơn hàng.' } },
          409
        );
      }

      const refundId = 'ref_' + randomBytes(8).toString('hex');

      await client.query(
        'INSERT INTO refunds(id, order_id, amount_vnd, status, reason, version) VALUES($1, $2, $3, $4, $5, 1)',
        [refundId, orderId, refundAmount, 'PENDING', input.reason]
      );

      for (const unitId of input.unitIds) {
        const unitAmt = perUnitAmounts.get(unitId) ?? Math.floor(refundAmount / Math.max(1, input.unitIds.length));
        await client.query('INSERT INTO refund_units(refund_id, unit_id, amount_vnd) VALUES($1, $2, $3) ON CONFLICT DO NOTHING', [refundId, unitId, unitAmt]);
      }

      const nextOrderVersion = order.rows[0].version + 1;
      await client.query('UPDATE orders SET version = $2 WHERE id = $1', [orderId, nextOrderVersion]);

      return {
        refundId,
        status: 'PENDING',
        amount: refundAmount,
        currency: 'VND',
        orderVersion: nextOrderVersion,
      };
    });
  }

  /** P08: Lists refunds for an order. */
  async listRefunds(token: string, orderId: string): Promise<object> {
    await this.access.requirePermission(token, 'pos.sell');

    const { refundsRows, unitRows } = await this.repository.transaction(async client => {
      const rRes = await client.query<{ id: string; status: string; amount_vnd: string }>(
        'SELECT id, status, amount_vnd::text FROM refunds WHERE order_id=$1 ORDER BY created_at DESC',
        [orderId]
      );
      const rIds = rRes.rows.map(r => r.id);
      const uRes = rIds.length > 0
        ? await client.query<{ refund_id: string; unit_id: string }>(
            'SELECT refund_id, unit_id FROM refund_units WHERE refund_id = ANY($1::text[])',
            [rIds]
          )
        : { rows: [] as { refund_id: string; unit_id: string }[] };
      return { refundsRows: rRes.rows, unitRows: uRes.rows };
    });

    const items = refundsRows.map(r => ({
      refundId: r.id,
      status: r.status,
      amount: parseInt(r.amount_vnd, 10),
      currency: 'VND',
      unitIds: unitRows.filter(u => u.refund_id === r.id).map(u => u.unit_id),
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

      const shift = await client.query<{ id: string; version: number; status: string; opening_amount_vnd: string; opened_at: string }>(
        'SELECT id, version, status, opening_amount_vnd::text, opened_at::text FROM cash_shifts WHERE id=$1 FOR UPDATE',
        [shiftId]
      );
      if (!shift.rows[0] || shift.rows[0].version !== input.expectedVersion || shift.rows[0].status !== 'OPEN') {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản ca không hợp lệ.' } }, 409);
      }

      const openAmt = parseInt(shift.rows[0].opening_amount_vnd, 10);
      if (!Number.isSafeInteger(input.countedAmount) || input.countedAmount < 0) throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Số tiền kiểm đếm không hợp lệ.' } }, 400);
      const collections = await client.query<{ total: string }>(
        "SELECT COALESCE(SUM(amount_vnd), 0)::text AS total FROM cash_collections WHERE shift_id=$1 AND method='CASH'",
        [shiftId]
      );
      const refundsRes = await client.query<{ total: string }>(
        `SELECT COALESCE(SUM(r.amount_vnd), 0)::text AS total
         FROM refunds r
         WHERE r.status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')
           AND r.payment_attempt_id IS NULL
           AND r.created_at >= $1::timestamptz
           AND EXISTS (
             SELECT 1 FROM cash_collections cc
             WHERE cc.order_id = r.order_id
               AND cc.method = 'CASH'
           )`,
        [shift.rows[0].opened_at]
      );
      const cashCollected = Number(collections.rows[0].total);
      const cashRefunded = Number(refundsRes.rows[0].total);
      const expectedAmount = openAmt + cashCollected - cashRefunded;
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
        collectedAmount: cashCollected,
        refundedAmount: cashRefunded,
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
    await this.repository.ensureReceiptColumns();

    const data = await this.repository.transaction(async client => {
      const ordRes = await client.query<{ id: string; total_vnd: string; created_at: string }>(
        'SELECT id, total_vnd::text, created_at FROM orders WHERE id=$1',
        [orderId]
      );
      if (!ordRes.rows[0]) {
        throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Đơn hàng không tồn tại.' } }, 404);
      }

      const unitsRes = await client.query<{ id: string; product_name: string; variant_name: string; price_snapshot: Record<string, unknown> | string }>(
        `SELECT u.id, p.name AS product_name, COALESCE(v.name, '') AS variant_name, u.price_snapshot
         FROM order_units u
         JOIN catalog_products p ON p.id = u.product_id
         LEFT JOIN catalog_variants v ON v.id = u.variant_id
         WHERE u.order_id = $1 AND u.status != 'CANCELLED'
         ORDER BY u.id ASC`,
        [orderId]
      );

      const unitIds = unitsRes.rows.map(u => u.id);
      const unitOptionsRes = unitIds.length > 0
        ? await client.query<{ unit_id: string; option_name: string }>(
            `SELECT ouo.unit_id, opt.name AS option_name
             FROM order_unit_options ouo
             JOIN catalog_modifier_options opt ON opt.id = ouo.option_id
             JOIN catalog_modifier_groups grp ON grp.id = opt.group_id
             WHERE ouo.unit_id = ANY($1::text[])
             ORDER BY grp.sort_order ASC, opt.name ASC`,
            [unitIds]
          )
        : { rows: [] as { unit_id: string; option_name: string }[] };

      const rcpRes = await client.query<{
        amount_vnd: string;
        tendered_amount: string | null;
        change_amount: string | null;
        received_at: string;
      }>(
        'SELECT amount_vnd::text, tendered_amount::text, change_amount::text, received_at::text FROM payment_receipts WHERE order_id=$1 ORDER BY received_at DESC LIMIT 1',
        [orderId]
      );

      const cashRes = await client.query<{ amount_vnd: string; created_at: string }>(
        'SELECT amount_vnd::text, created_at::text FROM cash_collections WHERE order_id=$1 ORDER BY created_at DESC LIMIT 1',
        [orderId]
      );

      const total = parseInt(ordRes.rows[0].total_vnd, 10);
      const collected = rcpRes.rows[0]
        ? parseInt(rcpRes.rows[0].amount_vnd, 10)
        : (cashRes.rows[0] ? parseInt(cashRes.rows[0].amount_vnd, 10) : total);
      const tenderedAmount = rcpRes.rows[0]?.tendered_amount != null
        ? parseInt(rcpRes.rows[0].tendered_amount, 10)
        : collected;
      const changeAmount = rcpRes.rows[0]?.change_amount != null
        ? parseInt(rcpRes.rows[0].change_amount, 10)
        : Math.max(0, tenderedAmount - total);

      const groupedLines = new Map<string, { name: string; quantity: number; unitPrice: number; lineDiscount: number; toppings: string[] }>();
      for (const u of unitsRes.rows) {
        const snap = typeof u.price_snapshot === 'string' ? JSON.parse(u.price_snapshot) : (u.price_snapshot || {});
        const unitPrice = Number(snap.unitPrice ?? snap.unitPriceVnd ?? snap.amount ?? 0);
        const unitDiscount = Number(snap.discount ?? 0);
        const label = u.variant_name ? `${u.product_name} (${u.variant_name})` : u.product_name;
        const toppings = unitOptionsRes.rows.filter(o => o.unit_id === u.id).map(o => o.option_name);
        const key = `${label}::${toppings.join('|')}::${unitPrice}`;
        const existing = groupedLines.get(key);
        if (existing) {
          existing.quantity += 1;
          existing.lineDiscount += unitDiscount;
        } else {
          groupedLines.set(key, { name: label, quantity: 1, unitPrice, lineDiscount: unitDiscount, toppings });
        }
      }

      return {
        orderCode: orderId.replace(/^ord_/, 'T'),
        issuedAt: rcpRes.rows[0]?.received_at || cashRes.rows[0]?.created_at || ordRes.rows[0].created_at || new Date().toISOString(),
        currency: 'VND',
        total,
        tenderedAmount,
        changeAmount,
        lines: Array.from(groupedLines.values()),
      };
    });

    return data;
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
