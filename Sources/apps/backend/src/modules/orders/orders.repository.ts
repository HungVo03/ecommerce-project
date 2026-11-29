import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class OrdersRepository implements OnModuleDestroy {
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

  /** O06: Reads single order details with units, modifiers, pricing breakdown, and customer info. */
  async getOrder(orderId: string): Promise<object | null> {
    const orderRes = await this.pool.query<{
      id: string;
      version: number;
      channel: string;
      status: string;
      fulfillment_status: string;
      payment_status: string;
      total_vnd: string;
      contact: Record<string, unknown> | null;
      delivery_address: Record<string, unknown> | null;
      created_at: string;
      customer_id: string | null;
      customer_name: string | null;
      quote_snapshot: Record<string, unknown> | null;
      cash_method: string | null;
      attempt_provider: string | null;
    }>(
      `SELECT o.id, o.version, o.channel, o.status, o.fulfillment_status, o.payment_status, o.total_vnd::text,
              o.contact, o.delivery_address, o.created_at, o.customer_id,
              c.display_name AS customer_name,
              q.snapshot AS quote_snapshot,
              (SELECT cc.method FROM cash_collections cc WHERE cc.order_id = o.id ORDER BY cc.created_at DESC LIMIT 1) AS cash_method,
              (SELECT pa.provider FROM payment_attempts pa JOIN payment_obligations po ON po.id = pa.obligation_id WHERE po.order_id = o.id ORDER BY pa.created_at DESC LIMIT 1) AS attempt_provider
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       LEFT JOIN quotes q ON q.id = o.quote_id
       WHERE o.id = $1`,
      [orderId]
    );
    if (!orderRes.rows[0]) return null;
    const o = orderRes.rows[0];

    const unitsMap = await this.fetchOrderUnitsByOrderIds([orderId]);
    const units = unitsMap.get(orderId) || [];

    let preparationStatus = 'QUEUED';
    if (o.status === 'CANCELLED' || (units.length > 0 && units.every(u => u.status === 'CANCELLED'))) {
      preparationStatus = 'CANCELLED';
    } else if (units.length > 0 && units.every(u => u.status === 'READY' || u.status === 'CANCELLED')) {
      preparationStatus = 'READY';
    } else if (units.some(u => u.status === 'STARTED' || u.status === 'READY')) {
      preparationStatus = 'STARTED';
    }

    const totalVnd = parseInt(o.total_vnd, 10);
    const quoteSnap = (o.quote_snapshot || {}) as Record<string, unknown>;
    const subtotalVnd = Number(quoteSnap.subtotalVnd ?? totalVnd);
    const discountVnd = Number(quoteSnap.discountVnd ?? 0);
    const deliveryFeeVnd = Number(quoteSnap.deliveryFeeVnd ?? 0);
    const couponSnap = (quoteSnap.coupon || null) as Record<string, unknown> | null;
    const couponCode = (couponSnap?.code as string) || null;
    const contactObj = (o.contact && typeof o.contact === 'object') ? { ...o.contact } : {};
    if (!contactObj.name && o.customer_name) {
      contactObj.name = o.customer_name;
    }
    const paymentMethod = o.cash_method || o.attempt_provider || (o.channel === 'POS' ? 'COUNTER_CASH' : 'ONLINE_VIETQR');

    return {
      orderId: o.id,
      orderCode: o.id.replace(/^ord_/, 'T'),
      version: o.version,
      channel: o.channel,
      orderStatus: o.status,
      paymentStatus: o.payment_status,
      paymentMethod,
      preparationStatus,
      fulfillmentStatus: o.fulfillment_status,
      invoiceStatus: 'NOT_REQUESTED',
      currency: 'VND',
      amountDue: totalVnd,
      subtotalVnd,
      discountVnd,
      deliveryFeeVnd,
      couponCode,
      totalVnd,
      customerId: o.customer_id,
      contact: contactObj,
      deliveryAddress: o.delivery_address && Object.keys(o.delivery_address).length > 0 ? o.delivery_address : null,
      createdAt: o.created_at,
      etaAt: null,
      units,
      allowedActions: o.status === 'ACCEPTED' ? ['START_PAYMENT', 'CANCEL'] : [],
    };
  }

  private async fetchOrderUnitsByOrderIds(orderIds: string[]): Promise<Map<string, any[]>> {
    const unitsByOrder = new Map<string, any[]>();
    if (orderIds.length === 0) return unitsByOrder;

    const unitsRes = await this.pool.query<{
      id: string;
      order_id: string;
      product_name: string;
      variant_name: string | null;
      status: string;
      note: string | null;
      price_snapshot: Record<string, unknown> | string;
    }>(
      `SELECT u.id, u.order_id, p.name AS product_name, v.name AS variant_name, u.status, u.note, u.price_snapshot
       FROM order_units u
       JOIN catalog_products p ON p.id = u.product_id
       LEFT JOIN catalog_variants v ON v.id = u.variant_id
       WHERE u.order_id = ANY($1::text[])
       ORDER BY u.id ASC`,
      [orderIds]
    );

    const unitIds = unitsRes.rows.map(u => u.id);
    const unitOptionsRes = unitIds.length > 0
      ? await this.pool.query<{ unit_id: string; option_name: string; group_name: string }>(
          `SELECT ouo.unit_id, opt.name AS option_name, grp.name AS group_name
           FROM order_unit_options ouo
           JOIN catalog_modifier_options opt ON opt.id = ouo.option_id
           JOIN catalog_modifier_groups grp ON grp.id = opt.group_id
           WHERE ouo.unit_id = ANY($1::text[])
           ORDER BY grp.sort_order ASC, opt.name ASC`,
          [unitIds]
        )
      : { rows: [] as { unit_id: string; option_name: string; group_name: string }[] };

    const optionsByUnit = new Map<string, { option_name: string; group_name: string }[]>();
    for (const opt of unitOptionsRes.rows) {
      const list = optionsByUnit.get(opt.unit_id) || [];
      list.push(opt);
      optionsByUnit.set(opt.unit_id, list);
    }

    for (const u of unitsRes.rows) {
      const snap = typeof u.price_snapshot === 'string' ? JSON.parse(u.price_snapshot) : (u.price_snapshot || {});
      const rawPrice = snap.unitPrice ?? snap.unitPriceVnd ?? snap.amount;
      const discount = Number(snap.discount ?? 0);
      const refundable = rawPrice !== undefined ? Math.max(0, Number(rawPrice) - discount) : 0;

      const opts = optionsByUnit.get(u.id) || [];
      const toppings: string[] = [];
      let sugar: string | undefined;
      let ice: string | undefined;
      for (const opt of opts) {
        const gLower = opt.group_name.toLowerCase();
        if (gLower.includes('đường') || gLower.includes('sugar')) {
          sugar = opt.option_name;
        } else if (gLower.includes('đá') || gLower.includes('ice')) {
          ice = opt.option_name;
        } else {
          toppings.push(opt.option_name);
        }
      }
      const optionParts = opts.map(opt => opt.option_name);
      const optionsSummary = optionParts.length > 0 ? optionParts.join(' · ') : (u.note || 'Tiêu chuẩn');

      const list = unitsByOrder.get(u.order_id) || [];
      list.push({
        unitId: u.id,
        productName: u.product_name,
        variantName: u.variant_name || undefined,
        sugar,
        ice,
        toppings,
        optionsSummary,
        note: u.note,
        lineId: (snap.lineId as string) || u.id,
        status: u.status,
        priceSnapshot: Number(rawPrice ?? refundable),
        refundableAmount: refundable,
      });
      unitsByOrder.set(u.order_id, list);
    }

    return unitsByOrder;
  }

  /** O07: Lists orders for staff / admin with customer, unit count, prep status, and pricing summary. */
  async listOrders(filters: { channel?: string; status?: string; cursor?: string; limit: number }): Promise<object> {
    const res = await this.pool.query<{
      id: string;
      version: number;
      channel: string;
      status: string;
      fulfillment_status: string;
      payment_status: string;
      total_vnd: string;
      contact: Record<string, unknown> | null;
      delivery_address: Record<string, unknown> | null;
      created_at: string;
      customer_name: string | null;
      quote_snapshot: Record<string, unknown> | null;
      units_count: number;
      prep_status: string;
      cash_method: string | null;
      attempt_provider: string | null;
    }>(
      `SELECT o.id, o.version, o.channel, o.status, o.fulfillment_status, o.payment_status, o.total_vnd::text,
              o.contact, o.delivery_address, o.created_at,
              c.display_name AS customer_name,
              q.snapshot AS quote_snapshot,
              COALESCE(u_agg.units_count, 0)::int AS units_count,
              COALESCE(u_agg.prep_status, 'QUEUED') AS prep_status,
              (SELECT cc.method FROM cash_collections cc WHERE cc.order_id = o.id ORDER BY cc.created_at DESC LIMIT 1) AS cash_method,
              (SELECT pa.provider FROM payment_attempts pa JOIN payment_obligations po ON po.id = pa.obligation_id WHERE po.order_id = o.id ORDER BY pa.created_at DESC LIMIT 1) AS attempt_provider
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       LEFT JOIN quotes q ON q.id = o.quote_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS units_count,
                CASE
                  WHEN o.status = 'CANCELLED' OR BOOL_AND(u.status = 'CANCELLED') THEN 'CANCELLED'
                  WHEN BOOL_AND(u.status IN ('READY', 'CANCELLED')) THEN 'READY'
                  WHEN BOOL_OR(u.status IN ('STARTED', 'READY')) THEN 'PREPARING'
                  ELSE 'QUEUED'
                END AS prep_status
         FROM order_units u
         WHERE u.order_id = o.id
       ) u_agg ON true
       WHERE ($1::text IS NULL OR o.channel = $1)
         AND ($2::text IS NULL OR o.status = $2)
         AND ($3::text IS NULL OR o.id > $3)
       ORDER BY o.created_at DESC, o.id DESC LIMIT $4`,
      [filters.channel ?? null, filters.status ?? null, filters.cursor ?? null, filters.limit + 1]
    );

    const page = res.rows.slice(0, filters.limit);
    const unitsByOrder = await this.fetchOrderUnitsByOrderIds(page.map(o => o.id));

    return {
      items: page.map(o => {
        const contactObj = (o.contact && typeof o.contact === 'object') ? { ...o.contact } : {};
        if (!contactObj.name && o.customer_name) {
          contactObj.name = o.customer_name;
        }
        const quoteSnap = (o.quote_snapshot || {}) as Record<string, unknown>;
        const total = parseInt(o.total_vnd, 10);
        const subtotalVnd = Number(quoteSnap.subtotalVnd ?? total);
        const discountVnd = Number(quoteSnap.discountVnd ?? 0);
        const deliveryFeeVnd = Number(quoteSnap.deliveryFeeVnd ?? 0);
        const couponSnap = (quoteSnap.coupon || null) as Record<string, unknown> | null;
        const paymentMethod = o.cash_method || o.attempt_provider || (o.channel === 'POS' ? 'COUNTER_CASH' : 'ONLINE_VIETQR');

        return {
          orderId: o.id,
          orderCode: o.id.replace(/^ord_/, 'T'),
          version: o.version,
          channel: o.channel,
          orderStatus: o.status,
          fulfillmentStatus: o.fulfillment_status,
          prepStatus: o.prep_status,
          paymentStatus: o.payment_status,
          paymentMethod,
          unitsCount: o.units_count,
          units: unitsByOrder.get(o.id) || [],
          total,
          subtotalVnd,
          discountVnd,
          deliveryFeeVnd,
          couponCode: (couponSnap?.code as string) || null,
          contact: contactObj,
          deliveryAddress: o.delivery_address && Object.keys(o.delivery_address).length > 0 ? o.delivery_address : null,
          createdAt: o.created_at,
        };
      }),
      nextCursor: res.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }
}
