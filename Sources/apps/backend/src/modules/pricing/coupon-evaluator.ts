import { EnhancedCouponRow, OrderChannel, FulfillmentKind, MembershipTier } from './promotions.types';

export interface CartLineContext {
  lineId: string;
  productId: string;
  categoryId?: string;
  unitPrice: number;
  quantity: number;
}

export interface QuoteEvaluationContext {
  channel: OrderChannel;
  fulfillmentKind: FulfillmentKind;
  subtotal: number;
  totalQuantity: number;
  now?: Date;
}

export interface CustomerEvaluationContext {
  customerId?: string;
  phone?: string;
  tier?: MembershipTier;
  ordersCount?: number;
}

export interface CouponEligibilityResult {
  eligible: boolean;
  reason?: string;
}

export interface CouponDiscountCalculationResult {
  discount: number;
  deliveryDiscount: number;
  qualifiedSubtotal: number;
  lineEligibility: Record<string, boolean>;
  giftVariantId?: string;
  giftQuantity?: number;
}

/**
 * Pure evaluation function for coupon eligibility against order and customer context.
 */
export function evaluateCouponEligibility(
  coupon: EnhancedCouponRow,
  cartContext: QuoteEvaluationContext,
  customerContext: CustomerEvaluationContext
): CouponEligibilityResult {
  if (!coupon.active) {
    return { eligible: false, reason: 'Mã giảm giá đang tạm ngưng áp dụng.' };
  }

  const now = cartContext.now || new Date();

  if (coupon.starts_at && new Date(coupon.starts_at) > now) {
    return { eligible: false, reason: 'Chương trình ưu đãi chưa bắt đầu.' };
  }

  if (coupon.ends_at && new Date(coupon.ends_at) < now) {
    return { eligible: false, reason: 'Chương trình ưu đãi đã kết thúc.' };
  }

  if (coupon.usage_limit !== null && coupon.times_used >= coupon.usage_limit) {
    return { eligible: false, reason: 'Mã giảm giá đã hết lượt sử dụng.' };
  }

  // 1. Evaluate Target Audience
  const target = coupon.target_config || { audience: 'ALL' };
  if (target.audience === 'NEW_CUSTOMER') {
    if (customerContext.ordersCount === undefined || customerContext.ordersCount > 0) {
      return { eligible: false, reason: 'Mã ưu đãi chỉ áp dụng cho đơn hàng đầu tiên.' };
    }
  } else if (target.audience === 'MEMBERSHIP_TIER') {
    if (target.tiers && target.tiers.length > 0) {
      if (!customerContext.tier || !target.tiers.includes(customerContext.tier)) {
        return { eligible: false, reason: `Mã ưu đãi chỉ dành riêng cho hạng thành viên ${target.tiers.join(', ')}.` };
      }
    }
  } else if (target.audience === 'SPECIFIC_CUSTOMERS') {
    const idMatched = customerContext.customerId && target.customerIds?.includes(customerContext.customerId);
    const phoneMatched = customerContext.phone && target.customerPhones?.includes(customerContext.phone);
    if (!idMatched && !phoneMatched) {
      return { eligible: false, reason: 'Mã ưu đãi được tặng riêng và không áp dụng cho tài khoản này.' };
    }
  }

  // 2. Evaluate Condition Rules
  const conditions = coupon.condition_rules || {};

  if (conditions.channels && conditions.channels.length > 0) {
    if (!conditions.channels.includes(cartContext.channel)) {
      return { eligible: false, reason: `Mã ưu đãi không áp dụng cho kênh bán ${cartContext.channel}.` };
    }
  }

  if (conditions.fulfillmentKinds && conditions.fulfillmentKinds.length > 0) {
    if (!conditions.fulfillmentKinds.includes(cartContext.fulfillmentKind)) {
      return { eligible: false, reason: `Mã ưu đãi không áp dụng cho hình thức nhận hàng ${cartContext.fulfillmentKind}.` };
    }
  }

  if (conditions.minSubtotalVnd && cartContext.subtotal < conditions.minSubtotalVnd) {
    return {
      eligible: false,
      reason: `Giá trị đơn hàng chưa đạt giá trị tối thiểu ${conditions.minSubtotalVnd.toLocaleString('vi-VN')} ₫ để áp dụng mã.`,
    };
  }

  if (conditions.minQuantity && cartContext.totalQuantity < conditions.minQuantity) {
    return {
      eligible: false,
      reason: `Số lượng món trong đơn phải đạt tối thiểu ${conditions.minQuantity} ly để áp dụng mã.`,
    };
  }

  // Evaluate Schedule / Happy Hours (Vietnam Timezone UTC+7)
  if (conditions.timeSchedule) {
    const vnTime = new Date(now.getTime() + 7 * 3600 * 1000);
    const dayOfWeek = vnTime.getUTCDay(); // 0 = Sunday, 1 = Monday ... 6 = Saturday
    if (conditions.timeSchedule.daysOfWeek && conditions.timeSchedule.daysOfWeek.length > 0) {
      if (!conditions.timeSchedule.daysOfWeek.includes(dayOfWeek)) {
        return { eligible: false, reason: 'Mã ưu đãi không áp dụng vào ngày hôm nay.' };
      }
    }

    if (conditions.timeSchedule.startTime && conditions.timeSchedule.endTime) {
      const currentHour = vnTime.getUTCHours();
      const currentMinute = vnTime.getUTCMinutes();
      const currentMinutesOfDay = currentHour * 60 + currentMinute;

      const [startH, startM] = conditions.timeSchedule.startTime.split(':').map(Number);
      const [endH, endM] = conditions.timeSchedule.endTime.split(':').map(Number);
      const startMinutesOfDay = startH * 60 + (startM || 0);
      const endMinutesOfDay = endH * 60 + (endM || 0);

      if (currentMinutesOfDay < startMinutesOfDay || currentMinutesOfDay > endMinutesOfDay) {
        return {
          eligible: false,
          reason: `Mã ưu đãi chỉ áp dụng trong khung giờ vàng từ ${conditions.timeSchedule.startTime} đến ${conditions.timeSchedule.endTime}.`,
        };
      }
    }
  }

  return { eligible: true };
}

/**
 * Pure calculation function for item eligibility and discount allocation.
 */
export function calculateCouponDiscount(
  coupon: EnhancedCouponRow,
  lines: CartLineContext[],
  totalSubtotal: number,
  deliveryFee: number
): CouponDiscountCalculationResult {
  const conditions = coupon.condition_rules || {};
  const rewards = coupon.reward_rules;
  const lineEligibility: Record<string, boolean> = {};

  let qualifiedSubtotal = 0;

  for (const line of lines) {
    let eligible = true;
    if (conditions.applicableCategories && conditions.applicableCategories.length > 0) {
      if (!line.categoryId || !conditions.applicableCategories.includes(line.categoryId)) {
        eligible = false;
      }
    }
    if (conditions.excludedCategories && conditions.excludedCategories.length > 0) {
      if (line.categoryId && conditions.excludedCategories.includes(line.categoryId)) {
        eligible = false;
      }
    }
    if (conditions.applicableProducts && conditions.applicableProducts.length > 0) {
      if (!conditions.applicableProducts.includes(line.productId)) {
        eligible = false;
      }
    }
    if (conditions.excludedProducts && conditions.excludedProducts.length > 0) {
      if (conditions.excludedProducts.includes(line.productId)) {
        eligible = false;
      }
    }

    lineEligibility[line.lineId] = eligible;
    if (eligible) {
      qualifiedSubtotal += line.unitPrice * line.quantity;
    }
  }

  let discount = 0;
  let deliveryDiscount = 0;

  // Support legacy format fallback if reward_rules is empty or missing
  const rewardType = rewards?.rewardType || (coupon.rule_type === 'FIXED' ? 'FIXED_AMOUNT' : 'PERCENT');
  const percentBps = rewards?.percentBasisPoints ?? coupon.percent_basis_points ?? 0;
  const fixedAmount = rewards?.amountVnd ?? (coupon.amount_vnd ? parseInt(coupon.amount_vnd, 10) : 0);

  if (rewardType === 'PERCENT') {
    const basisSubtotal = rewards?.applyScope === 'ORDER_SUBTOTAL' ? totalSubtotal : qualifiedSubtotal;
    let calculated = Math.round((basisSubtotal * percentBps) / 10000);
    if (rewards?.maxDiscountVnd && rewards.maxDiscountVnd > 0) {
      calculated = Math.min(calculated, rewards.maxDiscountVnd);
    }
    discount = Math.min(basisSubtotal, calculated);
  } else if (rewardType === 'FIXED_AMOUNT') {
    const hasItemFilters = Boolean(
      (conditions.applicableCategories && conditions.applicableCategories.length > 0) ||
      (conditions.excludedCategories && conditions.excludedCategories.length > 0) ||
      (conditions.applicableProducts && conditions.applicableProducts.length > 0) ||
      (conditions.excludedProducts && conditions.excludedProducts.length > 0)
    );
    const maxApplicable = rewards?.applyScope === 'ORDER_SUBTOTAL'
      ? totalSubtotal
      : (hasItemFilters ? qualifiedSubtotal : (qualifiedSubtotal > 0 ? qualifiedSubtotal : totalSubtotal));
    discount = Math.min(maxApplicable, fixedAmount);
  } else if (rewardType === 'FREE_SHIPPING') {
    const maxShippingDiscount = rewards?.shippingDiscountMaxVnd ?? deliveryFee;
    deliveryDiscount = Math.min(deliveryFee, maxShippingDiscount);
    discount = 0;
  }

  return {
    discount,
    deliveryDiscount,
    qualifiedSubtotal,
    lineEligibility,
    giftVariantId: rewards?.giftVariantId,
    giftQuantity: rewards?.giftQuantity,
  };
}
