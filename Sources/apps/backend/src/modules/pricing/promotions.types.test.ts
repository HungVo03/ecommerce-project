import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { validatePromotionRuleInput, CouponRuleInput } from './promotions.types';

test('validatePromotionRuleInput accepts valid target, conditions and reward', () => {
  const input: CouponRuleInput = {
    couponId: null,
    expectedVersion: null,
    code: 'PROMO10',
    title: 'Giảm 10% Trà Sen',
    description: 'Ưu đãi trà sen',
    active: true,
    targetConfig: { audience: 'ALL' },
    conditionRules: { minSubtotalVnd: 50000, channels: ['WEB', 'POS'] },
    rewardRules: { rewardType: 'PERCENT', percentBasisPoints: 1000, maxDiscountVnd: 30000 },
    maxUsagePerCustomer: 1,
    usageLimit: 100,
  };
  const validated = validatePromotionRuleInput(input);
  assert.equal(validated.code, 'PROMO10');
  assert.equal(validated.title, 'Giảm 10% Trà Sen');
  assert.equal(validated.rewardRules.rewardType, 'PERCENT');
  assert.equal(validated.rewardRules.percentBasisPoints, 1000);
});

test('validatePromotionRuleInput throws when PERCENT has invalid percentBasisPoints', () => {
  const input = {
    code: 'BAD_PERCENT',
    active: true,
    targetConfig: { audience: 'ALL' },
    rewardRules: { rewardType: 'PERCENT', percentBasisPoints: 15000 },
  } as unknown as CouponRuleInput;
  assert.throws(() => validatePromotionRuleInput(input), /Tỷ lệ phần trăm/);
});

test('validatePromotionRuleInput throws when FIXED_AMOUNT has negative amount', () => {
  const input = {
    code: 'BAD_FIXED',
    active: true,
    targetConfig: { audience: 'ALL' },
    rewardRules: { rewardType: 'FIXED_AMOUNT', amountVnd: -5000 },
  } as unknown as CouponRuleInput;
  assert.throws(() => validatePromotionRuleInput(input), /Số tiền giảm/);
});

test('validatePromotionRuleInput throws when code is missing or empty', () => {
  const input = {
    code: '',
    active: true,
    targetConfig: { audience: 'ALL' },
    rewardRules: { rewardType: 'FIXED_AMOUNT', amountVnd: 10000 },
  } as unknown as CouponRuleInput;
  assert.throws(() => validatePromotionRuleInput(input), /Mã code/);
});
