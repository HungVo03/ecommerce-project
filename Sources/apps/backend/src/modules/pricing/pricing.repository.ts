import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { EnhancedCouponRow } from './promotions.types';

@Injectable()
export class PricingRepository implements OnModuleDestroy {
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

  /** Lists coupons with pagination and filtering. */
  async listCoupons(filters: { q?: string; active?: boolean; cursor?: string; limit: number }): Promise<object> {
    const res = await this.pool.query<EnhancedCouponRow>(
      `SELECT id, code, title, description, target_config, condition_rules, reward_rules,
              starts_at, ends_at, usage_limit, max_usage_per_customer, times_used, active, version,
              rule_type, percent_basis_points, amount_vnd::text
       FROM coupons
       WHERE ($1::text IS NULL OR strpos(lower(code), lower($1)) > 0 OR strpos(lower(title), lower($1)) > 0)
         AND ($2::boolean IS NULL OR active = $2)
         AND ($3::text IS NULL OR id > $3)
       ORDER BY id ASC LIMIT $4`,
      [filters.q ?? null, filters.active ?? null, filters.cursor ?? null, filters.limit + 1]
    );

    const page = res.rows.slice(0, filters.limit);
    return {
      items: page.map(r => ({
        id: r.id,
        code: r.code,
        title: r.title || r.code,
        description: r.description,
        targetConfig: r.target_config || { audience: 'ALL' },
        conditionRules: r.condition_rules || {},
        rewardRules: r.reward_rules || {
          rewardType: r.rule_type === 'FIXED' ? 'FIXED_AMOUNT' : 'PERCENT',
          percentBasisPoints: r.percent_basis_points,
          amountVnd: r.amount_vnd ? Number(r.amount_vnd) : null,
        },
        maxUsagePerCustomer: r.max_usage_per_customer ?? 1,
        timesUsed: r.times_used || 0,
        version: r.version,
        ruleType: r.rule_type,
        percentBasisPoints: r.percent_basis_points,
        amountVnd: r.amount_vnd ? Number(r.amount_vnd) : null,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        usageLimit: r.usage_limit,
        active: r.active,
      })),
      nextCursor: res.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }

  /** Reads a coupon by code. */
  async findCouponByCode(client: PoolClient, code: string): Promise<EnhancedCouponRow | undefined> {
    const res = await client.query<EnhancedCouponRow>(
      `SELECT id, code, title, description, target_config, condition_rules, reward_rules,
              starts_at, ends_at, usage_limit, max_usage_per_customer, times_used, active, version,
              rule_type, percent_basis_points, amount_vnd::text
       FROM coupons WHERE code = $1`,
      [code]
    );
    return res.rows[0];
  }
}
