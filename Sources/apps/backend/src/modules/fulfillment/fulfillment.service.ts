import { HttpException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AccessService } from '../access/access.service';
import { FulfillmentRepository } from './fulfillment.repository';

@Injectable()
export class FulfillmentService {
  constructor(
    private readonly access: AccessService,
    private readonly repository: FulfillmentRepository
  ) {}

  /** F01: Reads the live preparation queue. */
  async readPreparationQueue(token: string): Promise<object> {
    await this.access.requirePermission(token, 'kitchen.read');
    return this.repository.getPreparationQueue();
  }

  /** F02: Starts drink preparation for an order unit. */
  async startPreparation(
    token: string,
    csrf: string,
    key: string,
    unitId: string,
    expectedVersion: number,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify({ unitId, expectedVersion, action: 'START' })).digest('hex');
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'kitchen.write');
      const scope = 'staff:' + actorId;
      const cmd = 'fulfillment.startPreparation';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const unitRes = await client.query<{ id: string; order_id: string; status: string; version: number }>(
        'SELECT id, order_id, status, version FROM order_units WHERE id=$1 FOR UPDATE',
        [unitId]
      );
      if (!unitRes.rows[0]) {
        throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Ly không tồn tại.' } }, 404);
      }
      const unit = unitRes.rows[0];

      const orderRes = await client.query<{ id: string; version: number; fulfillment_status: string }>(
        'SELECT id, version, fulfillment_status FROM orders WHERE id=$1 FOR UPDATE',
        [unit.order_id]
      );
      if (!orderRes.rows[0] || orderRes.rows[0].version !== expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      if (!['QUEUED', 'PENDING'].includes(unit.status)) {
        throw new HttpException({ error: { code: 'INVALID_TRANSITION', message: 'Trạng thái ly không hợp lệ để bắt đầu.' } }, 400);
      }

      const runId = 'run_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO preparation_events(id, unit_id, kind, reason, actor_id) VALUES($1, $2, $3, $4, $5)',
        [runId, unitId, 'STARTED', null, actorId]
      );

      const orderVersion = orderRes.rows[0].version + 1;
      await client.query('UPDATE order_units SET status=$2, version=version+1 WHERE id=$1', [unitId, 'STARTED']);
      await client.query('UPDATE orders SET fulfillment_status=$2, version=$3 WHERE id=$1', [unit.order_id, 'PREPARING', orderVersion]);

      const result = {
        unitId,
        status: 'STARTED',
        preparationRunId: runId,
        orderVersion,
      };

      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'preparation.start', unitId, requestId, unit, result, ip ?? null]
      );
      await client.query(
        'UPDATE idempotency_records SET response_status=200, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
        [scope, cmd, key, result]
      );
      return result;
    });
  }

  /** F03: Updates preparation status (READY / REPORT_ISSUE). */
  async updatePreparationStatus(
    token: string,
    csrf: string,
    key: string,
    unitId: string,
    input: { expectedVersion: number; command: 'READY' | 'REPORT_ISSUE'; reason: string | null },
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify({ unitId, ...input })).digest('hex');
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'kitchen.write');
      const scope = 'staff:' + actorId;
      const cmd = 'fulfillment.updatePreparationStatus';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const unitRes = await client.query<{ id: string; order_id: string; status: string }>(
        'SELECT id, order_id, status FROM order_units WHERE id=$1 FOR UPDATE',
        [unitId]
      );
      if (!unitRes.rows[0]) throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Ly không tồn tại.' } }, 404);
      const unit = unitRes.rows[0];

      const orderRes = await client.query<{ id: string; version: number }>(
        'SELECT id, version FROM orders WHERE id=$1 FOR UPDATE',
        [unit.order_id]
      );
      if (!orderRes.rows[0] || orderRes.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      if (input.command === 'READY') {
        if (unit.status !== 'STARTED') {
          throw new HttpException({ error: { code: 'INVALID_TRANSITION', message: 'Ly chưa bắt đầu pha chế.' } }, 400);
        }
        await client.query('UPDATE order_units SET status=$2, version=version+1 WHERE id=$1', [unitId, 'READY']);
        await client.query(
          'INSERT INTO preparation_events(id, unit_id, kind, reason, actor_id) VALUES($1, $2, $3, $4, $5)',
          ['evt_' + randomBytes(8).toString('hex'), unitId, 'READY', null, actorId]
        );

        const remaining = await client.query<{ count: number }>(
          "SELECT count(*)::int AS count FROM order_units WHERE order_id=$1 AND status NOT IN ('READY', 'CANCELLED')",
          [unit.order_id]
        );
        const orderVersion = orderRes.rows[0].version + 1;
        const newFulfillmentStatus = (remaining.rows[0]?.count ?? 0) === 0 ? 'READY_FOR_HANDOFF' : 'PREPARING';
        await client.query('UPDATE orders SET fulfillment_status=$2, version=$3 WHERE id=$1', [unit.order_id, newFulfillmentStatus, orderVersion]);

        const result = { unitId, status: 'READY', orderVersion };
        await client.query(
          'UPDATE idempotency_records SET response_status=200, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
          [scope, cmd, key, result]
        );
        return result;
      } else {
        await client.query('UPDATE order_units SET status=$2, version=version+1 WHERE id=$1', [unitId, 'ISSUE']);
        await client.query(
          'INSERT INTO preparation_events(id, unit_id, kind, reason, actor_id) VALUES($1, $2, $3, $4, $5)',
          ['evt_' + randomBytes(8).toString('hex'), unitId, 'REPORT_ISSUE', input.reason, actorId]
        );
        const orderVersion = orderRes.rows[0].version + 1;
        await client.query('UPDATE orders SET version=$2 WHERE id=$1', [unit.order_id, orderVersion]);

        const result = { unitId, status: 'ISSUE', orderVersion };
        await client.query(
          'UPDATE idempotency_records SET response_status=200, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
          [scope, cmd, key, result]
        );
        return result;
      }
    });
  }

  /** F04: Requests a remake for an order unit. */
  async remakeUnit(
    token: string,
    csrf: string,
    key: string,
    unitId: string,
    input: { expectedVersion: number; reason: string },
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify({ unitId, ...input })).digest('hex');
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'kitchen.write');
      const scope = 'staff:' + actorId;
      const cmd = 'fulfillment.remakeUnit';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const unitRes = await client.query<{ id: string; order_id: string; status: string }>(
        'SELECT id, order_id, status FROM order_units WHERE id=$1 FOR UPDATE',
        [unitId]
      );
      if (!unitRes.rows[0]) throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Ly không tồn tại.' } }, 404);
      const unit = unitRes.rows[0];

      const orderRes = await client.query<{ id: string; version: number }>(
        'SELECT id, version FROM orders WHERE id=$1 FOR UPDATE',
        [unit.order_id]
      );
      if (!orderRes.rows[0] || orderRes.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const runId = 'run_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO preparation_events(id, unit_id, kind, reason, actor_id) VALUES($1, $2, $3, $4, $5)',
        [runId, unitId, 'REMAKE', input.reason, actorId]
      );

      await client.query('UPDATE order_units SET status=$2, version=version+1 WHERE id=$1', [unitId, 'STARTED']);
      const orderVersion = orderRes.rows[0].version + 1;
      await client.query('UPDATE orders SET fulfillment_status=$2, version=$3 WHERE id=$1', [unit.order_id, 'PREPARING', orderVersion]);

      const result = {
        unitId,
        status: 'STARTED',
        preparationRunId: runId,
        orderVersion,
      };

      await client.query(
        'UPDATE idempotency_records SET response_status=201, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
        [scope, cmd, key, result]
      );
      return result;
    });
  }

  /** F05: Hands off completed order to customer or delivery courier. */
  async handoffOrder(
    token: string,
    csrf: string,
    key: string,
    orderId: string,
    input: { expectedVersion: number; recipientType: 'CUSTOMER' | 'COURIER'; recipientRef: string },
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify({ orderId, ...input })).digest('hex');
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'fulfillment.write');
      const scope = 'staff:' + actorId;
      const cmd = 'fulfillment.handoffOrder';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const orderRes = await client.query<{ id: string; version: number; fulfillment_status: string }>(
        'SELECT id, version, fulfillment_status FROM orders WHERE id=$1 FOR UPDATE',
        [orderId]
      );
      if (!orderRes.rows[0] || orderRes.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const fulfillmentStatus = input.recipientType === 'COURIER' ? 'HANDED_TO_COURIER' : 'DELIVERED';
      const orderStatus = input.recipientType === 'CUSTOMER' ? 'COMPLETED' : 'PENDING';
      const orderVersion = orderRes.rows[0].version + 1;
      const handoffAt = new Date().toISOString();

      await client.query(
        'INSERT INTO fulfillment_events(id, order_id, kind, details, actor_id) VALUES($1, $2, $3, $4, $5)',
        ['ful_' + randomBytes(8).toString('hex'), orderId, 'HANDOFF', JSON.stringify({ recipientType: input.recipientType, recipientRef: input.recipientRef, handoffAt }), actorId]
      );

      await client.query(
        'UPDATE orders SET fulfillment_status=$2, status=CASE WHEN $4=\'COMPLETED\' THEN \'COMPLETED\' ELSE status END, version=$3 WHERE id=$1',
        [orderId, fulfillmentStatus, orderVersion, orderStatus]
      );

      const result = {
        orderId,
        fulfillmentStatus,
        handoffAt,
        orderVersion,
      };

      await client.query(
        'UPDATE idempotency_records SET response_status=201, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
        [scope, cmd, key, result]
      );
      return result;
    });
  }

  /** F06: Records successful delivery outcome from courier. */
  async recordDeliveryOutcome(
    token: string,
    csrf: string,
    key: string,
    orderId: string,
    input: { expectedVersion: number; outcome: string; reference: string },
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify({ orderId, ...input })).digest('hex');
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'fulfillment.write');
      const scope = 'staff:' + actorId;
      const cmd = 'fulfillment.recordDeliveryOutcome';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const orderRes = await client.query<{ id: string; version: number; fulfillment_status: string }>(
        'SELECT id, version, fulfillment_status FROM orders WHERE id=$1 FOR UPDATE',
        [orderId]
      );
      if (!orderRes.rows[0] || orderRes.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const deliveredAt = new Date().toISOString();
      const orderVersion = orderRes.rows[0].version + 1;

      await client.query(
        'INSERT INTO fulfillment_events(id, order_id, kind, details, actor_id) VALUES($1, $2, $3, $4, $5)',
        ['ful_' + randomBytes(8).toString('hex'), orderId, 'DELIVERED', JSON.stringify({ reference: input.reference, deliveredAt }), actorId]
      );

      await client.query(
        'UPDATE orders SET fulfillment_status=$2, status=\'COMPLETED\', version=$3 WHERE id=$1',
        [orderId, 'DELIVERED', orderVersion]
      );

      const result = {
        orderId,
        fulfillmentStatus: 'DELIVERED',
        deliveredAt,
        orderVersion,
      };

      await client.query(
        'UPDATE idempotency_records SET response_status=200, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
        [scope, cmd, key, result]
      );
      return result;
    });
  }

  /** F07: Records delivery failure or other fulfillment exceptions. */
  async recordFulfillmentException(
    token: string,
    csrf: string,
    key: string,
    orderId: string,
    input: { expectedVersion: number; reason: string; returnAction: 'RETURN_TO_STORE' | 'DISCARD' },
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify({ orderId, ...input })).digest('hex');
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'fulfillment.write');
      const scope = 'staff:' + actorId;
      const cmd = 'fulfillment.recordException';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const orderRes = await client.query<{ id: string; version: number }>(
        'SELECT id, version FROM orders WHERE id=$1 FOR UPDATE',
        [orderId]
      );
      if (!orderRes.rows[0] || orderRes.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const orderVersion = orderRes.rows[0].version + 1;
      await client.query(
        'INSERT INTO fulfillment_events(id, order_id, kind, details, actor_id) VALUES($1, $2, $3, $4, $5)',
        ['ful_' + randomBytes(8).toString('hex'), orderId, 'EXCEPTION', JSON.stringify({ reason: input.reason, returnAction: input.returnAction }), actorId]
      );

      await client.query(
        'UPDATE orders SET fulfillment_status=$2, version=$3 WHERE id=$1',
        [orderId, 'DELIVERY_FAILED', orderVersion]
      );

      const result = {
        orderId,
        fulfillmentStatus: 'DELIVERY_FAILED',
        orderVersion,
      };

      await client.query(
        'UPDATE idempotency_records SET response_status=200, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
        [scope, cmd, key, result]
      );
      return result;
    });
  }
}
