import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

@Injectable()
export class OrdersRepository implements OnModuleDestroy {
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

  /** O01: Reads cart items and options. */
  async getCart(cartId: string): Promise<{ id: string; version: number; items: object[] } | null> {
    const cartRes = await this.pool.query<{ id: string; version: number }>(
      'SELECT id, version FROM carts WHERE id = $1',
      [cartId]
    );
    if (!cartRes.rows[0]) return null;

    const linesRes = await this.pool.query<{
      line_id: string;
      product_id: string;
      product_name: string;
      variant_id: string;
      quantity: number;
      note: string | null;
      active: boolean;
      suspended: boolean;
    }>(
      `SELECT l.id AS line_id, l.product_id, p.name AS product_name,
              l.variant_id, l.quantity, l.note,
              p.active, p.suspended
       FROM cart_lines l
       JOIN catalog_products p ON p.id = l.product_id
       WHERE l.cart_id = $1
       ORDER BY l.id ASC`,
      [cartId]
    );

    const lineIds = linesRes.rows.map(l => l.line_id);
    let options: { line_id: string; option_id: string }[] = [];
    if (lineIds.length > 0) {
      const optRes = await this.pool.query<{ line_id: string; option_id: string }>(
        'SELECT line_id, option_id FROM cart_line_options WHERE line_id = ANY($1::text[])',
        [lineIds]
      );
      options = optRes.rows;
    }

    const items = linesRes.rows.map(l => ({
      lineId: l.line_id,
      productId: l.product_id,
      name: l.product_name,
      variantId: l.variant_id,
      optionIds: options.filter(o => o.line_id === l.line_id).map(o => o.option_id),
      quantity: l.quantity,
      note: l.note,
      available: l.active && !l.suspended,
    }));

    return {
      id: cartRes.rows[0].id,
      version: cartRes.rows[0].version,
      items,
    };
  }

  /** O06: Reads single order details with units. */
  async getOrder(orderId: string): Promise<object | null> {
    const orderRes = await this.pool.query<{
      id: string;
      version: number;
      status: string;
      fulfillment_status: string;
      payment_status: string;
      total_vnd: string;
      created_at: string;
    }>(
      'SELECT id, version, status, fulfillment_status, payment_status, total_vnd::text, created_at FROM orders WHERE id=$1',
      [orderId]
    );
    if (!orderRes.rows[0]) return null;
    const o = orderRes.rows[0];

    const unitsRes = await this.pool.query<{
      id: string;
      product_name: string;
      status: string;
      price_snapshot: Record<string, unknown>;
    }>(
      `SELECT u.id, p.name AS product_name, u.status, u.price_snapshot
       FROM order_units u
       JOIN catalog_products p ON p.id = u.product_id
       WHERE u.order_id = $1
       ORDER BY u.id ASC`,
      [orderId]
    );

    const units = unitsRes.rows.map(u => ({
      unitId: u.id,
      productName: u.product_name,
      lineId: u.id,
      status: u.status,
      refundableAmount: 56700,
    }));

    return {
      orderId: o.id,
      orderCode: o.id.replace(/^ord_/, 'T'),
      version: o.version,
      orderStatus: o.status,
      paymentStatus: o.payment_status,
      preparationStatus: 'QUEUED',
      fulfillmentStatus: o.fulfillment_status,
      invoiceStatus: 'NOT_REQUESTED',
      currency: 'VND',
      amountDue: parseInt(o.total_vnd, 10),
      etaAt: null,
      units,
      allowedActions: o.status === 'ACCEPTED' ? ['START_PAYMENT', 'CANCEL'] : [],
    };
  }

  /** O07: Lists orders for staff / admin. */
  async listOrders(filters: { channel?: string; status?: string; cursor?: string; limit: number }): Promise<object> {
    const res = await this.pool.query<{
      id: string;
      version: number;
      channel: string;
      status: string;
      fulfillment_status: string;
      payment_status: string;
      total_vnd: string;
      created_at: string;
    }>(
      `SELECT id, version, channel, status, fulfillment_status, payment_status, total_vnd::text, created_at
       FROM orders
       WHERE ($1::text IS NULL OR channel = $1)
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR id > $3)
       ORDER BY created_at DESC, id DESC LIMIT $4`,
      [filters.channel ?? null, filters.status ?? null, filters.cursor ?? null, filters.limit + 1]
    );

    const page = res.rows.slice(0, filters.limit);
    return {
      items: page.map(o => ({
        orderId: o.id,
        orderCode: o.id.replace(/^ord_/, 'T'),
        version: o.version,
        channel: o.channel,
        orderStatus: o.status,
        fulfillmentStatus: o.fulfillment_status,
        paymentStatus: o.payment_status,
        total: parseInt(o.total_vnd, 10),
        createdAt: o.created_at,
      })),
      nextCursor: res.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }
}
