import { Pool } from 'pg';
import { randomBytes } from 'node:crypto';
import { resumeDueAvailability } from './modules/catalog/availability-scheduler';

/** Processes pending events in the outbox table. */
async function processOutboxEvents(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    const events = await client.query<{
      id: string;
      event_type: string;
      aggregate_id: string;
      payload: any;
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
  } catch (err) {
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

    for (const res of expired.rows) {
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
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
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
       WHERE status = 'PENDING' AND publish_at <= now()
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
    await client.query('ROLLBACK');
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
       WHERE pa.status = 'PENDING'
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
           VALUES($1, $2, $3, 'TIMEOUT', 'OPEN')
           ON CONFLICT DO NOTHING`,
          ['exc_' + randomBytes(8).toString('hex'), ob.rows[0].order_id, att.id]
        );
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Payment reconciliation worker error:', err);
  } finally {
    client.release();
  }
}

/** Runs all background worker jobs until the process receives a termination signal. */
async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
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
    await pool.end();
    console.log('Commerce background worker stopped cleanly.');
  }
}

void main();
