import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import { AccessService } from '../access/access.service';
import { deliveryFeeFor } from '../access/sales-policy';
import { PricingRepository } from './pricing.repository';
import {
  CouponRuleInput,
  EnhancedCouponRow,
  validatePromotionRuleInput,
  MembershipTier,
  OrderChannel,
  FulfillmentKind,
} from './promotions.types';
import {
  evaluateCouponEligibility,
  calculateCouponDiscount,
  CartLineContext,
  QuoteEvaluationContext,
  CustomerEvaluationContext,
} from './coupon-evaluator';

export { CouponRuleInput };

export interface QuoteInput {
  cartId: string;
  cartVersion: number;
  couponCode?: string | null;
  channel?: OrderChannel;
  fulfillment: {
    kind: FulfillmentKind;
    zoneId?: string;
  };
}

export interface PreviewQuoteItemInput {
  productId: string;
  variantId: string;
  optionIds?: string[];
  quantity: number;
}

export interface PreviewQuoteInput {
  items: PreviewQuoteItemInput[];
  couponCode?: string | null;
  channel?: OrderChannel;
  fulfillment: {
    kind: FulfillmentKind;
    zoneId?: string;
  };
}

@Injectable()
export class PricingService {
  constructor(
    private readonly access: AccessService,
    private readonly repository: PricingRepository
  ) {}

  /** Stores the variant price using the caller's transaction. */
  async saveVariantPrice(client: PoolClient, variantId: string, price: number): Promise<void> {
    await client.query(
      `INSERT INTO variant_prices(variant_id, amount_vnd) VALUES($1, $2)
       ON CONFLICT(variant_id) DO UPDATE SET amount_vnd = EXCLUDED.amount_vnd, version = variant_prices.version + 1`,
      [variantId, price]
    );
  }

  /** Stores an option surcharge using the caller's transaction. */
  async saveModifierPrice(client: PoolClient, optionId: string, price: number): Promise<void> {
    await client.query(
      `INSERT INTO modifier_prices(option_id, amount_vnd) VALUES($1, $2)
       ON CONFLICT(option_id) DO UPDATE SET amount_vnd = EXCLUDED.amount_vnd, version = modifier_prices.version + 1`,
      [optionId, price]
    );
  }

  /** Q02: Saves or updates a coupon rule with Hybrid JSONB Rule Engine. */
  async saveCouponRule(
    token: string,
    csrf: string,
    rawInput: Record<string, unknown>,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);
    const conflict = () => new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);

    // Support legacy and enhanced format
    const legacyRuleType = rawInput.ruleType as 'PERCENT' | 'FIXED' | undefined;
    const input: CouponRuleInput = {
      couponId: (rawInput.couponId as string) ?? null,
      expectedVersion: typeof rawInput.expectedVersion === 'number' ? rawInput.expectedVersion : null,
      code: (rawInput.code as string) || '',
      title: (rawInput.title as string) || undefined,
      description: (rawInput.description as string) || null,
      targetConfig: rawInput.targetConfig as any,
      conditionRules: rawInput.conditionRules as any,
      rewardRules: (rawInput.rewardRules as any) || {
        rewardType: legacyRuleType === 'FIXED' ? 'FIXED_AMOUNT' : 'PERCENT',
        percentBasisPoints: typeof rawInput.percentBasisPoints === 'number' ? rawInput.percentBasisPoints : undefined,
        amountVnd: typeof rawInput.amountVnd === 'number' ? rawInput.amountVnd : undefined,
      },
      startsAt: (rawInput.startsAt as string) || null,
      endsAt: (rawInput.endsAt as string) || null,
      usageLimit: typeof rawInput.usageLimit === 'number' ? rawInput.usageLimit : null,
      maxUsagePerCustomer: typeof rawInput.maxUsagePerCustomer === 'number' ? rawInput.maxUsagePerCustomer : 1,
      active: typeof rawInput.active === 'boolean' ? rawInput.active : true,
    };

    let validated: CouponRuleInput;
    try {
      validated = validatePromotionRuleInput(input);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Dữ liệu khuyến mãi không hợp lệ.';
      throw invalid(msg);
    }
    if (validated.startsAt && validated.endsAt && new Date(validated.startsAt) >= new Date(validated.endsAt)) {
      throw invalid('Thời gian kết thúc phải lớn hơn thời gian bắt đầu.');
    }

    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'pricing.manage');

      let id = validated.couponId;
      let version = 1;
      let before: object | null = null;

      // Extract legacy columns for database constraint and backward compatibility
      const ruleType = validated.rewardRules.rewardType === 'FIXED_AMOUNT' ? 'FIXED' : 'PERCENT';
      const percentBps = validated.rewardRules.percentBasisPoints ?? null;
      const amountVnd = validated.rewardRules.amountVnd ?? validated.rewardRules.shippingDiscountMaxVnd ?? null;

      try {
        if (id) {
          const old = await client.query<{ version: number }>('SELECT * FROM coupons WHERE id=$1 FOR UPDATE', [id]);
          if (!old.rows[0] || old.rows[0].version !== validated.expectedVersion) throw conflict();
          before = old.rows[0];
          version = (validated.expectedVersion || old.rows[0].version) + 1;
          await client.query(
            `UPDATE coupons SET
               code=$2, title=$3, description=$4, target_config=$5, condition_rules=$6, reward_rules=$7,
               rule_type=$8, percent_basis_points=$9, amount_vnd=$10, starts_at=$11, ends_at=$12,
               usage_limit=$13, max_usage_per_customer=$14, active=$15, version=$16
             WHERE id=$1`,
            [
              id,
              validated.code,
              validated.title,
              validated.description,
              JSON.stringify(validated.targetConfig),
              JSON.stringify(validated.conditionRules),
              JSON.stringify(validated.rewardRules),
              ruleType,
              percentBps,
              amountVnd,
              validated.startsAt,
              validated.endsAt,
              validated.usageLimit,
              validated.maxUsagePerCustomer,
              validated.active,
              version,
            ]
          );
        } else {
          id = 'cpn_' + randomBytes(8).toString('hex');
          await client.query(
            `INSERT INTO coupons(
               id, code, title, description, target_config, condition_rules, reward_rules,
               rule_type, percent_basis_points, amount_vnd, starts_at, ends_at,
               usage_limit, max_usage_per_customer, times_used, active, version
             )
             VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 0, $15, 1)`,
            [
              id,
              validated.code,
              validated.title,
              validated.description,
              JSON.stringify(validated.targetConfig),
              JSON.stringify(validated.conditionRules),
              JSON.stringify(validated.rewardRules),
              ruleType,
              percentBps,
              amountVnd,
              validated.startsAt,
              validated.endsAt,
              validated.usageLimit,
              validated.maxUsagePerCustomer,
              validated.active,
            ]
          );
        }
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === '23505') {
          throw new HttpException({ error: { code: 'DUPLICATE_COUPON_CODE', message: 'Mã giảm giá đã tồn tại.' } }, 409);
        }
        throw err;
      }

      const after = { id, version, code: validated.code, title: validated.title, active: validated.active };
      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'coupon.save', id, requestId, before, after, ip ?? null]
      );
      return { id, version };
    });
  }

  /** Deletes only coupons that have never been referenced by a quote. */
  async deleteCouponRule(token: string, csrf: string, id: string, requestId: string, ip: string | undefined): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'pricing.manage');
      const old = await client.query('SELECT * FROM coupons WHERE id=$1 FOR UPDATE', [id]);
      if (!old.rowCount) throw new HttpException({ error: { code: 'COUPON_NOT_FOUND', message: 'Mã giảm giá không tồn tại.' } }, 404);
      const references = await client.query('SELECT 1 FROM quotes WHERE coupon_id=$1 LIMIT 1', [id]);
      if (references.rowCount) throw new HttpException({ error: { code: 'COUPON_IN_USE', message: 'Mã đã được báo giá hoặc sử dụng; hãy tạm ngưng để giữ lịch sử.' } }, 409);
      await client.query('DELETE FROM coupons WHERE id=$1', [id]);
      await client.query('INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'coupon.delete', id, requestId, old.rows[0], null, ip ?? null]);
      return { id };
    });
  }

  /** Q03: Lists coupon rules for staff. */
  async listCouponRules(token: string, filters: { q?: string; active?: boolean; cursor?: string; limit: number }): Promise<object> {
    await this.access.requirePermission(token, 'pricing.promotions');
    return this.repository.listCoupons(filters);
  }

  /** Returns eligible audience coupons without exposing other members or internal rule data. */
  async listMemberCoupons(token: string): Promise<object> {
    const actor = await this.access.getSessionStaff(token);
    if (!actor.customer_id) throw new HttpException({ error: { code: 'FORBIDDEN', message: 'Chỉ hội viên được xem ưu đãi.' } }, 403);
    const customerId = actor.customer_id;
    return this.repository.transaction(async client => {
      const member = await client.query(`SELECT 1 FROM customers WHERE id=$1 AND status='ACTIVE' AND merged_into_id IS NULL`, [customerId]);
      if (!member.rowCount) throw new HttpException({ error: { code: 'FORBIDDEN', message: 'Hội viên không còn hoạt động.' } }, 403);
      const counts = await client.query<{ count: string }>(`SELECT count(*)::text AS count FROM orders WHERE customer_id=$1 AND status != 'CANCELLED'`, [customerId]);
      const orders = Number(counts.rows[0].count);
      const tier = orders >= 25 ? 'DIAMOND' : orders >= 10 ? 'GOLD' : orders >= 3 ? 'SILVER' : 'MEMBER';
      const coupons = await client.query<EnhancedCouponRow>(`SELECT id,code,title,description,target_config,condition_rules,reward_rules,starts_at,ends_at,usage_limit,max_usage_per_customer,times_used,active,version,rule_type,percent_basis_points,amount_vnd::text FROM coupons c WHERE c.active AND (c.starts_at IS NULL OR c.starts_at <= now()) AND (c.ends_at IS NULL OR c.ends_at >= now()) AND (c.usage_limit IS NULL OR c.times_used < c.usage_limit) AND (c.max_usage_per_customer IS NULL OR (SELECT count(*) FROM coupon_redemptions r JOIN orders o ON o.id=r.order_id WHERE r.coupon_id=c.id AND o.customer_id=$1 AND r.status='COMMITTED') < c.max_usage_per_customer) ORDER BY c.code LIMIT 200`, [customerId]);
      const nextTier = tier === 'MEMBER' ? 'SILVER' : tier === 'SILVER' ? 'GOLD' : tier === 'GOLD' ? 'DIAMOND' : null;
      const nextTierThreshold = tier === 'MEMBER' ? 3 : tier === 'SILVER' ? 10 : tier === 'GOLD' ? 25 : null;
      return {
        member: {
          tier,
          orderCount: orders,
          nextTier,
          nextTierThreshold,
        },
        items: coupons.rows.filter(c => {
          const target = c.target_config || { audience: 'ALL' };
          return target.audience === 'ALL' || (target.audience === 'NEW_CUSTOMER' && orders === 0) || (target.audience === 'MEMBERSHIP_TIER' && !!target.tiers?.includes(tier)) || (target.audience === 'SPECIFIC_CUSTOMERS' && !!target.customerIds?.includes(customerId));
        }).map(c => {
          const target = c.target_config || { audience: 'ALL' };
          const cond = c.condition_rules || {};
          return {
            id: c.id,
            code: c.code,
            title: c.title || c.code,
            description: c.description,
            startsAt: c.starts_at,
            endsAt: c.ends_at,
            maxUsagePerCustomer: c.max_usage_per_customer ?? null,
            remainingUsage: c.usage_limit !== null ? Math.max(0, c.usage_limit - (c.times_used || 0)) : null,
            reward: c.reward_rules,
            audience: target.audience || 'ALL',
            conditions: {
              minOrderVnd: cond.minSubtotalVnd ?? null,
              minQuantity: cond.minQuantity ?? null,
              allowedChannels: cond.channels ?? null,
              allowedFulfillment: cond.fulfillmentKinds ?? null,
              timeSchedule: cond.timeSchedule ?? null,
            },
          };
        }),
      };
    });
  }

  /** Verifies active member account and builds evaluation context. */
  private async resolveMemberEvaluationContext(
    client: PoolClient,
    customerId: string
  ): Promise<CustomerEvaluationContext> {
    const member = await client.query<{ status: string; merged_into_id: string | null }>(
      `SELECT c.status, c.merged_into_id
       FROM customers c
       JOIN "Account" a ON a.id = c.account_id AND a.active
       WHERE c.id = $1`,
      [customerId]
    );
    if (!member.rows[0] || member.rows[0].status !== 'ACTIVE' || member.rows[0].merged_into_id) {
      throw new HttpException({ error: { code: 'COUPON_MEMBER_REQUIRED', message: 'Hội viên không còn hoạt động.' } }, 403);
    }

    const [ordCountRes, accPhoneRes] = await Promise.all([
      client.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM orders WHERE customer_id = $1 AND status != 'CANCELLED'`,
        [customerId]
      ),
      client.query<{ phone: string | null }>(
        `SELECT a.phone FROM "Account" a JOIN customers c ON c.account_id = a.id WHERE c.id = $1 AND a.phone IS NOT NULL LIMIT 1`,
        [customerId]
      ),
    ]);
    const ordersCount = parseInt(ordCountRes.rows[0]?.count || '0', 10);
    let tier: MembershipTier = 'MEMBER';
    if (ordersCount >= 25) tier = 'DIAMOND';
    else if (ordersCount >= 10) tier = 'GOLD';
    else if (ordersCount >= 3) tier = 'SILVER';

    return {
      customerId,
      phone: accPhoneRes.rows[0]?.phone || undefined,
      ordersCount,
      tier,
    };
  }

  /** Evaluates coupon eligibility, usage limits, and computes discount breakdown. */
  private async evaluateAndCalculateCoupon(
    client: PoolClient,
    params: {
      couponCode: string;
      channel: OrderChannel;
      fulfillmentKind: FulfillmentKind;
      subtotal: number;
      totalQuantity: number;
      baseDeliveryFee: number;
      cartLinesContext: CartLineContext[];
      customerContext: CustomerEvaluationContext;
    }
  ) {
    const coupon = await this.repository.findCouponByCode(client, params.couponCode.trim());
    if (!coupon) {
      throw new HttpException({ error: { code: 'COUPON_NOT_FOUND', message: 'Mã giảm giá không tồn tại.' } }, 404);
    }

    if (params.customerContext.customerId && coupon.max_usage_per_customer) {
      const usedRes = await client.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM coupon_redemptions r
         JOIN orders o ON o.id = r.order_id
         WHERE r.coupon_id = $1 AND o.customer_id = $2 AND r.status = 'COMMITTED'`,
        [coupon.id, params.customerContext.customerId]
      );
      if (parseInt(usedRes.rows[0]?.count || '0', 10) >= coupon.max_usage_per_customer) {
        throw new HttpException(
          { error: { code: 'COUPON_PER_CUSTOMER_LIMIT_REACHED', message: 'Bạn đã sử dụng hết lượt cho mã giảm giá này.' } },
          400
        );
      }
    }

    const quoteEvalContext: QuoteEvaluationContext = {
      channel: params.channel,
      fulfillmentKind: params.fulfillmentKind,
      subtotal: params.subtotal,
      totalQuantity: params.totalQuantity,
    };

    const eligibility = evaluateCouponEligibility(coupon, quoteEvalContext, params.customerContext);
    if (!eligibility.eligible) {
      throw new HttpException(
        { error: { code: 'COUPON_NOT_ELIGIBLE', message: eligibility.reason || 'Mã giảm giá không đủ điều kiện.' } },
        400
      );
    }

    const calc = calculateCouponDiscount(coupon, params.cartLinesContext, params.subtotal, params.baseDeliveryFee);
    return { coupon, calc };
  }

  /** Stateless cart & coupon preview for Storefront CartDrawer before checkout. */
  async previewQuote(token: string, input: PreviewQuoteInput): Promise<object> {
    let customerId: string | null = null;
    if (input.couponCode) {
      let actor: { role?: string; customer_id?: string | null } | null = null;
      try {
        actor = token ? await this.access.getSessionStaff(token) : null;
      } catch {
        actor = null;
      }
      if (!actor || !actor.customer_id) {
        throw new HttpException(
          { error: { code: 'COUPON_MEMBER_REQUIRED', message: 'Vui lòng đăng nhập tài khoản hội viên để sử dụng mã ưu đãi.' } },
          403
        );
      }
      customerId = actor.customer_id;
    }

    return this.repository.transaction(async client => {
      const settings = await this.access.readSalesSettings(client);
      if ((input.fulfillment.kind === 'DELIVERY' && !settings.deliveryEnabled) || (input.fulfillment.kind === 'PICKUP' && !settings.pickupEnabled)) {
        throw new HttpException({ error: { code: 'FULFILLMENT_DISABLED', message: 'Phương thức nhận hàng hiện không khả dụng.' } }, 409);
      }

      const customerContext = customerId
        ? await this.resolveMemberEvaluationContext(client, customerId)
        : {};

      const validItems = input.items.filter(i => i.productId && i.variantId && Number.isSafeInteger(i.quantity) && i.quantity > 0);
      if (validItems.length === 0) {
        return {
          currency: 'VND',
          totals: { subtotal: 0, discount: 0, baseDeliveryFee: 0, deliveryDiscount: 0, deliveryFee: 0, otherFee: 0, tax: 0, total: 0 },
          coupon: null,
        };
      }

      const variantIds = Array.from(new Set(validItems.map(i => i.variantId)));
      const productIds = Array.from(new Set(validItems.map(i => i.productId)));
      const optionIds = Array.from(new Set(validItems.flatMap(i => i.optionIds || [])));

      const [varRes, prodRes, optRes] = await Promise.all([
        client.query<{ variant_id: string; amount_vnd: string }>(
          `SELECT variant_id, amount_vnd::text FROM variant_prices WHERE variant_id = ANY($1::text[])`,
          [variantIds]
        ),
        client.query<{ id: string; category_id: string | null }>(
          `SELECT id, category_id FROM catalog_products WHERE id = ANY($1::text[])`,
          [productIds]
        ),
        optionIds.length > 0
          ? client.query<{ option_id: string; amount_vnd: string }>(
              `SELECT option_id, amount_vnd::text FROM modifier_prices WHERE option_id = ANY($1::text[])`,
              [optionIds]
            )
          : Promise.resolve({ rows: [] as Array<{ option_id: string; amount_vnd: string }> }),
      ]);

      const varPriceMap = new Map(varRes.rows.map(r => [r.variant_id, parseInt(r.amount_vnd, 10)]));
      const prodCatMap = new Map(prodRes.rows.map(r => [r.id, r.category_id || undefined]));
      const optPriceMap = new Map(optRes.rows.map(r => [r.option_id, parseInt(r.amount_vnd, 10)]));

      let subtotal = 0;
      let totalQuantity = 0;
      const cartLinesContext: CartLineContext[] = validItems.map((item, idx) => {
        const basePrice = varPriceMap.get(item.variantId) ?? 0;
        const surcharge = (item.optionIds || []).reduce((sum, oid) => sum + (optPriceMap.get(oid) ?? 0), 0);
        const unitPrice = basePrice + surcharge;
        subtotal += unitPrice * item.quantity;
        totalQuantity += item.quantity;
        return {
          lineId: `preview_${idx}`,
          productId: item.productId,
          categoryId: prodCatMap.get(item.productId),
          unitPrice,
          quantity: item.quantity,
        };
      });

      const baseDeliveryFee = input.fulfillment.kind === 'DELIVERY'
        ? deliveryFeeFor(subtotal, settings.deliveryFeeVnd, settings.freeDeliveryThreshold)
        : 0;

      let discount = 0;
      let deliveryDiscount = 0;
      let couponSummary: object | null = null;

      if (input.couponCode) {
        const { coupon, calc } = await this.evaluateAndCalculateCoupon(client, {
          couponCode: input.couponCode,
          channel: input.channel || 'WEB',
          fulfillmentKind: input.fulfillment.kind,
          subtotal,
          totalQuantity,
          baseDeliveryFee,
          cartLinesContext,
          customerContext,
        });
        discount = calc.discount;
        deliveryDiscount = calc.deliveryDiscount;
        couponSummary = {
          id: coupon.id,
          code: coupon.code,
          title: coupon.title || coupon.code,
          rewardType: coupon.reward_rules?.rewardType,
          discount,
          deliveryDiscount,
        };
      }

      const effectiveDeliveryFee = Math.max(0, baseDeliveryFee - deliveryDiscount);
      const total = Math.max(0, subtotal - discount + effectiveDeliveryFee);

      return {
        currency: 'VND',
        totals: {
          subtotal,
          discount,
          baseDeliveryFee,
          deliveryDiscount,
          deliveryFee: effectiveDeliveryFee,
          otherFee: 0,
          tax: 0,
          total,
        },
        coupon: couponSummary,
      };
    });
  }

  /** Q01: Calculates price breakdown and creates an immutable quote with Rule Engine. */
  async calculateQuote(input: QuoteInput): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);

    return this.repository.transaction(async client => {
      const cartRes = await client.query<{ id: string; version: number; customer_id: string | null }>(
        'SELECT id, version, customer_id FROM carts WHERE id = $1',
        [input.cartId]
      );
      if (!cartRes.rows[0] || cartRes.rows[0].version !== input.cartVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản giỏ hàng đã thay đổi.' } }, 409);
      }

      const settings = await this.access.readSalesSettings(client);
      if ((input.fulfillment.kind === 'DELIVERY' && !settings.deliveryEnabled) || (input.fulfillment.kind === 'PICKUP' && !settings.pickupEnabled)) {
        throw new HttpException({ error: { code: 'FULFILLMENT_DISABLED', message: 'Phương thức nhận hàng hiện không khả dụng.' } }, 409);
      }

      if (input.couponCode) {
        const customerId = cartRes.rows[0].customer_id;
        if (!customerId) throw new HttpException({ error: { code: 'COUPON_MEMBER_REQUIRED', message: 'Chỉ hội viên được sử dụng mã ưu đãi.' } }, 403);
        const member = await client.query<{ status: string; merged_into_id: string | null }>(`SELECT c.status,c.merged_into_id FROM customers c JOIN "Account" a ON a.id=c.account_id AND a.active WHERE c.id=$1`, [customerId]);
        if (!member.rows[0] || member.rows[0].status !== 'ACTIVE' || member.rows[0].merged_into_id) throw new HttpException({ error: { code: 'COUPON_MEMBER_REQUIRED', message: 'Hội viên không còn hoạt động.' } }, 403);
      }

      const linesRes = await client.query<{
        line_id: string;
        product_id: string;
        variant_id: string;
        quantity: number;
        category_id: string | null;
        product_active?: boolean;
        product_suspended?: boolean;
        variant_active?: boolean;
        variant_suspended?: boolean;
        variant_price: string;
      }>(
        `SELECT l.id AS line_id, l.product_id, l.variant_id, l.quantity,
                p.category_id,
                p.active AS product_active, p.suspended AS product_suspended,
                v.active AS variant_active, v.suspended AS variant_suspended,
                COALESCE(vp.amount_vnd, 0)::text AS variant_price
         FROM cart_lines l
         JOIN catalog_products p ON p.id = l.product_id
         JOIN catalog_variants v ON v.id = l.variant_id
         JOIN variant_prices vp ON vp.variant_id = l.variant_id
         WHERE l.cart_id = $1`,
        [input.cartId]
      );

      if (linesRes.rows.length === 0) {
        throw invalid('Giỏ hàng trống.');
      }

      for (const line of linesRes.rows) {
        if (line.product_active === false || line.product_suspended === true || line.variant_active === false || line.variant_suspended === true) {
          throw new HttpException({ error: { code: 'ITEM_UNAVAILABLE', message: 'Sản phẩm hoặc biến thể hiện đang tạm ngưng bán.' } }, 409);
        }
      }

      const lineIds = linesRes.rows.map(l => l.line_id);
      const optRes = await client.query<{
        line_id: string;
        option_id: string;
        surcharge: string;
        group_id?: string | null;
        option_active?: boolean | null;
        option_suspended?: boolean | null;
      }>(
        `SELECT o.line_id, o.option_id, COALESCE(mp.amount_vnd, 0)::text AS surcharge,
                mo.group_id, mo.active AS option_active, mo.suspended AS option_suspended
         FROM cart_line_options o
         LEFT JOIN catalog_modifier_options mo ON mo.id = o.option_id
         LEFT JOIN modifier_prices mp ON mp.option_id = o.option_id
         WHERE o.line_id = ANY($1::text[])`,
        [lineIds]
      );

      for (const opt of optRes.rows) {
        if (opt.option_active === false || opt.option_suspended === true) {
          throw new HttpException({ error: { code: 'ITEM_UNAVAILABLE', message: 'Tùy chọn món hiện đang tạm ngưng bán.' } }, 409);
        }
      }

      const productIds = Array.from(new Set(linesRes.rows.map(l => l.product_id)));
      const modGroupRes = await client.query<{
        id: string;
        product_id: string;
        name: string;
        min_selections: number;
        max_selections: number;
      }>(
        `SELECT id, product_id, name, min_selections, max_selections
         FROM catalog_modifier_groups
         WHERE product_id = ANY($1::text[]) AND active = true`,
        [productIds]
      );
      for (const line of linesRes.rows) {
        const lineOpts = optRes.rows.filter(o => o.line_id === line.line_id);
        const groups = modGroupRes.rows.filter(g => g.product_id === line.product_id);
        for (const g of groups) {
          const count = lineOpts.filter(o => o.group_id === g.id).length;
          if (count < g.min_selections || count > g.max_selections) {
            throw invalid(`Nhóm tùy chọn "${g.name}" yêu cầu chọn từ ${g.min_selections} đến ${g.max_selections} mục.`);
          }
        }
      }

      let subtotal = 0;
      let totalQuantity = 0;
      const cartLinesContext: CartLineContext[] = [];

      const quoteLines = linesRes.rows.map(line => {
        const basePrice = parseInt(line.variant_price, 10);
        const lineOpts = optRes.rows.filter(o => o.line_id === line.line_id);
        const optionsSurcharge = lineOpts.reduce((sum, o) => sum + parseInt(o.surcharge, 10), 0);
        const unitPrice = basePrice + optionsSurcharge;
        const lineTotal = unitPrice * line.quantity;
        subtotal += lineTotal;
        totalQuantity += line.quantity;

        cartLinesContext.push({
          lineId: line.line_id,
          productId: line.product_id,
          categoryId: line.category_id || undefined,
          unitPrice,
          quantity: line.quantity,
        });

        return {
          lineId: line.line_id,
          productId: line.product_id,
          unitPrice,
          quantity: line.quantity,
          unitDiscounts: new Array(line.quantity).fill(0),
        };
      });

      // Context evaluation for customer
      let customerContext: CustomerEvaluationContext = {};
      if (cartRes.rows[0].customer_id) {
        customerContext = await this.resolveMemberEvaluationContext(client, cartRes.rows[0].customer_id);
      }

      let discount = 0;
      let deliveryDiscount = 0;
      let couponId: string | null = null;
      let couponSnapshot: object | null = null;

      const baseDeliveryFee = input.fulfillment.kind === 'DELIVERY'
        ? deliveryFeeFor(subtotal, settings.deliveryFeeVnd, settings.freeDeliveryThreshold) : 0;

      if (input.couponCode) {
        const { coupon, calc } = await this.evaluateAndCalculateCoupon(client, {
          couponCode: input.couponCode,
          channel: input.channel || 'WEB',
          fulfillmentKind: input.fulfillment.kind,
          subtotal,
          totalQuantity,
          baseDeliveryFee,
          cartLinesContext,
          customerContext,
        });

        couponId = coupon.id;
        discount = calc.discount;
        deliveryDiscount = calc.deliveryDiscount;
        couponSnapshot = {
          id: coupon.id,
          version: coupon.version,
          customerId: cartRes.rows[0].customer_id,
          code: coupon.code,
          title: coupon.title,
          rewardType: coupon.reward_rules?.rewardType,
          qualifiedSubtotal: calc.qualifiedSubtotal,
          discount,
          deliveryDiscount,
          giftVariantId: calc.giftVariantId,
          giftQuantity: calc.giftQuantity,
        };

        // Distribute discount down to each line & unit safely without exceeding unitPrice
        const eligibleQuoteLines = calc.qualifiedSubtotal > 0
          ? quoteLines.filter(ql => calc.lineEligibility[ql.lineId])
          : quoteLines;
        const allocBasis = calc.qualifiedSubtotal > 0 ? calc.qualifiedSubtotal : subtotal;

        if (discount > 0 && allocBasis > 0 && eligibleQuoteLines.length > 0) {
          const shares = eligibleQuoteLines.map((line, index) => {
            const maxLineTotal = line.unitPrice * line.quantity;
            const exact = (maxLineTotal * discount) / allocBasis;
            const alloc = Math.min(maxLineTotal, Math.max(0, Math.floor(exact)));
            return { index, line, maxLineTotal, alloc, rem: exact - Math.floor(exact) };
          });

          const totalCapacity = shares.reduce((sum, s) => sum + s.maxLineTotal, 0);
          let remainingDiscount = Math.min(discount, totalCapacity) - shares.reduce((sum, s) => sum + s.alloc, 0);

          const ranked = [...shares].sort((a, b) => (b.rem - a.rem) || (a.index - b.index));
          while (remainingDiscount > 0) {
            let progressed = false;
            for (const item of ranked) {
              if (remainingDiscount <= 0) break;
              if (item.alloc < item.maxLineTotal) {
                item.alloc += 1;
                remainingDiscount -= 1;
                progressed = true;
              }
            }
            if (!progressed) break;
          }

          for (const item of shares) {
            const line = item.line;
            const unitShare = Math.floor(item.alloc / line.quantity);
            let unitRemainder = item.alloc - unitShare * line.quantity;
            line.unitDiscounts = line.unitDiscounts.map(() => {
              const extra = unitRemainder > 0 ? 1 : 0;
              if (unitRemainder > 0) unitRemainder -= 1;
              return unitShare + extra;
            });
          }
        }
      }

      const effectiveDeliveryFee = Math.max(0, baseDeliveryFee - deliveryDiscount);
      const otherFee = 0;
      const tax = 0;
      const total = Math.max(0, subtotal - discount + effectiveDeliveryFee + otherFee + tax);

      const quoteId = 'quote_' + randomBytes(8).toString('hex');
      const expiresAt = new Date(Date.now() + 300000).toISOString();
      const snapshot = {
        settingsVersion: settings.version,
        channel: input.channel || 'WEB',
        subtotal,
        discount,
        baseDeliveryFee,
        deliveryDiscount,
        deliveryFee: effectiveDeliveryFee,
        otherFee,
        tax,
        total,
        coupon: couponSnapshot,
        lines: quoteLines,
      };

      await client.query(
        `INSERT INTO quotes(id, cart_id, cart_version, coupon_id, version, fulfillment, subtotal_vnd, discount_vnd, fee_vnd, tax_vnd, total_vnd, snapshot, expires_at)
         VALUES($1, $2, $3, $4, 1, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [quoteId, input.cartId, input.cartVersion, couponId, JSON.stringify(input.fulfillment), subtotal, discount, effectiveDeliveryFee, tax, total, JSON.stringify(snapshot), expiresAt]
      );

      return {
        id: quoteId,
        version: 1,
        cartVersion: input.cartVersion,
        expiresAt,
        currency: 'VND',
        totals: {
          subtotal,
          discount,
          baseDeliveryFee,
          deliveryDiscount,
          deliveryFee: effectiveDeliveryFee,
          otherFee,
          tax,
          total,
        },
        lines: quoteLines,
        coupon: couponSnapshot,
      };
    });
  }

  /** Q04: Returns store checkout fulfillment options. */
  async listCheckoutFulfillmentOptions(): Promise<object> {
    return {
      timeZone: 'Asia/Ho_Chi_Minh',
      options: [
        {
          kind: 'PICKUP',
          available: true,
          reasonCode: null,
          etaMinutes: 15,
          zones: [],
        },
        {
          kind: 'DELIVERY',
          available: true,
          reasonCode: null,
          etaMinutes: 30,
          zones: [
            {
              zoneId: 'zone_1',
              name: 'Khu vực Trung tâm',
              estimatedDeliveryFee: 15000,
            },
          ],
        },
      ],
    };
  }
}
