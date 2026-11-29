import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class FulfillmentRepository implements OnModuleDestroy {
  private readonly pool = getDatabasePool();

  async onModuleDestroy(): Promise<void> {}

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

  async getPreparationQueue(): Promise<{ snapshotVersion: number; items: object[] }> {
    const res = await this.pool.query<{
      unit_id: string;
      order_id: string;
      status: string;
      note: string | null;
      product_name: string;
      variant_name: string;
      order_version: number;
    }>(`
      SELECT u.id AS unit_id, u.order_id, u.status, u.note,
             p.name AS product_name, v.name AS variant_name,
             o.version AS order_version
      FROM order_units u
      JOIN orders o ON o.id = u.order_id
      JOIN catalog_products p ON p.id = u.product_id
      JOIN catalog_variants v ON v.id = u.variant_id
      WHERE u.status IN ('QUEUED', 'PENDING', 'STARTED', 'ISSUE')
        AND o.status != 'CANCELLED'
      ORDER BY u.created_at ASC, u.id ASC
    `);

    const unitIds = res.rows.map(r => r.unit_id);
    const optMap = new Map<string, string[]>();
    if (unitIds.length > 0) {
      const optRes = await this.pool.query<{ unit_id: string; name: string }>(
        `SELECT uo.unit_id, mo.name
         FROM order_unit_options uo
         JOIN catalog_modifier_options mo ON mo.id = uo.option_id
         WHERE uo.unit_id = ANY($1::text[])
         ORDER BY mo.id ASC`,
        [unitIds]
      );
      for (const row of optRes.rows) {
        const list = optMap.get(row.unit_id) || [];
        list.push(row.name);
        optMap.set(row.unit_id, list);
      }
    }

    const items = res.rows.map(r => {
      let allowedActions: string[] = [];
      if (r.status === 'QUEUED' || r.status === 'PENDING') {
        allowedActions = ['START'];
      } else if (r.status === 'STARTED' || r.status === 'ISSUE') {
        allowedActions = ['READY', 'REMAKE'];
      }
      return {
        orderId: r.order_id,
        orderCode: r.order_id.replace(/^ord_/, 'T'),
        orderVersion: r.order_version,
        unitId: r.unit_id,
        productName: r.product_name,
        variantName: r.variant_name,
        optionNames: optMap.get(r.unit_id) || [],
        note: r.note,
        status: r.status === 'PENDING' ? 'QUEUED' : r.status,
        etaAt: null,
        allowedActions,
      };
    });

    const maxVer = res.rows.reduce((m, r) => Math.max(m, r.order_version), 1);
    return {
      snapshotVersion: maxVer,
      items,
    };
  }
}
