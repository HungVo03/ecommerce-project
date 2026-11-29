import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { randomBytes } from 'node:crypto';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class ReportingRepository implements OnModuleDestroy {
  private readonly pool = getDatabasePool();

  async onModuleDestroy(): Promise<void> {}

  private normalizeDateBound(value: string | undefined, endOfDay: boolean): string | null {
    if (!value) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return endOfDay ? `${trimmed}T23:59:59.999+07:00` : `${trimmed}T00:00:00.000+07:00`;
    }
    return trimmed;
  }

  async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getPendingPaymentExceptionsCount(): Promise<number> {
    const res = await this.pool.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM payment_exceptions WHERE status IN ('PENDING', 'OPEN')"
    );
    return res.rows[0]?.count ?? 0;
  }

  async getOverdueCareCasesCount(): Promise<number> {
    const res = await this.pool.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM care_cases WHERE status NOT IN ('RESOLVED', 'CLOSED') AND (due_at < now() OR assignee_id IS NULL)"
    );
    return res.rows[0]?.count ?? 0;
  }

  async getLowStockIngredientsCount(): Promise<number> {
    const res = await this.pool.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM ingredients WHERE active = true AND on_hand <= low_stock_threshold"
    );
    return res.rows[0]?.count ?? 0;
  }

  async getOverdueOrdersCount(): Promise<number> {
    const res = await this.pool.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM orders WHERE status IN ('PENDING', 'ACCEPTED') AND fulfillment_status IN ('PENDING', 'PREPARING') AND created_at < now() - interval '15 minutes'"
    );
    return res.rows[0]?.count ?? 0;
  }

  /** R01: Checks whether analytics consent has been withdrawn for a customer or subject key hash. */
  async isAnalyticsConsentWithdrawn(customerId?: string, subjectKeyHash?: string): Promise<boolean> {
    if (!customerId && !subjectKeyHash) return false;
    const res = await this.pool.query<{ granted: boolean }>(
      `SELECT granted
       FROM consent_ledger
       WHERE purpose = 'ANALYTICS'
         AND (
           ($1::text IS NOT NULL AND customer_id = $1)
           OR ($2::text IS NOT NULL AND subject_key_hash = $2)
         )
       ORDER BY effective_at DESC
       LIMIT 1`,
      [customerId ?? null, subjectKeyHash ?? null]
    );
    return res.rows[0]?.granted === false;
  }

  /** R01: Collect client event. */
  async recordClientEvent(event: {
    eventId: string;
    schemaVersion: number;
    eventType: string;
    subjectKeyHash?: string;
    occurredAt: string;
    properties: Record<string, unknown>;
  }): Promise<void> {
    await this.pool.query(
      `INSERT INTO reporting_events(id, schema_version, event_type, subject_key_hash, properties, occurred_at)
       VALUES($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [
        event.eventId,
        event.schemaVersion,
        event.eventType,
        event.subjectKeyHash ?? null,
        JSON.stringify(event.properties),
        event.occurredAt,
      ]
    );
  }

  /** R02: Read conversion funnel report from reporting_events. */
  async getFunnelReport(params: { dateFrom?: string; dateTo?: string; channel?: string }): Promise<object> {
    const dateFrom = this.normalizeDateBound(params.dateFrom, false);
    const dateTo = this.normalizeDateBound(params.dateTo, true);
    const res = await this.pool.query<{ event_type: string; count: string }>(
      `SELECT event_type, count(*)::text AS count
       FROM reporting_events
       WHERE ($1::timestamptz IS NULL OR occurred_at >= $1)
         AND ($2::timestamptz IS NULL OR occurred_at <= $2)
         AND ($3::text IS NULL OR properties->>'channel' = $3)
       GROUP BY event_type`,
      [dateFrom, dateTo, params.channel ?? null]
    );
    const map = new Map(res.rows.map(r => [r.event_type, parseInt(r.count, 10)]));
    const viewCount = map.get('VIEW_ITEM') ?? 0;
    const cartCount = map.get('ADD_TO_CART') ?? 0;
    const checkoutCount = map.get('BEGIN_CHECKOUT') ?? 0;
    const purchaseCount = map.get('PURCHASE') ?? 0;
    return {
      dataAsOf: new Date().toISOString(),
      steps: [
        { eventType: 'VIEW_ITEM', count: viewCount },
        { eventType: 'ADD_TO_CART', count: cartCount },
        { eventType: 'BEGIN_CHECKOUT', count: checkoutCount },
        { eventType: 'PURCHASE', count: purchaseCount },
      ],
      trackingCoverage: viewCount > 0 ? Number((purchaseCount / viewCount).toFixed(4)) : null,
      definitionVersion: 'funnel_v1',
    };
  }

  /** R03: Read finance report from orders, payment_receipts, refunds, and cash_shifts. */
  async getFinanceReport(params: { dateFrom?: string; dateTo?: string; channel?: string }): Promise<object> {
    const dateFrom = this.normalizeDateBound(params.dateFrom, false);
    const dateTo = this.normalizeDateBound(params.dateTo, true);
    const channel = params.channel ?? null;

    const fromMs = dateFrom ? Date.parse(dateFrom) : NaN;
    const toMs = dateTo ? Date.parse(dateTo) : NaN;
    const rangeHours = Number.isFinite(fromMs) && Number.isFinite(toMs) ? (toMs - fromMs) / 3_600_000 : 24;
    const isHourly = rangeHours <= 36;

    const [
      ordersRes,
      cupsRes,
      receiptsRes,
      refundsRes,
      cashVarianceRes,
      channelOrdersRes,
      channelReceiptsRes,
      channelRefundsRes,
      categoryRes,
      seriesOrdersRes,
      seriesReceiptsRes,
      seriesRefundsRes,
    ] = await Promise.all([
      this.pool.query<{
        count: string;
        paid_count: string;
        unpaid_count: string;
        unpaid_total: string;
        total: string;
        gross: string;
        discount: string;
      }>(
        `SELECT count(*)::text AS count,
                count(*) FILTER (WHERE o.payment_status = 'PAID')::text AS paid_count,
                count(*) FILTER (WHERE o.payment_status <> 'PAID')::text AS unpaid_count,
                coalesce(sum(CASE WHEN o.payment_status <> 'PAID' THEN o.total_vnd ELSE 0 END), 0)::text AS unpaid_total,
                coalesce(sum(o.total_vnd), 0)::text AS total,
                coalesce(sum(coalesce(q.subtotal_vnd, o.total_vnd)), 0)::text AS gross,
                coalesce(sum(coalesce(q.discount_vnd, 0)), 0)::text AS discount
         FROM orders o
         LEFT JOIN quotes q ON q.id = o.quote_id
         WHERE o.status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ count: string }>(
        `SELECT count(u.id)::text AS count
         FROM order_units u
         JOIN orders o ON o.id = u.order_id
         WHERE o.status <> 'CANCELLED'
           AND u.status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ total: string }>(
        `SELECT coalesce(sum(r.amount_vnd), 0)::text AS total
         FROM payment_receipts r
         JOIN orders o ON o.id = r.order_id
         WHERE o.status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ total: string }>(
        `SELECT coalesce(sum(rf.amount_vnd), 0)::text AS total
         FROM refunds rf
         JOIN orders o ON o.id = rf.order_id
         WHERE rf.status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ variance: string }>(
        `SELECT coalesce(sum(
           coalesce(cs.counted_amount_vnd, 0) - cs.opening_amount_vnd - coalesce((
             SELECT sum(cc.amount_vnd) FROM cash_collections cc WHERE cc.shift_id = cs.id
           ), 0)
         ), 0)::text AS variance
         FROM cash_shifts cs
         WHERE cs.status = 'CLOSED'
           AND ($1::timestamptz IS NULL OR cs.closed_at >= $1)
           AND ($2::timestamptz IS NULL OR cs.closed_at <= $2)`,
        [dateFrom, dateTo]
      ),
      this.pool.query<{ channel: string; orders: string; cups: string }>(
        `SELECT upper(o.channel) AS channel,
                count(DISTINCT o.id)::text AS orders,
                count(u.id) FILTER (WHERE u.status <> 'CANCELLED')::text AS cups
         FROM orders o
         LEFT JOIN order_units u ON u.order_id = o.id
         WHERE o.status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)
         GROUP BY upper(o.channel)`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ channel: string; total: string }>(
        `SELECT upper(o.channel) AS channel,
                coalesce(sum(r.amount_vnd), 0)::text AS total
         FROM payment_receipts r
         JOIN orders o ON o.id = r.order_id
         WHERE o.status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)
         GROUP BY upper(o.channel)`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ channel: string; total: string }>(
        `SELECT upper(o.channel) AS channel,
                coalesce(sum(rf.amount_vnd), 0)::text AS total
         FROM refunds rf
         JOIN orders o ON o.id = rf.order_id
         WHERE rf.status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)
         GROUP BY upper(o.channel)`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ category_id: string; category_name: string; cups: string; revenue: string }>(
        `SELECT c.id AS category_id,
                c.name AS category_name,
                count(u.id)::text AS cups,
                coalesce(sum(
                  GREATEST(0,
                    coalesce(
                      (u.price_snapshot->>'unitPrice')::numeric,
                      (u.price_snapshot->>'unitPriceVnd')::numeric,
                      (u.price_snapshot->>'amount')::numeric,
                      0
                    ) - coalesce((u.price_snapshot->>'discount')::numeric, 0)
                  )
                ), 0)::bigint::text AS revenue
         FROM order_units u
         JOIN orders o ON o.id = u.order_id
         JOIN catalog_products p ON p.id = u.product_id
         JOIN catalog_categories c ON c.id = p.category_id
         WHERE o.status <> 'CANCELLED'
           AND u.status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR o.created_at >= $1)
           AND ($2::timestamptz IS NULL OR o.created_at <= $2)
           AND ($3::text IS NULL OR o.channel = $3)
         GROUP BY c.id, c.name
         ORDER BY coalesce(sum(
                  GREATEST(0,
                    coalesce(
                      (u.price_snapshot->>'unitPrice')::numeric,
                      (u.price_snapshot->>'unitPriceVnd')::numeric,
                      (u.price_snapshot->>'amount')::numeric,
                      0
                    ) - coalesce((u.price_snapshot->>'discount')::numeric, 0)
                  )
                ), 0) DESC, count(u.id) DESC`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ bucket: string; orders: string; cups: string }>(
        isHourly
          ? `SELECT to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24') AS bucket,
                    count(DISTINCT o.id)::text AS orders,
                    count(u.id) FILTER (WHERE u.status <> 'CANCELLED')::text AS cups
             FROM orders o
             LEFT JOIN order_units u ON u.order_id = o.id
             WHERE o.status <> 'CANCELLED'
               AND ($1::timestamptz IS NULL OR o.created_at >= $1)
               AND ($2::timestamptz IS NULL OR o.created_at <= $2)
               AND ($3::text IS NULL OR o.channel = $3)
             GROUP BY to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24')`
          : `SELECT to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS bucket,
                    count(DISTINCT o.id)::text AS orders,
                    count(u.id) FILTER (WHERE u.status <> 'CANCELLED')::text AS cups
             FROM orders o
             LEFT JOIN order_units u ON u.order_id = o.id
             WHERE o.status <> 'CANCELLED'
               AND ($1::timestamptz IS NULL OR o.created_at >= $1)
               AND ($2::timestamptz IS NULL OR o.created_at <= $2)
               AND ($3::text IS NULL OR o.channel = $3)
             GROUP BY to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ bucket: string; total: string }>(
        isHourly
          ? `SELECT to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24') AS bucket,
                    coalesce(sum(r.amount_vnd), 0)::text AS total
             FROM payment_receipts r
             JOIN orders o ON o.id = r.order_id
             WHERE o.status <> 'CANCELLED'
               AND ($1::timestamptz IS NULL OR o.created_at >= $1)
               AND ($2::timestamptz IS NULL OR o.created_at <= $2)
               AND ($3::text IS NULL OR o.channel = $3)
             GROUP BY to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24')`
          : `SELECT to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS bucket,
                    coalesce(sum(r.amount_vnd), 0)::text AS total
             FROM payment_receipts r
             JOIN orders o ON o.id = r.order_id
             WHERE o.status <> 'CANCELLED'
               AND ($1::timestamptz IS NULL OR o.created_at >= $1)
               AND ($2::timestamptz IS NULL OR o.created_at <= $2)
               AND ($3::text IS NULL OR o.channel = $3)
             GROUP BY to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
        [dateFrom, dateTo, channel]
      ),
      this.pool.query<{ bucket: string; total: string }>(
        isHourly
          ? `SELECT to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24') AS bucket,
                    coalesce(sum(rf.amount_vnd), 0)::text AS total
             FROM refunds rf
             JOIN orders o ON o.id = rf.order_id
             WHERE rf.status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')
               AND ($1::timestamptz IS NULL OR o.created_at >= $1)
               AND ($2::timestamptz IS NULL OR o.created_at <= $2)
               AND ($3::text IS NULL OR o.channel = $3)
             GROUP BY to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24')`
          : `SELECT to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS bucket,
                    coalesce(sum(rf.amount_vnd), 0)::text AS total
             FROM refunds rf
             JOIN orders o ON o.id = rf.order_id
             WHERE rf.status NOT IN ('FAILED', 'REJECTED', 'CANCELLED')
               AND ($1::timestamptz IS NULL OR o.created_at >= $1)
               AND ($2::timestamptz IS NULL OR o.created_at <= $2)
               AND ($3::text IS NULL OR o.channel = $3)
             GROUP BY to_char(o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
        [dateFrom, dateTo, channel]
      ),
    ]);

    const count = parseInt(ordersRes.rows[0]?.count ?? '0', 10);
    const paidOrderCount = parseInt(ordersRes.rows[0]?.paid_count ?? '0', 10);
    const unpaidOrderCount = parseInt(ordersRes.rows[0]?.unpaid_count ?? '0', 10);
    const unpaidAmountVnd = parseInt(ordersRes.rows[0]?.unpaid_total ?? '0', 10);
    const orderValue = parseInt(ordersRes.rows[0]?.total ?? '0', 10);
    const grossSalesVnd = parseInt(ordersRes.rows[0]?.gross ?? '0', 10);
    const discountVnd = parseInt(ordersRes.rows[0]?.discount ?? '0', 10);
    const cupCount = parseInt(cupsRes.rows[0]?.count ?? '0', 10);
    const capturedAmount = parseInt(receiptsRes.rows[0]?.total ?? '0', 10);
    const refundedAmount = parseInt(refundsRes.rows[0]?.total ?? '0', 10);
    const cashVariance = parseInt(cashVarianceRes.rows[0]?.variance ?? '0', 10);
    const netSalesVnd = Math.max(0, capturedAmount - refundedAmount);

    const channelMap: Record<'POS' | 'WEB', { orders: number; cups: number; revenue: number }> = {
      POS: { orders: 0, cups: 0, revenue: 0 },
      WEB: { orders: 0, cups: 0, revenue: 0 },
    };
    const chRecMap = new Map(channelReceiptsRes.rows.map(r => [r.channel, parseInt(r.total, 10)]));
    const chRefMap = new Map(channelRefundsRes.rows.map(r => [r.channel, parseInt(r.total, 10)]));
    for (const row of channelOrdersRes.rows) {
      const key = row.channel === 'POS' ? 'POS' : 'WEB';
      channelMap[key].orders += parseInt(row.orders, 10);
      channelMap[key].cups += parseInt(row.cups, 10);
    }
    for (const key of ['POS', 'WEB'] as const) {
      const cap = chRecMap.get(key) ?? 0;
      const ref = chRefMap.get(key) ?? 0;
      channelMap[key].revenue = Math.max(0, cap - ref);
    }

    const categoryBreakdown = categoryRes.rows.map(r => ({
      categoryId: r.category_id,
      name: r.category_name,
      cups: parseInt(r.cups, 10),
      revenue: parseInt(r.revenue, 10),
    }));

    const seriesOrderMap = new Map(
      seriesOrdersRes.rows.map(r => [r.bucket, { orders: parseInt(r.orders, 10), cups: parseInt(r.cups, 10) }])
    );
    const seriesRecMap = new Map(seriesReceiptsRes.rows.map(r => [r.bucket, parseInt(r.total, 10)]));
    const seriesRefMap = new Map(seriesRefundsRes.rows.map(r => [r.bucket, parseInt(r.total, 10)]));

    const timeSeries: Array<{ label: string; rev: number; cups: number; orders: number }> = [];
    if (isHourly) {
      const observedHours = new Set<number>();
      for (const b of [...seriesOrderMap.keys(), ...seriesRecMap.keys()]) {
        const h = parseInt(b, 10);
        if (Number.isFinite(h)) observedHours.add(h);
      }
      const minHour = observedHours.size > 0 ? Math.min(8, ...observedHours) : 8;
      const maxHour = observedHours.size > 0 ? Math.max(22, ...observedHours) : 22;
      for (let h = minHour; h <= maxHour; h++) {
        const key = String(h).padStart(2, '0');
        const ord = seriesOrderMap.get(key);
        const rev = Math.max(0, (seriesRecMap.get(key) ?? 0) - (seriesRefMap.get(key) ?? 0));
        timeSeries.push({
          label: `${key}:00`,
          rev,
          cups: ord?.cups ?? 0,
          orders: ord?.orders ?? 0,
        });
      }
    } else if (Number.isFinite(fromMs) && Number.isFinite(toMs)) {
      const startDay = new Date(fromMs + 7 * 3_600_000);
      const endDay = new Date(toMs + 7 * 3_600_000);
      const cur = new Date(Date.UTC(startDay.getUTCFullYear(), startDay.getUTCMonth(), startDay.getUTCDate()));
      const end = new Date(Date.UTC(endDay.getUTCFullYear(), endDay.getUTCMonth(), endDay.getUTCDate()));
      let guard = 0;
      while (cur <= end && guard < 35) {
        const yyyy = cur.getUTCFullYear();
        const mm = String(cur.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(cur.getUTCDate()).padStart(2, '0');
        const key = `${yyyy}-${mm}-${dd}`;
        const ord = seriesOrderMap.get(key);
        const rev = Math.max(0, (seriesRecMap.get(key) ?? 0) - (seriesRefMap.get(key) ?? 0));
        timeSeries.push({
          label: `${dd}/${mm}`,
          rev,
          cups: ord?.cups ?? 0,
          orders: ord?.orders ?? 0,
        });
        cur.setUTCDate(cur.getUTCDate() + 1);
        guard++;
      }
    }

    return {
      dataAsOf: new Date().toISOString(),
      currency: 'VND',
      orderCount: count,
      paidOrderCount,
      unpaidOrderCount,
      unpaidAmountVnd,
      cupCount,
      orderValue,
      grossSalesVnd,
      discountVnd,
      capturedAmount,
      refundedAmount,
      netSalesVnd,
      cashVariance,
      channelBreakdown: channelMap,
      categoryBreakdown,
      timeSeries,
      definitionVersion: 'finance_v1',
    };
  }

  /** R04: Read inventory report from stock_ledger_entries and ingredients. */
  async getInventoryReport(params: { dateFrom?: string; dateTo?: string }): Promise<object> {
    const res = await this.pool.query<{
      id: string;
      name: string;
      unit: string;
      used: string;
      on_hand: string;
      low_stock_threshold: string;
    }>(
      `SELECT i.id,
              i.name,
              i.unit,
              coalesce(abs(sum(CASE WHEN sle.quantity_delta < 0 THEN sle.quantity_delta ELSE 0 END)), 0)::text AS used,
              i.on_hand::text AS on_hand,
              i.low_stock_threshold::text AS low_stock_threshold
       FROM ingredients i
       LEFT JOIN stock_ledger_entries sle
         ON sle.ingredient_id = i.id
         AND ($1::timestamptz IS NULL OR sle.occurred_at >= $1)
         AND ($2::timestamptz IS NULL OR sle.occurred_at <= $2)
       WHERE i.active = true
       GROUP BY i.id, i.name, i.unit, i.on_hand, i.low_stock_threshold
       ORDER BY (CASE WHEN i.on_hand <= i.low_stock_threshold THEN 0 ELSE 1 END) ASC,
                coalesce(abs(sum(CASE WHEN sle.quantity_delta < 0 THEN sle.quantity_delta ELSE 0 END)), 0) DESC,
                i.id ASC
       LIMIT 50`,
      [params.dateFrom ?? null, params.dateTo ?? null]
    );
    const remakeRes = await this.pool.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM preparation_events
       WHERE kind = 'REMAKE'
         AND ($1::timestamptz IS NULL OR created_at >= $1)
         AND ($2::timestamptz IS NULL OR created_at <= $2)`,
      [params.dateFrom ?? null, params.dateTo ?? null]
    );

    const items = res.rows.map(r => ({
      ingredientId: r.id,
      name: r.name,
      unit: r.unit,
      used: r.used,
      onHand: r.on_hand,
      lowStockThreshold: r.low_stock_threshold,
    }));
    return {
      dataAsOf: new Date().toISOString(),
      currency: 'VND',
      estimatedCost: 0,
      remakeCost: 0,
      remakeCount: parseInt(remakeRes.rows[0]?.count ?? '0', 10),
      items,
    };
  }

  /** R05: Read retention and RFM report from customers and orders. */
  async getRetentionReport(params: { dateFrom?: string; dateTo?: string; cohortUnit?: string }): Promise<object> {
    const periodFmt = params.cohortUnit?.toUpperCase() === 'WEEK' ? 'IYYY-IW' : 'YYYY-MM';
    const returningRes = await this.pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM (
         SELECT customer_id
         FROM orders
         WHERE customer_id IS NOT NULL
           AND status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)
         GROUP BY customer_id
         HAVING count(*) > 1
       ) t`,
      [params.dateFrom ?? null, params.dateTo ?? null]
    );
    const cohortRes = await this.pool.query<{ period: string; customers: string; returning_customers: string }>(
      `WITH cust_orders AS (
         SELECT customer_id,
                to_char(created_at, $3) AS period,
                count(*) OVER (PARTITION BY customer_id) AS total_orders
         FROM orders
         WHERE customer_id IS NOT NULL
           AND status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)
       )
       SELECT period,
              count(DISTINCT customer_id)::text AS customers,
              count(DISTINCT CASE WHEN total_orders > 1 THEN customer_id END)::text AS returning_customers
       FROM cust_orders
       GROUP BY period
       ORDER BY period DESC
       LIMIT 12`,
      [params.dateFrom ?? null, params.dateTo ?? null, periodFmt]
    );
    const recentRes = await this.pool.query<{ count: string }>(
      `SELECT count(DISTINCT customer_id)::text AS count
       FROM orders
       WHERE customer_id IS NOT NULL
         AND status <> 'CANCELLED'
         AND created_at >= now() - interval '30 days'`
    );

    const returningCustomerCount = parseInt(returningRes.rows[0]?.count ?? '0', 10);
    const recentCount = parseInt(recentRes.rows[0]?.count ?? '0', 10);
    const cohorts = cohortRes.rows.map((r, idx) => {
      const customers = parseInt(r.customers, 10);
      const ret = parseInt(r.returning_customers, 10);
      return {
        period: r.period,
        offset: idx,
        customers,
        returningRate: customers > 0 ? Number((ret / customers).toFixed(4)) : 0,
      };
    });

    return {
      dataAsOf: new Date().toISOString(),
      definitionVersion: 'rfm_v1',
      returningCustomerCount,
      cohorts,
      segments: [
        { code: 'RECENT', count: recentCount },
        { code: 'REPEAT', count: returningCustomerCount },
      ],
    };
  }

  /** R06: Read service metrics report from feedback, care_cases, and KDS fulfillment. */
  async getServiceMetricsReport(params: { dateFrom?: string; dateTo?: string }): Promise<object> {
    const dateFrom = this.normalizeDateBound(params.dateFrom, false);
    const dateTo = this.normalizeDateBound(params.dateTo, true);
    const [fbRes, careRes, kdsQueueRes, kdsOrdersRes, remakeRes] = await Promise.all([
      this.pool.query<{ count: string; satisfied: string; avg_rating: string | null }>(
        `SELECT count(*)::text AS count,
                count(*) FILTER (WHERE rating >= 4)::text AS satisfied,
                round(avg(rating)::numeric, 1)::text AS avg_rating
         FROM feedback
         WHERE ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)`,
        [dateFrom, dateTo]
      ),
      this.pool.query<{ eligible: string; met: string; overdue: string }>(
        `SELECT count(*) FILTER (WHERE due_at IS NOT NULL)::text AS eligible,
                count(*) FILTER (WHERE due_at IS NOT NULL AND status IN ('RESOLVED', 'CLOSED'))::text AS met,
                count(*) FILTER (WHERE status NOT IN ('RESOLVED', 'CLOSED') AND due_at < now())::text AS overdue
         FROM care_cases
         WHERE ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)`,
        [dateFrom, dateTo]
      ),
      this.pool.query<{ count: string }>(
        `SELECT count(u.id)::text AS count
         FROM order_units u
         JOIN orders o ON o.id = u.order_id
         WHERE o.status <> 'CANCELLED'
           AND u.status IN ('PENDING', 'PREPARING')`
      ),
      this.pool.query<{ total: string; delayed: string }>(
        `SELECT count(*)::text AS total,
                count(*) FILTER (
                  WHERE fulfillment_status IN ('PENDING', 'PREPARING')
                    AND created_at < now() - interval '15 minutes'
                )::text AS delayed
         FROM orders
         WHERE status <> 'CANCELLED'
           AND ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)`,
        [dateFrom, dateTo]
      ),
      this.pool.query<{ count: string }>(
        `SELECT count(*)::text AS count
         FROM preparation_events
         WHERE kind = 'REMAKE'
           AND ($1::timestamptz IS NULL OR created_at >= $1)
           AND ($2::timestamptz IS NULL OR created_at <= $2)`,
        [dateFrom, dateTo]
      ),
    ]);

    const fbCount = parseInt(fbRes.rows[0]?.count ?? '0', 10);
    const satisfied = parseInt(fbRes.rows[0]?.satisfied ?? '0', 10);
    const avgRating = fbRes.rows[0]?.avg_rating ? Number(fbRes.rows[0].avg_rating) : 0;
    const totalOrders = parseInt(kdsOrdersRes.rows[0]?.total ?? '0', 10);
    const delayedOrderCount = parseInt(kdsOrdersRes.rows[0]?.delayed ?? '0', 10);
    const onTimeOrderCount = Math.max(0, totalOrders - delayedOrderCount);
    const onTimeRate = totalOrders > 0 ? Number((onTimeOrderCount / totalOrders).toFixed(4)) : 1;

    return {
      dataAsOf: new Date().toISOString(),
      definitionVersion: 'care_v1',
      feedbackCount: fbCount,
      avgRating,
      csatRate: fbCount > 0 ? Number((satisfied / fbCount).toFixed(4)) : 0,
      slaEligibleCount: parseInt(careRes.rows[0]?.eligible ?? '0', 10),
      slaMetCount: parseInt(careRes.rows[0]?.met ?? '0', 10),
      overdueCount: parseInt(careRes.rows[0]?.overdue ?? '0', 10),
      kdsQueueCount: parseInt(kdsQueueRes.rows[0]?.count ?? '0', 10),
      onTimeRate,
      onTimeOrderCount,
      delayedOrderCount,
      remakeCount: parseInt(remakeRes.rows[0]?.count ?? '0', 10),
    };
  }

  /** R07: Create report export request. */
  async createReportExport(
    staffId: string,
    params: { reportType: string; format: string; dateFrom?: string; dateTo?: string }
  ): Promise<string> {
    const id = 'exp_' + randomBytes(8).toString('hex');
    await this.pool.query(
      `INSERT INTO report_exports(id, report_type, status, parameters, requested_by)
       VALUES($1, $2, 'READY', $3, $4)`,
      [id, params.reportType, JSON.stringify(params), staffId]
    );
    return id;
  }

  /** R08: Read report export status. */
  async getReportExport(exportId: string): Promise<object | null> {
    const res = await this.pool.query<{ id: string; status: string; created_at: string; expires_at: string | null }>(
      'SELECT id, status, created_at, expires_at FROM report_exports WHERE id = $1',
      [exportId]
    );
    if (!res.rows[0]) return null;
    return {
      exportId: res.rows[0].id,
      status: res.rows[0].status,
      downloadUrl: res.rows[0].status === 'READY' ? `https://downloads.example/report-${exportId}.csv` : null,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    };
  }

  /** R09: Read commerce performance report from order_units, orders, and reporting_events. */
  async getCommercePerformanceReport(params: { dateFrom?: string; dateTo?: string; channel?: string }): Promise<object> {
    const dateFrom = this.normalizeDateBound(params.dateFrom, false);
    const dateTo = this.normalizeDateBound(params.dateTo, true);
    const prods = await this.pool.query<{
      id: string;
      name: string;
      category_name: string;
      valid_units: string;
      revenue_vnd: string;
    }>(
      `SELECT p.id,
              p.name,
              coalesce(c.name, 'Khác') AS category_name,
              count(u.id)::text AS valid_units,
              coalesce(sum(
                GREATEST(0,
                  coalesce(
                    (u.price_snapshot->>'unitPrice')::numeric,
                    (u.price_snapshot->>'unitPriceVnd')::numeric,
                    (u.price_snapshot->>'amount')::numeric,
                    0
                  ) - coalesce((u.price_snapshot->>'discount')::numeric, 0)
                )
              ), 0)::bigint::text AS revenue_vnd
       FROM order_units u
       JOIN orders o ON o.id = u.order_id
       JOIN catalog_products p ON p.id = u.product_id
       LEFT JOIN catalog_categories c ON c.id = p.category_id
       WHERE o.status <> 'CANCELLED'
         AND u.status <> 'CANCELLED'
         AND ($1::timestamptz IS NULL OR o.created_at >= $1)
         AND ($2::timestamptz IS NULL OR o.created_at <= $2)
         AND ($3::text IS NULL OR o.channel = $3)
       GROUP BY p.id, p.name, c.name
       ORDER BY count(u.id) DESC, p.id ASC
       LIMIT 10`,
      [dateFrom, dateTo, params.channel ?? null]
    );
    const errRes = await this.pool.query<{ code: string; count: string }>(
      `SELECT coalesce(properties->>'errorCode', 'UNKNOWN') AS code, count(*)::text AS count
       FROM reporting_events
       WHERE event_type = 'CHECKOUT_ERROR'
         AND ($1::timestamptz IS NULL OR occurred_at >= $1)
         AND ($2::timestamptz IS NULL OR occurred_at <= $2)
         AND ($3::text IS NULL OR properties->>'channel' = $3)
       GROUP BY coalesce(properties->>'errorCode', 'UNKNOWN')
       ORDER BY count(*) DESC`,
      [dateFrom, dateTo, params.channel ?? null]
    );
    const obsRes = await this.pool.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM orders
       WHERE ($1::timestamptz IS NULL OR created_at >= $1)
         AND ($2::timestamptz IS NULL OR created_at <= $2)
         AND ($3::text IS NULL OR channel = $3)`,
      [dateFrom, dateTo, params.channel ?? null]
    );

    return {
      dataAsOf: new Date().toISOString(),
      definitionVersion: 'commerce_v1',
      topProducts: prods.rows.map(p => ({
        productId: p.id,
        name: p.name,
        categoryName: p.category_name,
        validUnits: parseInt(p.valid_units, 10),
        revenueVnd: parseInt(p.revenue_vnd, 10),
      })),
      checkoutErrors: errRes.rows.map(e => ({
        code: e.code,
        count: parseInt(e.count, 10),
      })),
      checkoutObservedCount: parseInt(obsRes.rows[0]?.count ?? '0', 10),
    };
  }

  /** S01: Polls recent DB mutations in orders, order_units, payment_receipts, refunds, and outbox_events since the given timestamp. */
  async pollStreamChanges(sinceIso: string): Promise<{
    hasChanges: boolean;
    latestAt: string;
    orderIds: string[];
    unitIds: string[];
    outboxIds: string[];
  }> {
    const [ordersRes, unitsRes, outboxRes, receiptsRes, refundsRes] = await Promise.all([
      this.pool.query<{ id: string; ts: string; epoch_ms: string }>(
        "SELECT id, created_at::text AS ts, (extract(epoch from created_at) * 1000)::text AS epoch_ms FROM orders WHERE created_at > $1::timestamptz ORDER BY created_at DESC LIMIT 20",
        [sinceIso]
      ),
      this.pool.query<{ id: string; ts: string; epoch_ms: string }>(
        "SELECT id, created_at::text AS ts, (extract(epoch from created_at) * 1000)::text AS epoch_ms FROM order_units WHERE created_at > $1::timestamptz ORDER BY created_at DESC LIMIT 20",
        [sinceIso]
      ),
      this.pool.query<{ id: string; ts: string; epoch_ms: string }>(
        "SELECT id, created_at::text AS ts, (extract(epoch from created_at) * 1000)::text AS epoch_ms FROM outbox_events WHERE created_at > $1::timestamptz ORDER BY created_at DESC LIMIT 20",
        [sinceIso]
      ),
      this.pool.query<{ id: string; order_id: string; ts: string; epoch_ms: string }>(
        "SELECT id, order_id, received_at::text AS ts, (extract(epoch from received_at) * 1000)::text AS epoch_ms FROM payment_receipts WHERE received_at > $1::timestamptz ORDER BY received_at DESC LIMIT 20",
        [sinceIso]
      ),
      this.pool.query<{ id: string; order_id: string; ts: string; epoch_ms: string }>(
        "SELECT id, order_id, created_at::text AS ts, (extract(epoch from created_at) * 1000)::text AS epoch_ms FROM refunds WHERE created_at > $1::timestamptz ORDER BY created_at DESC LIMIT 20",
        [sinceIso]
      ),
    ]);

    const allRows = [
      ...ordersRes.rows,
      ...unitsRes.rows,
      ...outboxRes.rows,
      ...receiptsRes.rows,
      ...refundsRes.rows,
    ];

    let latestAt = sinceIso;
    let maxEpoch = -Infinity;
    for (const r of allRows) {
      const ep = Number(r.epoch_ms);
      if (Number.isFinite(ep) && ep > maxEpoch) {
        maxEpoch = ep;
        latestAt = r.ts;
      }
    }

    const orderIds = Array.from(
      new Set([
        ...ordersRes.rows.map(r => r.id),
        ...receiptsRes.rows.map(r => r.order_id),
        ...refundsRes.rows.map(r => r.order_id),
      ])
    );

    const hasChanges = allRows.length > 0;

    return {
      hasChanges,
      latestAt,
      orderIds,
      unitIds: unitsRes.rows.map(r => r.id),
      outboxIds: outboxRes.rows.map(r => r.id),
    };
  }
}
