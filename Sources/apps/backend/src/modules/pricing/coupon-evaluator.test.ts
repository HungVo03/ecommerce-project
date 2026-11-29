import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { evaluateCouponEligibility, calculateCouponDiscount, CartLineContext, CustomerEvaluationContext } from './coupon-evaluator';
import { EnhancedCouponRow } from './promotions.types';

const baseCoupon: EnhancedCouponRow = {
  id: 'cpn_1',
  code: 'DISCOUNT10',
  title: 'Giảm 10%',
  description: 'Mô tả',
  active: true,
  starts_at: null,
  ends_at: null,
  usage_limit: 100,
  max_usage_per_customer: 1,
  times_used: 10,
  version: 1,
  target_config: { audience: 'ALL' },
  condition_rules: {},
  reward_rules: {
    rewardType: 'PERCENT',
    percentBasisPoints: 1000, // 10%
    maxDiscountVnd: 50000,
  },
};

test('evaluateCouponEligibility returns valid for standard ALL coupon', () => {
  const result = evaluateCouponEligibility(baseCoupon, { channel: 'WEB', fulfillmentKind: 'PICKUP', subtotal: 100000, totalQuantity: 2 }, {});
  assert.equal(result.eligible, true);
});

test('evaluateCouponEligibility rejects NEW_CUSTOMER when customer has previous orders', () => {
  const newCustomerCoupon: EnhancedCouponRow = {
    ...baseCoupon,
    target_config: { audience: 'NEW_CUSTOMER' },
  };
  const eligible = evaluateCouponEligibility(newCustomerCoupon, { channel: 'WEB', fulfillmentKind: 'PICKUP', subtotal: 100000, totalQuantity: 2 }, { ordersCount: 0 });
  assert.equal(eligible.eligible, true);

  const rejected = evaluateCouponEligibility(newCustomerCoupon, { channel: 'WEB', fulfillmentKind: 'PICKUP', subtotal: 100000, totalQuantity: 2 }, { ordersCount: 2 });
  assert.equal(rejected.eligible, false);
  assert.match(rejected.reason || '', /đơn hàng đầu tiên/);
});

test('evaluateCouponEligibility checks MEMBERSHIP_TIER', () => {
  const tierCoupon: EnhancedCouponRow = {
    ...baseCoupon,
    target_config: { audience: 'MEMBERSHIP_TIER', tiers: ['GOLD', 'DIAMOND'] },
  };
  const match = evaluateCouponEligibility(tierCoupon, { channel: 'WEB', fulfillmentKind: 'PICKUP', subtotal: 100000, totalQuantity: 2 }, { tier: 'GOLD' });
  assert.equal(match.eligible, true);

  const mismatch = evaluateCouponEligibility(tierCoupon, { channel: 'WEB', fulfillmentKind: 'PICKUP', subtotal: 100000, totalQuantity: 2 }, { tier: 'MEMBER' });
  assert.equal(mismatch.eligible, false);
});

test('evaluateCouponEligibility checks minSubtotal and channels', () => {
  const condCoupon: EnhancedCouponRow = {
    ...baseCoupon,
    condition_rules: { minSubtotalVnd: 120000, channels: ['POS'] },
  };
  const webReject = evaluateCouponEligibility(condCoupon, { channel: 'WEB', fulfillmentKind: 'PICKUP', subtotal: 150000, totalQuantity: 2 }, {});
  assert.equal(webReject.eligible, false);
  assert.match(webReject.reason || '', /kênh bán/);

  const subtotalReject = evaluateCouponEligibility(condCoupon, { channel: 'POS', fulfillmentKind: 'PICKUP', subtotal: 90000, totalQuantity: 1 }, {});
  assert.equal(subtotalReject.eligible, false);
  assert.match(subtotalReject.reason || '', /giá trị tối thiểu/);
});

test('calculateCouponDiscount calculates percent with max cap and item-level category filtering', () => {
  const couponWithCategories: EnhancedCouponRow = {
    ...baseCoupon,
    condition_rules: {
      applicableCategories: ['cat_tea'],
    },
    reward_rules: {
      rewardType: 'PERCENT',
      percentBasisPoints: 2000, // 20%
      maxDiscountVnd: 30000,
    },
  };

  const lines: CartLineContext[] = [
    { lineId: 'l1', productId: 'p1', categoryId: 'cat_tea', unitPrice: 50000, quantity: 2 }, // 100k
    { lineId: 'l2', productId: 'p2', categoryId: 'cat_cake', unitPrice: 80000, quantity: 1 }, // 80k (excluded)
  ];

  const calc = calculateCouponDiscount(couponWithCategories, lines, 180000, 15000);
  // Qualified subtotal = 100,000đ. 20% = 20,000đ (< max cap 30,000đ)
  assert.equal(calc.qualifiedSubtotal, 100000);
  assert.equal(calc.discount, 20000);
  assert.equal(calc.lineEligibility['l1'], true);
  assert.equal(calc.lineEligibility['l2'], false);
});

test('calculateCouponDiscount bounds percent discount by maxDiscountVnd', () => {
  const cappedCoupon: EnhancedCouponRow = {
    ...baseCoupon,
    reward_rules: {
      rewardType: 'PERCENT',
      percentBasisPoints: 5000, // 50%
      maxDiscountVnd: 25000,
    },
  };
  const lines: CartLineContext[] = [
    { lineId: 'l1', productId: 'p1', categoryId: 'cat_tea', unitPrice: 100000, quantity: 1 },
  ];
  const calc = calculateCouponDiscount(cappedCoupon, lines, 100000, 15000);
  assert.equal(calc.discount, 25000); // capped at 25,000 instead of 50,000
});

test('calculateCouponDiscount handles FREE_SHIPPING', () => {
  const shipCoupon: EnhancedCouponRow = {
    ...baseCoupon,
    reward_rules: {
      rewardType: 'FREE_SHIPPING',
      shippingDiscountMaxVnd: 15000,
    },
  };
  const lines: CartLineContext[] = [
    { lineId: 'l1', productId: 'p1', categoryId: 'cat_tea', unitPrice: 100000, quantity: 1 },
  ];
  const calc = calculateCouponDiscount(shipCoupon, lines, 100000, 20000);
  assert.equal(calc.deliveryDiscount, 15000);
  assert.equal(calc.discount, 0);
});

test('new customer coupon requires a verified customer history', () => {
  const coupon: EnhancedCouponRow = { ...baseCoupon, target_config: { audience: 'NEW_CUSTOMER' } };
  assert.equal(evaluateCouponEligibility(coupon, { channel: 'WEB', fulfillmentKind: 'PICKUP', subtotal: 100000, totalQuantity: 1 }, {}).eligible, false);
});
