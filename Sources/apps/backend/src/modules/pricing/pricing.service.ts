import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import { AccessService } from '../access/access.service';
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
    } catch (err: any) {
      throw invalid(err.message || 'Dữ liệu khuyến mãi không hợp lệ.');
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

      const after = { id, version, code: validated.code, title: validated.title, active: validated.active };
      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'coupon.save', id, requestId, before, after, ip ?? null]
      );
      return { id, version };
    });
  }

  /** Q03: Lists coupon rules for staff. */
  async listCouponRules(token: string, filters: { q?: string; active?: boolean; cursor?: string; limit: number }): Promise<object> {
    await this.access.requirePermission(token, 'pricing.manage');
    return this.repository.listCoupons(filters);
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

      const linesRes = await client.query<{
        line_id: string;
        product_id: string;
        variant_id: string;
        quantity: number;
        category_id: string | null;
        variant_price: string;
      }>(
        `SELECT l.id AS line_id, l.product_id, l.variant_id, l.quantity,
                p.category_id,
                COALESCE(vp.amount_vnd, 0)::text AS variant_price
         FROM cart_lines l
         JOIN catalog_products p ON p.id = l.product_id
         JOIN variant_prices vp ON vp.variant_id = l.variant_id
         WHERE l.cart_id = $1`,
        [input.cartId]
      );

      if (linesRes.rows.length === 0) {
        throw invalid('Giỏ hàng trống.');
      }

      const lineIds = linesRes.rows.map(l => l.line_id);
      const optRes = await client.query<{
        line_id: string;
        option_id: string;
        surcharge: string;
      }>(
        `SELECT o.line_id, o.option_id, COALESCE(mp.amount_vnd, 0)::text AS surcharge
         FROM cart_line_options o
         LEFT JOIN modifier_prices mp ON mp.option_id = o.option_id
         WHERE o.line_id = ANY($1::text[])`,
        [lineIds]
      );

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
        const custId = cartRes.rows[0].customer_id;
        const ordCountRes = await client.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM orders WHERE customer_id = $1 AND status != 'CANCELLED'`,
          [custId]
        );
        const ordersCount = parseInt(ordCountRes.rows[0]?.count || '0', 10);
        let tier: MembershipTier = 'MEMBER';
        if (ordersCount >= 25) tier = 'DIAMOND';
        else if (ordersCount >= 10) tier = 'GOLD';
        else if (ordersCount >= 3) tier = 'SILVER';

        customerContext = {
          customerId: custId,
          ordersCount,
          tier,
        };
      }

      let discount = 0;
      let deliveryDiscount = 0;
      let couponId: string | null = null;
      let couponSnapshot: object | null = null;

      const baseDeliveryFee = input.fulfillment.kind === 'DELIVERY' ? 15000 : 0;

      if (input.couponCode) {
        const coupon = await this.repository.findCouponByCode(client, input.couponCode.trim());
        if (!coupon) {
          throw new HttpException({ error: { code: 'COUPON_NOT_FOUND', message: 'Mã giảm giá không tồn tại.' } }, 404);
        }

        const quoteEvalContext: QuoteEvaluationContext = {
          channel: input.channel || 'WEB',
          fulfillmentKind: input.fulfillment.kind,
          subtotal,
          totalQuantity,
        };

        const eligibility = evaluateCouponEligibility(coupon, quoteEvalContext, customerContext);
        if (!eligibility.eligible) {
          throw new HttpException(
            { error: { code: 'COUPON_NOT_ELIGIBLE', message: eligibility.reason || 'Mã giảm giá không đủ điều kiện.' } },
            400
          );
        }

        couponId = coupon.id;
        const calc = calculateCouponDiscount(coupon, cartLinesContext, subtotal, baseDeliveryFee);
        discount = calc.discount;
        deliveryDiscount = calc.deliveryDiscount;
        couponSnapshot = {
          id: coupon.id,
          code: coupon.code,
          title: coupon.title,
          rewardType: coupon.reward_rules?.rewardType,
          qualifiedSubtotal: calc.qualifiedSubtotal,
          discount,
          deliveryDiscount,
          giftVariantId: calc.giftVariantId,
          giftQuantity: calc.giftQuantity,
        };

        // Distribute discount down to each line & unit using Largest Remainder Method (AC-02)
        if (discount > 0 && calc.qualifiedSubtotal > 0) {
          let remainingDiscount = discount;
          const eligibleQuoteLines = quoteLines.filter(ql => calc.lineEligibility[ql.lineId]);

          for (let i = 0; i < eligibleQuoteLines.length; i++) {
            const line = eligibleQuoteLines[i];
            const isLast = i === eligibleQuoteLines.length - 1;
            const lineShare = isLast
              ? remainingDiscount
              : Math.round((line.unitPrice * line.quantity * discount) / calc.qualifiedSubtotal);

            const unitShare = Math.floor(lineShare / line.quantity);
            line.unitDiscounts = line.unitDiscounts.map(() => unitShare);

            const remainder = lineShare - unitShare * line.quantity;
            if (remainder > 0 && line.unitDiscounts.length > 0) {
              line.unitDiscounts[0] += remainder;
            }
            remainingDiscount -= lineShare;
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
