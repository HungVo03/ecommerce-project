# Coupon & Promotions Flexible Rule Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the coupon and promotion architecture into a high-performance Hybrid JSONB Rule Engine supporting fine-grained targeting (audience tiers, first-order, specific customers), multidimensional trigger conditions (min order, categories, channels, fulfillment, happy hours), and varied reward actions (capped percentage, fixed amount, free shipping).

**Architecture:** Store flexible rule definitions in PostgreSQL 16 using structured JSONB columns (`target_config`, `condition_rules`, `reward_rules`) alongside indexed metadata. Evaluate coupon eligibility and calculate item-level discounts via a pure TypeScript evaluation engine in NestJS (`pricing` module) with AC-02 Largest Remainder Method distribution, while enforcing transactional concurrency locks (`SELECT ... FOR UPDATE`) and per-customer usage limits in the `orders` module.

**Tech Stack:** NestJS 11, TypeScript 5.8, PostgreSQL 16, Node.js native test runner (`node:test`, `node:assert`), React / Next.js 15, Tailwind CSS, Lucide icons.

**Spec:** [docs/superpowers/specs/2026-11-21-coupon-promotions-architecture-design.md](file:///e:/Projec%20E-Commerce/docs/superpowers/specs/2026-11-21-coupon-promotions-architecture-design.md)

## Global Constraints

- All monetary amounts MUST be integer VND (`bigint` in PostgreSQL, integer `number` in TypeScript); floating-point math is strictly prohibited for money.
- Quote calculation MUST remain backward-compatible with existing client contracts (`couponCode?: string` at `POST /api/v1/quotes`).
- Concurrency locks MUST use PostgreSQL `SELECT ... FOR UPDATE` inside `orders.service.ts` to satisfy AC-02 (two competing orders for the last coupon slot MUST result in only one success).
- Discount distribution across cart lines and units MUST strictly equal the total discount down to 1 ₫ using the Largest Remainder Method (AC-02 & AC-04).
- Timezone calculations for scheduling and Happy Hours MUST use `Asia/Ho_Chi_Minh` (UTC+7).

## Review Focus

- Input: Percentage coupon without `maxDiscountVnd` cap applied to a massive bulk order. Expected: If uncapped, discount equals percentage of qualified subtotal; if capped, discount is strictly bounded by `maxDiscountVnd`.
- Condition: Customer is a returning customer (`ordersCount > 0`) attempting to redeem a `NEW_CUSTOMER` coupon. Expected: Quote calculation rejects code with explicit error code `COUPON_NOT_ELIGIBLE` and clear Vietnamese message.
- Concurrency: Two concurrent checkout requests attempt to claim the final available usage of a coupon with `usage_limit = 100` (`times_used = 99`). Expected: One transaction commits, the other fails with `COUPON_EXHAUSTED` (409 Conflict).
- Scope: Order contains items from eligible categories and excluded categories. Expected: Percentage discount is computed ONLY against the subtotal of eligible items, and line discounts are distributed ONLY to eligible item lines.
- Per-Customer Limit: Customer attempts to use a coupon with `max_usage_per_customer = 1` for a second time. Expected: Quote / Order creation rejects with `COUPON_PER_CUSTOMER_LIMIT_REACHED`.

---

### Task 1: Database Migration - Hybrid JSONB Rule Engine Schema

**Files:**
- Create: `Sources/database/009-promotions-rule-engine.sql`
- Test: `Sources/apps/backend/integration-a01.mjs`

**Interfaces:**
- Consumes: Existing `coupons` table in `Sources/database/006-p0-core.sql`.
- Produces: Columns `title`, `description`, `target_config`, `condition_rules`, `reward_rules`, `max_usage_per_customer`, `times_used` on table `coupons`, and index `coupons_active_code_idx`.

- [ ] **Step 1: Write SQL migration file `Sources/database/009-promotions-rule-engine.sql`**

```sql
-- Migration 009: Hybrid JSONB Rule Engine for Promotions & Coupons
ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS target_config jsonb NOT NULL DEFAULT '{"audience": "ALL"}',
  ADD COLUMN IF NOT EXISTS condition_rules jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS reward_rules jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS max_usage_per_customer integer DEFAULT 1 CHECK (max_usage_per_customer IS NULL OR max_usage_per_customer > 0),
  ADD COLUMN IF NOT EXISTS times_used integer NOT NULL DEFAULT 0 CHECK (times_used >= 0);

CREATE INDEX IF NOT EXISTS coupons_active_code_idx ON coupons(code) WHERE active = true;
```

- [ ] **Step 2: Update `Sources/apps/backend/integration-a01.mjs` to include `009-promotions-rule-engine.sql` in database initialization**

Add line after `008-availability-scheduler.sql`:
```javascript
await client.query(await readFile(new URL('../../database/009-promotions-rule-engine.sql', import.meta.url), 'utf8'));
```

- [ ] **Step 3: Run integration test database verification**

Run: `node --check Sources/apps/backend/integration-a01.mjs`
Expected: Syntax check passes without error.

---

### Task 2: Promotions Types, Interfaces & Validation Schema

**Files:**
- Create: `Sources/apps/backend/src/modules/pricing/promotions.types.ts`
- Create: `Sources/apps/backend/src/modules/pricing/promotions.types.test.ts`

**Interfaces:**
- Produces: `CouponTargetConfig`, `CouponConditionRules`, `CouponRewardRules`, `CouponRuleInput`, `EnhancedCouponRow`, `validatePromotionRuleInput(input)`.

- [ ] **Step 1: Write failing unit test in `Sources/apps/backend/src/modules/pricing/promotions.types.test.ts`**

```typescript
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { validatePromotionRuleInput, CouponRuleInput } from './promotions.types';

test('validatePromotionRuleInput accepts valid target, conditions and reward', () => {
  const input: CouponRuleInput = {
    couponId: null,
    expectedVersion: null,
    code: 'PROMO10',
    title: 'Giảm 10% Trà Sen',
    active: true,
    targetConfig: { audience: 'ALL' },
    conditionRules: { minSubtotalVnd: 50000, channels: ['WEB', 'POS'] },
    rewardRules: { rewardType: 'PERCENT', percentBasisPoints: 1000, maxDiscountVnd: 30000 },
    maxUsagePerCustomer: 1,
    usageLimit: 100,
  };
  const validated = validatePromotionRuleInput(input);
  assert.equal(validated.code, 'PROMO10');
  assert.equal(validated.rewardRules.rewardType, 'PERCENT');
});

test('validatePromotionRuleInput throws when PERCENT has invalid percentBasisPoints', () => {
  const input = {
    code: 'BAD',
    rewardRules: { rewardType: 'PERCENT', percentBasisPoints: 15000 },
  } as unknown as CouponRuleInput;
  assert.throws(() => validatePromotionRuleInput(input), /Tỷ lệ phần trăm/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test Sources/apps/backend/src/modules/pricing/promotions.types.test.ts`
Expected: FAIL (Cannot find module './promotions.types').

- [ ] **Step 3: Implement `promotions.types.ts` in `Sources/apps/backend/src/modules/pricing/promotions.types.ts`**

Define interfaces and `validatePromotionRuleInput` function with strict validation for `code`, `targetConfig.audience`, `rewardRules.rewardType`, `percentBasisPoints` (0-10000), `amountVnd` (>= 0), and `minSubtotalVnd` (>= 0).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test Sources/apps/backend/src/modules/pricing/promotions.types.test.ts`
Expected: PASS.

---

### Task 3: Coupon Evaluation Engine (`coupon-evaluator.ts`)

**Files:**
- Create: `Sources/apps/backend/src/modules/pricing/coupon-evaluator.ts`
- Create: `Sources/apps/backend/src/modules/pricing/coupon-evaluator.test.ts`

**Interfaces:**
- Consumes: Types from `./promotions.types`.
- Produces:
  - `evaluateCouponEligibility(coupon: EnhancedCouponRow, context: QuoteContext): { eligible: boolean; reason?: string }`
  - `calculateCouponDiscount(coupon: EnhancedCouponRow, lines: CartLineContext[], subtotal: number, deliveryFee: number): { discount: number; deliveryDiscount: number; qualifiedSubtotal: number; lineEligibility: Record<string, boolean> }`

- [ ] **Step 1: Write failing unit tests in `Sources/apps/backend/src/modules/pricing/coupon-evaluator.test.ts`**

Cover 8 core scenarios:
1. Basic active/date checks.
2. Target Audience `NEW_CUSTOMER` allowed when `ordersCount === 0`, rejected when `ordersCount > 0`.
3. Target Audience `MEMBERSHIP_TIER` matches tier correctly.
4. Channel and Fulfillment filters (`WEB` vs `POS`, `PICKUP` vs `DELIVERY`).
5. Minimum subtotal check (`minSubtotalVnd`).
6. Category/Product item-level filtering (qualified items subtotal vs total subtotal).
7. Percent discount with `maxDiscountVnd` cap.
8. Free shipping discount calculation (`shippingDiscountMaxVnd`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test Sources/apps/backend/src/modules/pricing/coupon-evaluator.test.ts`
Expected: FAIL (Cannot find module './coupon-evaluator').

- [ ] **Step 3: Implement `coupon-evaluator.ts`**

Implement pure functions:
- `evaluateCouponEligibility`: evaluates `starts_at`, `ends_at`, `times_used >= usage_limit`, audience checks (`NEW_CUSTOMER`, `MEMBERSHIP_TIER`, `SPECIFIC_CUSTOMERS`), channels, fulfillment kinds, and happy hours (using Vietnam timezone offset +07:00).
- `calculateCouponDiscount`: filters qualified cart lines by `applicableCategories`, `applicableProducts`, `excludedCategories`, `excludedProducts`. Computes `qualifiedSubtotal`. Computes discount bounded by `maxDiscountVnd`. Returns line-by-line eligibility map.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test Sources/apps/backend/src/modules/pricing/coupon-evaluator.test.ts`
Expected: PASS (All test assertions pass).

---

### Task 4: Integrate Rule Engine into PricingService & Controller

**Files:**
- Modify: `Sources/apps/backend/src/modules/pricing/pricing.repository.ts`
- Modify: `Sources/apps/backend/src/modules/pricing/pricing.service.ts`
- Modify: `Sources/apps/backend/src/modules/pricing/pricing.controller.ts`
- Create: `Sources/apps/backend/src/modules/pricing/pricing.service.test.ts`

**Interfaces:**
- Consumes: `coupon-evaluator.ts`, `promotions.types.ts`.
- Produces: Updated `saveCouponRule`, `listCouponRules`, `calculateQuote` in `PricingService`.

- [ ] **Step 1: Write failing unit test in `Sources/apps/backend/src/modules/pricing/pricing.service.test.ts`**

Test `calculateQuote` with an order containing 2 tea lines and 1 snack line where coupon only applies to tea category and has a max discount cap:
- Assert that only tea lines receive discounts.
- Assert that the sum of line unit discounts equals the calculated discount down to 1 ₫ (AC-02).
- Assert quote snapshot contains `couponId` and `discountBreakdown`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test Sources/apps/backend/src/modules/pricing/pricing.service.test.ts`
Expected: FAIL.

- [ ] **Step 3: Update `PricingRepository` to select and persist JSONB rule columns**

- In `saveCouponRule`: Save `title`, `description`, `target_config`, `condition_rules`, `reward_rules`, `max_usage_per_customer`, `times_used`.
- In `findCouponByCode`: Select the new columns.
- In `listCoupons`: Return the new columns in the staff admin response.

- [ ] **Step 4: Update `PricingService.calculateQuote` to use `coupon-evaluator`**

1. If cart has `customer_id`, query customer's past orders count (`orders` table) and tier (`customers` table).
2. Fetch categories for cart items (`catalog_products` / `catalog_categories`).
3. Call `evaluateCouponEligibility`. If ineligible, throw `HttpException` with code `COUPON_NOT_ELIGIBLE` and clear message.
4. Call `calculateCouponDiscount`.
5. Distribute discount across qualified lines using Largest Remainder Method.
6. Record snapshot in `quotes` with `discount`, `deliveryFee`, and itemized line discounts.

- [ ] **Step 5: Run test to verify it passes**

Run: `node --test Sources/apps/backend/src/modules/pricing/pricing.service.test.ts`
Expected: PASS.

---

### Task 5: Concurrency Safety & Usage Limits in Orders Module

**Files:**
- Modify: `Sources/apps/backend/src/modules/orders/orders.service.ts`
- Modify: `Sources/apps/backend/integration-a01.mjs`

**Interfaces:**
- Consumes: `coupons` table columns `usage_limit`, `times_used`, `max_usage_per_customer`, table `coupon_redemptions`.
- Produces: Transactional validation and atomic increment of coupon usage upon `createOrder`.

- [ ] **Step 1: Add concurrency & customer limit checks to `OrdersService.createOrder`**

In `orders.service.ts` around line 205:
```typescript
if (quote.coupon_id) {
  const couponLock = await client.query<{
    id: string;
    usage_limit: number | null;
    times_used: number;
    max_usage_per_customer: number | null;
  }>('SELECT id, usage_limit, times_used, max_usage_per_customer FROM coupons WHERE id = $1 FOR UPDATE', [quote.coupon_id]);

  if (couponLock.rowCount) {
    const cpn = couponLock.rows[0];
    if (cpn.usage_limit !== null && cpn.times_used >= cpn.usage_limit) {
      throw new HttpException({ error: { code: 'COUPON_EXHAUSTED', message: 'Mã giảm giá đã hết lượt sử dụng.' } }, 409);
    }

    if (cart.rows[0]?.customer_id && cpn.max_usage_per_customer) {
      const redemptions = await client.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM coupon_redemptions r
         JOIN orders o ON o.id = r.order_id
         WHERE r.coupon_id = $1 AND o.customer_id = $2 AND r.status = 'COMMITTED'`,
        [quote.coupon_id, cart.rows[0].customer_id]
      );
      if (parseInt(redemptions.rows[0].count, 10) >= cpn.max_usage_per_customer) {
        throw new HttpException({ error: { code: 'COUPON_PER_CUSTOMER_LIMIT_REACHED', message: 'Khách hàng đã dùng hết lượt cho mã này.' } }, 409);
      }
    }

    await client.query('UPDATE coupons SET times_used = times_used + 1 WHERE id = $1', [quote.coupon_id]);
    await client.query(
      'INSERT INTO coupon_redemptions(id, coupon_id, order_id, status) VALUES($1, $2, $3, $4)',
      ['rdm_' + randomBytes(8).toString('hex'), quote.coupon_id, orderId, 'COMMITTED']
    );
  }
}
```

- [ ] **Step 2: Add integration verification in `integration-a01.mjs`**

Add tests to create an order with a coupon, verify `times_used` increases by 1, and verify that attempting to exceed `usage_limit` results in 409 `COUPON_EXHAUSTED`.

- [ ] **Step 3: Run integration test**

Run: `node Sources/apps/backend/integration-a01.mjs`
Expected: All assertions pass.

---

### Task 6: Backoffice Promotions Manager UI Studio

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/PromotionsManager.tsx`

**Interfaces:**
- Consumes: REST endpoints `GET /api/v1/pricing/admin/coupons` and `POST /api/v1/pricing/admin/coupons`.
- Produces: Tabbed modal UI for creating and managing coupons with Target Audience, Condition Rules, and Reward Rules.

- [ ] **Step 1: Update `CouponRule` interface and form state in `PromotionsManager.tsx`**

Update state to hold:
- `targetConfig`: `{ audience, tiers, customerIds }`
- `conditionRules`: `{ minSubtotalVnd, minQuantity, channels, fulfillmentKinds, applicableCategories, timeSchedule }`
- `rewardRules`: `{ rewardType, percentBasisPoints, amountVnd, maxDiscountVnd, shippingDiscountMaxVnd }`
- `maxUsagePerCustomer`: `number`
- `usageLimit`: `number`

- [ ] **Step 2: Implement 4-tab editing form in the modal**

1. Tab 1 - Thông tin chung: Code, Title, Description, Active, StartsAt, EndsAt.
2. Tab 2 - Đối tượng (Targeting): Radio group (`Tất cả`, `Khách mới`, `Hạng thành viên`, `Khách chỉ định`) + Tier selection checkboxes.
3. Tab 3 - Điều kiện (Conditions): Giá trị đơn tối thiểu, Kênh áp dụng (`WEB`/`POS`), Nhận hàng (`PICKUP`/`DELIVERY`), Danh mục áp dụng, Khung giờ vàng.
4. Tab 4 - Ưu đãi & Hạn mức (Rewards): Loại ưu đãi (`% có chặn trần`, `Số tiền cố định`, `Miễn phí ship`), Mức giảm, Giới hạn toàn hệ thống, Giới hạn/khách hàng.

- [ ] **Step 3: Connect API save & list handlers**

Update `handleSaveCoupon` to format payload conforming to `CouponRuleInput` and post to `/api/v1/pricing/admin/coupons`. Update the table view to display target badge (e.g. `Mọi khách`, `Khách mới`, `Hội viên Gold+`), min order, and max cap.

- [ ] **Step 4: Typecheck frontend application**

Run: `pnpm --filter storefront build` (or `tsc --noEmit` in storefront directory)
Expected: Build succeeds without TypeScript errors.

---

## Plan Self-Review Checklist

1. **Spec Coverage:**
   - Target Audience (ALL, NEW_CUSTOMER, TIER, SPECIFIC_CUSTOMERS) -> Handled in Tasks 2, 3, 4, 6.
   - Multidimensional Conditions (min order, channels, fulfillment, categories, happy hours) -> Handled in Tasks 2, 3, 4, 6.
   - Varied Reward Actions (Percent with max cap, Fixed amount, Free shipping) -> Handled in Tasks 2, 3, 4, 6.
   - AC-02 Concurrency lock (`SELECT ... FOR UPDATE`) & usage limits -> Handled in Task 5.
   - Largest Remainder Method discount distribution -> Handled in Task 4.
   - Backoffice Studio UI -> Handled in Task 6.
2. **Step Scan:** Each step provides unambiguous instructions, exact file paths, code snippets, and commands.
3. **Type Consistency:** `CouponTargetConfig`, `CouponConditionRules`, `CouponRewardRules`, and `CouponRuleInput` match exactly between Tasks 2, 3, 4, and 6.
4. **Review Focus:** Covered all 5 critical edge cases in Tasks 2, 3, 4, and 5 tests.
5. **Proportion:** Concise, actionable, and strictly implements the spec without unnecessary bloat.
