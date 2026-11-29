import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class PaymentsRepository implements OnModuleDestroy {
  private readonly pool = getDatabasePool();
  private receiptColumnsReady = false;

  async onModuleDestroy(): Promise<void> {}

  /** Ensures payment_receipts has tendered_amount and change_amount columns. */
  async ensureReceiptColumns(): Promise<void> {
    if (this.receiptColumnsReady) return;
    await this.pool.query(
      `ALTER TABLE payment_receipts
       ADD COLUMN IF NOT EXISTS tendered_amount bigint,
       ADD COLUMN IF NOT EXISTS change_amount bigint`
    );
    this.receiptColumnsReady = true;
  }

  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** P04: Lists payment exceptions. */
  async listExceptions(filters: { kind?: string; status?: string; cursor?: string; limit: number }): Promise<object> {
    const res = await this.pool.query<{
      id: string;
      order_id: string | null;
      attempt_id: string | null;
      kind: string;
      status: string;
      version: number;
    }>(
      `SELECT id, order_id, attempt_id, kind, status, version
       FROM payment_exceptions
       WHERE ($1::text IS NULL OR kind = $1)
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR id > $3)
       ORDER BY id ASC LIMIT $4`,
      [filters.kind ?? null, filters.status ?? null, filters.cursor ?? null, filters.limit + 1]
    );

    const page = res.rows.slice(0, filters.limit);
    return {
      items: page.map(e => ({
        id: e.id,
        orderId: e.order_id,
        attemptId: e.attempt_id,
        kind: e.kind,
        status: e.status,
        version: e.version,
      })),
      nextCursor: res.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }

  /** P13: Lists cash shifts. */
  async listCashShifts(filters: { status?: string; cursor?: string; limit: number }): Promise<object> {
    const res = await this.pool.query<{
      id: string;
      status: string;
      opening_amount_vnd: string;
      collected_amount_vnd: string;
      refunded_amount_vnd: string;
      version: number;
    }>(
      `SELECT s.id, s.status, s.opening_amount_vnd::text, s.version,
              COALESCE((
                SELECT SUM(c.amount_vnd)
                FROM cash_collections c
                WHERE c.shift_id = s.id AND c.method = 'CASH'
              ), 0)::text AS collected_amount_vnd,
              COALESCE((
                SELECT SUM(r.amount_vnd)
                FROM refunds r
                WHERE r.status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')
                  AND r.payment_attempt_id IS NULL
                  AND r.created_at >= s.opened_at
                  AND (s.closed_at IS NULL OR r.created_at <= s.closed_at)
                  AND EXISTS (
                    SELECT 1 FROM cash_collections cc
                    WHERE cc.order_id = r.order_id
                      AND cc.method = 'CASH'
                  )
              ), 0)::text AS refunded_amount_vnd
       FROM cash_shifts s
       WHERE ($1::text IS NULL OR s.status = $1)
         AND ($2::text IS NULL OR s.id > $2)
       ORDER BY s.opened_at DESC, s.id DESC LIMIT $3`,
      [filters.status ?? null, filters.cursor ?? null, filters.limit + 1]
    );

    const page = res.rows.slice(0, filters.limit);
    return {
      items: page.map(s => {
        const openAmt = parseInt(s.opening_amount_vnd, 10);
        const collectedAmt = Number(s.collected_amount_vnd);
        const refundedAmt = Number(s.refunded_amount_vnd);
        return {
          shiftId: s.id,
          status: s.status,
          openingAmount: openAmt,
          collectedAmount: collectedAmt,
          refundedAmount: refundedAmt,
          expectedAmount: openAmt + collectedAmt - refundedAmt,
          version: s.version,
        };
      }),
      nextCursor: res.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }
}
