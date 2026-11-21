export type CouponAudience = 'ALL' | 'NEW_CUSTOMER' | 'MEMBERSHIP_TIER' | 'SPECIFIC_CUSTOMERS';
export type MembershipTier = 'MEMBER' | 'SILVER' | 'GOLD' | 'DIAMOND';
export type OrderChannel = 'WEB' | 'POS';
export type FulfillmentKind = 'PICKUP' | 'DELIVERY';
export type PromotionRewardType = 'PERCENT' | 'FIXED_AMOUNT' | 'FREE_SHIPPING' | 'BUY_X_GET_Y';

export interface CouponTargetConfig {
  audience: CouponAudience;
  tiers?: MembershipTier[];
  customerIds?: string[];
  customerPhones?: string[];
}

export interface CouponConditionRules {
  minSubtotalVnd?: number;
  minQuantity?: number;
  channels?: OrderChannel[];
  fulfillmentKinds?: FulfillmentKind[];
  applicableCategories?: string[];
  excludedCategories?: string[];
  applicableProducts?: string[];
  excludedProducts?: string[];
  timeSchedule?: {
    daysOfWeek?: number[]; // 0 = Sunday, 1 = Monday ... 6 = Saturday
    startTime?: string;    // "HH:mm" (24h)
    endTime?: string;      // "HH:mm" (24h)
  };
}

export interface CouponRewardRules {
  rewardType: PromotionRewardType;
  percentBasisPoints?: number;          // 0 to 10000 (100% = 10000)
  amountVnd?: number;                   // Fixed discount VND
  maxDiscountVnd?: number;              // Max discount cap for percent reward
  shippingDiscountMaxVnd?: number;      // Max delivery fee reduction for FREE_SHIPPING
  applyScope?: 'ORDER_SUBTOTAL' | 'APPLICABLE_ITEMS_ONLY';
  giftVariantId?: string;
  giftQuantity?: number;
}

export interface CouponRuleInput {
  couponId?: string | null;
  expectedVersion?: number | null;
  code: string;
  title?: string;
  description?: string | null;
  targetConfig?: CouponTargetConfig;
  conditionRules?: CouponConditionRules;
  rewardRules: CouponRewardRules;
  startsAt?: string | null;
  endsAt?: string | null;
  usageLimit?: number | null;
  maxUsagePerCustomer?: number | null;
  active: boolean;
}

export interface EnhancedCouponRow {
  id: string;
  code: string;
  title: string;
  description: string | null;
  target_config: CouponTargetConfig;
  condition_rules: CouponConditionRules;
  reward_rules: CouponRewardRules;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit: number | null;
  max_usage_per_customer: number | null;
  times_used: number;
  active: boolean;
  version: number;
  // Legacy backward-compatibility columns
  rule_type?: string;
  percent_basis_points?: number | null;
  amount_vnd?: string | null;
}

export function validatePromotionRuleInput(input: CouponRuleInput): CouponRuleInput {
  if (!input.code || typeof input.code !== 'string' || !input.code.trim()) {
    throw new Error('Mã code không được để trống.');
  }

  if (!input.rewardRules || !input.rewardRules.rewardType) {
    throw new Error('Hình thức ưu đãi (rewardType) không hợp lệ.');
  }

  const { rewardType, percentBasisPoints, amountVnd, maxDiscountVnd } = input.rewardRules;

  if (rewardType === 'PERCENT') {
    if (percentBasisPoints === undefined || percentBasisPoints === null || percentBasisPoints <= 0 || percentBasisPoints > 10000) {
      throw new Error('Tỷ lệ phần trăm giảm giá không hợp lệ (phải từ 1 đến 10000 basis points).');
    }
    if (maxDiscountVnd !== undefined && maxDiscountVnd !== null && maxDiscountVnd < 0) {
      throw new Error('Mức giảm tối đa không được âm.');
    }
  } else if (rewardType === 'FIXED_AMOUNT') {
    if (amountVnd === undefined || amountVnd === null || amountVnd <= 0) {
      throw new Error('Số tiền giảm không hợp lệ (phải lớn hơn 0).');
    }
  } else if (rewardType === 'FREE_SHIPPING') {
    if (input.rewardRules.shippingDiscountMaxVnd !== undefined && input.rewardRules.shippingDiscountMaxVnd !== null && input.rewardRules.shippingDiscountMaxVnd < 0) {
      throw new Error('Mức giảm phí giao hàng không được âm.');
    }
  }

  if (input.conditionRules) {
    if (input.conditionRules.minSubtotalVnd !== undefined && input.conditionRules.minSubtotalVnd !== null && input.conditionRules.minSubtotalVnd < 0) {
      throw new Error('Giá trị đơn tối thiểu không được âm.');
    }
    if (input.conditionRules.minQuantity !== undefined && input.conditionRules.minQuantity !== null && input.conditionRules.minQuantity < 0) {
      throw new Error('Số lượng ly tối thiểu không được âm.');
    }
  }

  if (input.maxUsagePerCustomer !== undefined && input.maxUsagePerCustomer !== null && input.maxUsagePerCustomer <= 0) {
    throw new Error('Giới hạn lượt dùng trên mỗi khách hàng phải lớn hơn 0.');
  }

  if (input.usageLimit !== undefined && input.usageLimit !== null && input.usageLimit < 0) {
    throw new Error('Tổng lượt dùng toàn hệ thống không được âm.');
  }

  return {
    ...input,
    title: input.title?.trim() || input.code.trim().toUpperCase(),
    code: input.code.trim().toUpperCase(),
    targetConfig: input.targetConfig || { audience: 'ALL' },
    conditionRules: input.conditionRules || {},
    maxUsagePerCustomer: input.maxUsagePerCustomer ?? 1,
  };
}
