import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

@Injectable()
export class FulfillmentRepository implements OnModuleDestroy {
  private readonly pool = new Pool({ connectionString: process.env.DATABASE_URL });

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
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
      WHERE u.status IN ('QUEUED', 'PENDING', 'STARTED')
      ORDER BY u.created_at ASC, u.id ASC
    `);

    const items = res.rows.map(r => {
      let allowedActions: string[] = [];
      if (r.status === 'QUEUED' || r.status === 'PENDING') {
        allowedActions = ['START'];
      } else if (r.status === 'STARTED') {
        allowedActions = ['READY', 'REMAKE'];
      }
      return {
        orderId: r.order_id,
        orderCode: r.order_id.replace(/^ord_/, 'T'),
        unitId: r.unit_id,
        productName: r.product_name,
        variantName: r.variant_name,
        optionNames: [],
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
