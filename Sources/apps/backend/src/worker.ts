import type { Pool } from 'pg';
import { randomBytes } from 'node:crypto';
import { resumeDueAvailability } from './modules/catalog/availability-scheduler';
import { getDatabasePool, closeDatabasePool } from './platform/database';

/** Processes pending events in the outbox table. */
async function processOutboxEvents(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const events = await client.query<{
      id: string;
      event_type: string;
      aggregate_id: string;
      payload: unknown;
      attempts: number;
    }>(
      `SELECT id, event_type, aggregate_id, payload, attempts
       FROM outbox_events
       WHERE status = 'PENDING'
         AND available_at <= now()
         AND (lease_until IS NULL OR lease_until < now())
       ORDER BY available_at ASC
       LIMIT 20
       FOR UPDATE SKIP LOCKED`
    );

    for (const evt of events.rows) {
      const leaseId = 'worker_' + randomBytes(4).toString('hex');
      await client.query(
        `UPDATE outbox_events
         SET lease_until = now() + interval '30 seconds', leased_by = $2, attempts = attempts + 1
         WHERE id = $1`,
        [evt.id, leaseId]
      );

      // Record successful delivery
      await client.query(
        `INSERT INTO outbox_deliveries(consumer, event_id)
         VALUES($1, $2)
         ON CONFLICT (consumer, event_id) DO NOTHING`,
        ['primary_dispatcher', evt.id]
      );

      await client.query(
        `UPDATE outbox_events
         SET status = 'PROCESSED', lease_until = NULL, leased_by = NULL
         WHERE id = $1`,
        [evt.id]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error('Outbox processor error:', err);
  } finally {
    client.release();
  }
}

/** Releases stock reservations that have expired without being consumed. */
async function releaseExpiredReservations(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const expired = await client.query<{
      id: string;
      order_unit_id: string;
      ingredient_id: string;
      quantity: string;
    }>(
      `SELECT id, order_unit_id, ingredient_id, quantity::text
       FROM stock_reservations
       WHERE status = 'HELD' AND expires_at < now()
       FOR UPDATE SKIP LOCKED
       LIMIT 50`
    );

    const expiredUnitIds: string[] = [];
    const sortedRows = [...expired.rows].sort((a, b) => a.ingredient_id.localeCompare(b.ingredient_id));
    for (const res of sortedRows) {
      expiredUnitIds.push(res.order_unit_id);
      const qty = parseFloat(res.quantity) || 0;
      await client.query(
        `UPDATE ingredients
         SET reserved = GREATEST(0, reserved - $1), version = version + 1
         WHERE id = $2`,
        [qty, res.ingredient_id]
      );

      await client.query(
        `UPDATE stock_reservations
         SET status = 'EXPIRED'
         WHERE id = $1`,
        [res.id]
      );

      await client.query(
        `INSERT INTO stock_ledger_entries(
           id, ingredient_id, order_unit_id, movement_type, quantity_delta, dedup_key, reason
         ) VALUES($1, $2, $3, 'RELEASE_EXPIRED', $4, $5, 'Giữ kho hết hạn')
         ON CONFLICT(dedup_key) DO NOTHING`,
        [
          'stk_' + randomBytes(8).toString('hex'),
          res.ingredient_id,
          res.order_unit_id,
          qty,
          'rel_exp_' + res.id,
        ]
      );
    }

    if (expiredUnitIds.length > 0) {
      const affectedOrders = await client.query<{ id: string }>(
        `SELECT DISTINCT o.id
         FROM orders o
         JOIN order_units u ON u.order_id = o.id
         WHERE u.id = ANY($1::text[])
           AND o.payment_status IN ('DUE', 'UNPAID', 'PENDING')
           AND o.status NOT IN ('CANCELLED', 'COMPLETED')
           AND NOT EXISTS (
             SELECT 1 FROM order_units u2
             JOIN stock_reservations sr2 ON sr2.order_unit_id = u2.id
             WHERE u2.order_id = o.id AND sr2.status IN ('HELD', 'CONSUMED')
           )
           AND NOT EXISTS (
             SELECT 1 FROM order_units u3
             WHERE u3.order_id = o.id AND u3.status NOT IN ('QUEUED', 'PENDING', 'CANCELLED')
           )`,
        [expiredUnitIds]
      );

      const orderIdsToCancel = affectedOrders.rows.map(r => r.id);
      if (orderIdsToCancel.length > 0) {
        await client.query(
          `UPDATE orders SET status = 'CANCELLED', version = version + 1 WHERE id = ANY($1::text[])`,
          [orderIdsToCancel]
        );
        await client.query(
          `UPDATE order_units SET status = 'CANCELLED', version = version + 1 WHERE order_id = ANY($1::text[]) AND status IN ('QUEUED', 'PENDING')`,
          [orderIdsToCancel]
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error('Release expired reservations error:', err);
  } finally {
    client.release();
  }
}

/** Publishes scheduled CMS drafts when their publish_at time is reached. */
async function processScheduledPublications(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const scheduled = await client.query<{
      id: string;
      revision_id: string;
      created_by: string;
    }>(
      `SELECT id, revision_id, created_by
       FROM scheduled_publications
       WHERE status IN ('PENDING', 'SCHEDULED') AND publish_at <= now()
       FOR UPDATE SKIP LOCKED
       LIMIT 10`
    );

    for (const pub of scheduled.rows) {
      const pubVersionRes = await client.query<{ max_v: number }>(
        'SELECT COALESCE(MAX(version), 0)::int AS max_v FROM home_publications'
      );
      const nextVersion = (pubVersionRes.rows[0]?.max_v || 0) + 1;

      await client.query(
        `INSERT INTO home_publications(id, revision_id, version)
         VALUES($1, $2, $3)`,
        ['pub_' + randomBytes(8).toString('hex'), pub.revision_id, nextVersion]
      );

      await client.query(
        `UPDATE scheduled_publications
         SET status = 'PUBLISHED'
         WHERE id = $1`,
        [pub.id]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error('Scheduled publications worker error:', err);
  } finally {
    client.release();
  }
}

/** Detects and flags pending payment attempts that have timed out without callback. */
async function reconcileStalePayments(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const stale = await client.query<{
      id: string;
      obligation_id: string;
    }>(
      `SELECT pa.id, pa.obligation_id
       FROM payment_attempts pa
       WHERE pa.status IN ('PENDING', 'UNKNOWN')
         AND pa.created_at < now() - interval '15 minutes'
       FOR UPDATE SKIP LOCKED
       LIMIT 20`
    );

    for (const att of stale.rows) {
      await client.query(
        `UPDATE payment_attempts
         SET status = 'FAILED', version = version + 1
         WHERE id = $1`,
        [att.id]
      );

      const ob = await client.query<{ order_id: string }>(
        'SELECT order_id FROM payment_obligations WHERE id = $1',
        [att.obligation_id]
      );

      if (ob.rows[0]?.order_id) {
        await client.query(
          `INSERT INTO payment_exceptions(id, order_id, attempt_id, kind, status)
           SELECT $1, $2, $3, 'TIMEOUT', 'OPEN'
           WHERE NOT EXISTS (
             SELECT 1 FROM payment_exceptions WHERE attempt_id = $3 AND kind = 'TIMEOUT'
           )`,
          ['exc_' + randomBytes(8).toString('hex'), ob.rows[0].order_id, att.id]
        );
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    console.error('Payment reconciliation worker error:', err);
  } finally {
    client.release();
  }
}

/** Runs all background worker jobs until the process receives a termination signal. */
async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = getDatabasePool();
  let stopping = false;
  process.on('SIGINT', () => { stopping = true; });
  process.on('SIGTERM', () => { stopping = true; });

  console.log('Commerce background worker started.');
  try {
    while (!stopping) {
      try {
        await resumeDueAvailability(pool);
        await processOutboxEvents(pool);
        await releaseExpiredReservations(pool);
        await processScheduledPublications(pool);
        await reconcileStalePayments(pool);
      } catch (error) {
        console.error('Worker loop iteration encountered an error:', error);
      }
      if (!stopping) await new Promise(resolve => setTimeout(resolve, 5000));
    }
  } finally {
    await closeDatabasePool();
    console.log('Commerce background worker stopped cleanly.');
  }
}

void main();
