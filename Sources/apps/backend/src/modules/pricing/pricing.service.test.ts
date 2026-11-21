import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { PricingService } from './pricing.service';
import { PricingRepository } from './pricing.repository';
import { AccessService } from '../access/access.service';

test('PricingService.calculateQuote calculates coupon discount with category filtering and distributes to units', async () => {
  const mockRepo = {
    transaction: async (fn: any) => {
      const mockClient = {
        query: async (sql: string, params: any[]) => {
          if (sql.includes('FROM carts')) {
            return { rows: [{ id: 'cart_1', version: 1, customer_id: 'cust_1' }] };
          }
          if (sql.includes('FROM cart_lines')) {
            return {
              rows: [
                { line_id: 'line_tea', product_id: 'prod_tea', variant_id: 'var_1', quantity: 2, category_id: 'cat_tea', variant_price: '50000' },
                { line_id: 'line_cake', product_id: 'prod_cake', variant_id: 'var_2', quantity: 1, category_id: 'cat_cake', variant_price: '40000' },
              ],
            };
          }
          if (sql.includes('FROM cart_line_options')) {
            return { rows: [] };
          }
          if (sql.includes('FROM orders WHERE customer_id')) {
            return { rows: [{ count: '5' }] }; // 5 orders -> SILVER tier
          }
          if (sql.includes('INSERT INTO quotes')) {
            return { rowCount: 1 };
          }
          return { rows: [] };
        },
      };
      return fn(mockClient);
    },
    findCouponByCode: async () => ({
      id: 'cpn_tea_only',
      code: 'TEA20',
      title: 'Giảm 20% Trà',
      description: null,
      active: true,
      starts_at: null,
      ends_at: null,
      usage_limit: 100,
      max_usage_per_customer: 1,
      times_used: 0,
      version: 1,
      target_config: { audience: 'ALL' },
      condition_rules: { applicableCategories: ['cat_tea'] },
      reward_rules: { rewardType: 'PERCENT', percentBasisPoints: 2000, maxDiscountVnd: 50000 },
    }),
  } as unknown as PricingRepository;

  const mockAccess = {} as unknown as AccessService;
  const service = new PricingService(mockAccess, mockRepo);

  const quote = await service.calculateQuote({
    cartId: 'cart_1',
    cartVersion: 1,
    couponCode: 'TEA20',
    fulfillment: { kind: 'PICKUP' },
  }) as any;

  // Subtotal = (50k * 2) + 40k = 140,000đ
  assert.equal(quote.totals.subtotal, 140000);
  // Qualified items: only line_tea (100,000đ). 20% of 100k = 20,000đ.
  assert.equal(quote.totals.discount, 20000);
  assert.equal(quote.totals.total, 120000);

  // Line distribution check:
  // line_tea has quantity 2 -> each unit gets 10,000đ discount
  const teaLine = quote.lines.find((l: any) => l.lineId === 'line_tea');
  assert.deepEqual(teaLine.unitDiscounts, [10000, 10000]);

  // line_cake excluded from coupon -> unit discount is 0
  const cakeLine = quote.lines.find((l: any) => l.lineId === 'line_cake');
  assert.deepEqual(cakeLine.unitDiscounts, [0]);
});

test('PricingService.calculateQuote throws COUPON_NOT_ELIGIBLE when audience condition fails', async () => {
  const mockRepo = {
    transaction: async (fn: any) => {
      const mockClient = {
        query: async (sql: string) => {
          if (sql.includes('FROM carts')) return { rows: [{ id: 'cart_1', version: 1, customer_id: 'cust_returning' }] };
          if (sql.includes('FROM cart_lines')) {
            return {
              rows: [{ line_id: 'line_1', product_id: 'p1', variant_id: 'v1', quantity: 1, category_id: 'cat_1', variant_price: '50000' }],
            };
          }
          if (sql.includes('FROM cart_line_options')) return { rows: [] };
          if (sql.includes('FROM orders WHERE customer_id')) return { rows: [{ count: '2' }] }; // Has 2 orders
          return { rows: [] };
        },
      };
      return fn(mockClient);
    },
    findCouponByCode: async () => ({
      id: 'cpn_first_only',
      code: 'FIRSTORDER',
      title: 'Đơn đầu',
      active: true,
      target_config: { audience: 'NEW_CUSTOMER' },
      condition_rules: {},
      reward_rules: { rewardType: 'FIXED_AMOUNT', amountVnd: 20000 },
    }),
  } as unknown as PricingRepository;

  const service = new PricingService({} as any, mockRepo);

  await assert.rejects(
    service.calculateQuote({
      cartId: 'cart_1',
      cartVersion: 1,
      couponCode: 'FIRSTORDER',
      fulfillment: { kind: 'PICKUP' },
    }),
    (err: any) => {
      assert.equal(err.response?.error?.code, 'COUPON_NOT_ELIGIBLE');
      assert.match(err.response?.error?.message, /đơn hàng đầu tiên/);
      return true;
    }
  );
});
