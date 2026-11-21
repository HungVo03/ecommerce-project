# Thiết Kế Kiến Trúc: Hệ Thống Coupon & Khuyến Mãi Linh Hoạt (Hybrid JSONB Rule Engine)

- **Ngày tạo:** 21/11/2026
- **Phân hệ sở hữu:** `pricing` (Module Báo giá & Khuyến mãi), phối hợp cùng `orders`, `customers`, `storefront` Backoffice.
- **Tài liệu tham chiếu:** [Proposal v2.0](../../Doc%20final/Proposal_v2.0_Chuan.md), [Kiến Trúc Triển Khai P0](../../Doc%20final/Kien_Truc_Trien_Khai_P0_Chuan.md), [PROJECT_MAP.md](../../Sources/PROJECT_MAP.md).

---

## 1. Bối cảnh & Mục đích (Intent & The Why)

Hệ thống khuyến mãi và coupon hiện tại của nền tảng F&B E-Commerce P0 được thiết kế ở mức tối giản (chỉ gồm `PERCENT` và `FIXED` trừ trên toàn giỏ hàng). Khi đưa vào vận hành thực tế:
- **Thiếu khả năng phân nhóm đối tượng (Targeting):** Không thể tạo voucher riêng cho khách hàng mới (First-order), voucher chăm sóc bù lỗi (CSKH / AI Sommelier Care Assist), hay phân cấp đặc quyền theo hạng thành viên (Loyalty Tiers: Member, Silver, Gold, Diamond).
- **Thiếu kiểm soát phạm vi và ngân sách (Budget & Scope Guardrails):** Không thể giới hạn mức giảm tối đa (`max_discount_vnd`) cho mã giảm %, không thể đặt điều kiện đơn tối thiểu (`min_subtotal`), không thể khóa mã theo danh mục trà chỉ định hay theo kênh bán (`WEB` vs `POS`), khung giờ vàng (`happy_hours`).
- **Rủi ro lạm dụng mã (Abuse & Over-redemption):** Chưa có cơ chế khóa hạn mức dùng trên từng khách hàng (`max_usage_per_customer`), chưa có khóa tranh chấp đồng thời (`SELECT FOR UPDATE`) khi hai đơn tranh lượt coupon cuối cùng (vi phạm AC-02).

**Mục đích:** Tái thiết kế kiến trúc khuyến mãi theo mô hình **Hybrid JSONB Rule Engine** hiệu năng cao, linh hoạt tùy biến đa điều kiện mà không cần liên tục thay đổi cấu trúc bảng cơ sở dữ liệu.

---

## 2. Mục tiêu, Phi mục tiêu & Ranh giới (Goals, Non-Goals, Anti-Goals)

### Mục tiêu (Goals)
1. **Phân nhóm đối tượng linh hoạt (Target Audience):** Cho phép áp dụng cho `ALL`, `NEW_CUSTOMER` (chưa có đơn thành công), `MEMBERSHIP_TIER` (hạng thành viên), `SPECIFIC_CUSTOMERS` (theo ID/SĐT cụ thể).
2. **Kiểm soát điều kiện đa chiều (Scope & Conditions):**
   - Giá trị đơn hàng tối thiểu (`min_subtotal_vnd`), số lượng tối thiểu.
   - Giới hạn kênh bán (`WEB`, `POS`, `ALL`) và phương thức (`PICKUP`, `DELIVERY`, `ALL`).
   - Lọc theo danh mục áp dụng (`applicable_categories`) hoặc sản phẩm áp dụng (`applicable_products`).
   - Khung giờ vàng (`happy_hours` theo giờ trong ngày và thứ trong tuần).
3. **Đa dạng hóa hình thức ưu đãi (Reward Actions):**
   - Giảm theo phần trăm (%) có chặn trần tối đa (`max_discount_vnd`).
   - Giảm tiền mặt cố định (`amount_vnd`).
   - Miễn/giảm phí giao hàng (`FREE_SHIPPING`).
   - Quà tặng kèm (`GIFT_ITEM` / Topping miễn phí).
4. **Bảo toàn tính nhất quán tài chính (AC-02 & AC-04):**
   - Phân bổ chiết khấu chính xác đến từng dòng/từng ly theo phương pháp Phần Dư Lớn Nhất (Largest Remainder Method).
   - Snapshot toàn bộ chi tiết chiết khấu vào `quotes.snapshot` để phục vụ hoàn tiền từng ly khi có hủy đơn.
   - Khóa tranh chấp lượt dùng (`usage_limit` và `max_usage_per_customer`) bằng giao dịch PostgreSQL nguyên tử.
5. **Hiệu năng cao:** Tính toán và đánh giá điều kiện trong thời gian `< 15ms` tại endpoint `/api/v1/quotes`.

### Phi mục tiêu (Non-Goals)
- Không biến thành một ngôn ngữ kịch bản phức tạp (như Lua scripting hay full AST compiler) để tránh rủi ro bảo mật và quá tải tài nguyên.
- Không hỗ trợ gộp vô hạn nhiều mã giảm giá cùng lúc trong P0 (mỗi đơn chỉ áp dụng 1 coupon chính thức, hoặc 1 coupon + 1 ưu đãi vận chuyển tự động).

### Ranh giới cảnh báo (Anti-Goals)
- **Không phá vỡ hợp đồng API hiện tại:** Giữ nguyên chữ ký `couponCode?: string` tại `POST /api/v1/quotes` để Web Storefront và POS không bị gián đoạn hoạt động.
- **Không tính giá/chiết khấu ở Client:** Toàn bộ quy tắc tính toán phải chạy tập trung 100% tại Backend `PricingService`, Client chỉ hiển thị kết quả do Backend trả về.

---

## 3. Ràng buộc kỹ thuật (Constraints)
- **PostgreSQL 16 & NestJS:** Toàn bộ trạng thái giỏ, quote và coupon chạy trên transaction ACID.
- **Tuân thủ AC-02:** "Hai đơn tranh lượt coupon cuối chỉ một đơn giữ thành công. Phân bổ giảm giá khớp đến 1 ₫."
- **Đơn vị tiền tệ:** VNĐ số nguyên (`bigint` trong DB, `number` nguyên trong code), không dùng số thực để tránh sai số thập phân.

---

## 4. Các phương án kiến trúc & Lý do lựa chọn (Approaches)

### Phương án 1: Hybrid JSONB Rule Engine *(Phương án được chọn)*
- **Cấu trúc:** Mở rộng bảng `coupons` với 3 trường JSONB có cấu trúc chặt chẽ (`target_config`, `condition_rules`, `reward_rules`) kết hợp các cột định danh truyền thống (`id`, `code`, `active`, `starts_at`, `ends_at`, `usage_limit`, `times_used`, `version`).
- **Ưu điểm:**
  - Cực kỳ linh hoạt, đáp ứng trọn vẹn mọi yêu cầu tùy biến đối tượng, kênh bán, danh mục, khung giờ mà không cần `ALTER TABLE` khi marketing nghĩ ra kịch bản mới.
  - Tốc độ đọc 1 truy vấn duy nhất, không tốn chi phí JOIN nhiều bảng.
  - Dễ dàng serialize sang JSON phục vụ giao diện quản trị Backoffice.
- **Kiểm soát:** Định nghĩa TypeScript Interfaces và Zod/Class-validator chặt chẽ tại Backend trước khi lưu vào DB.

### Phương án 2: Normalized Relational Tables *(Đã loại bỏ)*
- **Cấu trúc:** Tách thành các bảng quan hệ `coupon_target_audiences`, `coupon_eligible_categories`, `coupon_eligible_products`, `coupon_schedules`...
- **Lý do loại bỏ:** Truy vấn báo giá yêu cầu JOIN 5-6 bảng liên tục, làm tăng độ trễ và độ phức tạp khi cập nhật phiên bản (Optimistic Locking với `version`).

### Phương án 3: Rule Engine Bên Thứ Ba (Drools / Camunda / JSON-Rules-Engine) *(Đã loại bỏ)*
- **Lý do loại bỏ:** Gây phình to kích thước triển khai, vi phạm quy tắc đơn giản hóa và vận hành gọn nhẹ của P0.

---

## 5. Thiết Kế Chi Tiết Kiến Trúc Dữ Liệu & Luồng Xử Lý

### 5.1. Cấu Trúc Bảng Dữ Liệu Mở Rộng (`coupons`)

```sql
-- Migration 009: Hybrid JSONB Rule Engine for Promotions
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

### 5.2. Schema Chi Tiết Của Các Khối JSONB

#### A. Khối `target_config` (Đối tượng áp dụng)
```typescript
export interface CouponTargetConfig {
  audience: 'ALL' | 'NEW_CUSTOMER' | 'MEMBERSHIP_TIER' | 'SPECIFIC_CUSTOMERS';
  tiers?: Array<'MEMBER' | 'SILVER' | 'GOLD' | 'DIAMOND'>;
  customerIds?: string[];      // Danh sách ID khách được tặng
  customerPhones?: string[];   // Hoặc đối soát theo SĐT
}
```

#### B. Khối `condition_rules` (Phạm vi & Điều kiện kích hoạt)
```typescript
export interface CouponConditionRules {
  minSubtotalVnd?: number;               // Giá trị đơn tối thiểu (VD: 100.000đ)
  minQuantity?: number;                  // Tổng số ly tối thiểu (VD: 2 ly)
  channels?: Array<'WEB' | 'POS'>;       // Kênh bán áp dụng (Mặc định cả 2)
  fulfillmentKinds?: Array<'PICKUP' | 'DELIVERY'>; // Nhận tại quầy hoặc Giao hàng
  applicableCategories?: string[];       // Chỉ áp dụng cho danh mục này (VD: Trà sen, Trà trái cây)
  excludedCategories?: string[];         // Loại trừ danh mục (VD: Bánh ngọt)
  applicableProducts?: string[];         // Chỉ định món cụ thể
  excludedProducts?: string[];           // Loại trừ món cụ thể
  timeSchedule?: {
    daysOfWeek?: number[];               // [1, 2, 3, 4, 5] (Thứ 2 đến Thứ 6)
    startTime?: string;                  // "14:00"
    endTime?: string;                    // "17:00"
  };
}
```

#### C. Khối `reward_rules` (Hình thức ưu đãi & Mức giảm)
```typescript
export interface CouponRewardRules {
  rewardType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREE_SHIPPING' | 'BUY_X_GET_Y';
  // Áp dụng cho PERCENT:
  percentBasisPoints?: number;          // 1000 = 10.00%
  maxDiscountVnd?: number;              // Mức giảm trần tối đa (VD: tối đa 50.000đ)
  // Áp dụng cho FIXED_AMOUNT:
  amountVnd?: number;                   // Số tiền giảm trực tiếp (VD: 20.000đ)
  // Áp dụng cho FREE_SHIPPING:
  shippingDiscountMaxVnd?: number;      // Tối đa phí ship được giảm (VD: 15.000đ)
  // Phạm vi tính giảm giá:
  applyScope?: 'ORDER_SUBTOTAL' | 'APPLICABLE_ITEMS_ONLY'; // Tính trên toàn giỏ hay chỉ các món thỏa điều kiện
  // Quà tặng (nếu có):
  giftVariantId?: string;
  giftQuantity?: number;
}
```

---

### 5.3. Pipeline Đánh Giá & Tính Toán Báo Giá (`calculateQuote`)

Mỗi khi nhận yêu cầu báo giá từ Client:
1. **Trích xuất ngữ cảnh:** Giỏ hàng (`cart_lines`), kênh (`channel`), phương thức nhận (`PICKUP`/`DELIVERY`), thông tin khách hàng nếu đã đăng nhập hoặc có SĐT (`customerId`/`phone`).
2. **Kiểm tra tính hợp lệ cơ bản của mã:**
   - Mã tồn tại, `active = true`, trong khung thời gian `starts_at` và `ends_at`.
   - Tổng lượt dùng `times_used < usage_limit` (nếu có đặt giới hạn).
3. **Đánh giá Target Audience:**
   - Nếu `audience === 'NEW_CUSTOMER'`: Đếm số đơn trạng thái hợp lệ của khách hàng. Nếu `ordersCount > 0` $\rightarrow$ Từ chối với lý do "Mã chỉ dành cho đơn hàng đầu tiên".
   - Nếu `audience === 'MEMBERSHIP_TIER'`: Kiểm tra hạng của khách hàng trong hệ thống CRM/Customers.
   - Nếu `audience === 'SPECIFIC_CUSTOMERS'`: Kiểm tra `customerId` hoặc SĐT có trong danh sách được cấp mã.
4. **Đánh giá Condition Rules:**
   - Kênh (`WEB` vs `POS`) và Phương thức (`PICKUP` vs `DELIVERY`).
   - Lọc các dòng giỏ hàng thuộc danh mục/món hợp lệ để tính `qualifiedSubtotal`.
   - Kiểm tra `qualifiedSubtotal >= minSubtotalVnd` và `qualifiedQuantity >= minQuantity`.
   - Kiểm tra khung giờ và thứ trong tuần (theo múi giờ `Asia/Ho_Chi_Minh`).
5. **Tính toán Discount & Phân Bổ (AC-02):**
   - Nếu `PERCENT`: `discount = Math.min(qualifiedSubtotal * percent / 10000, maxDiscountVnd)`.
   - Nếu `FIXED_AMOUNT`: `discount = Math.min(qualifiedSubtotal, amountVnd)`.
   - Nếu `FREE_SHIPPING`: `deliveryDiscount = Math.min(deliveryFee, shippingDiscountMaxVnd)`.
   - Phân bổ chiết khấu xuống từng dòng và từng ly theo thuật toán Phần Dư Lớn Nhất (Largest Remainder Method).
6. **Lưu Snapshot:** Ghi toàn bộ snapshot chiết khấu và ID coupon vào bảng `quotes` với hạn dùng 5 phút.

---

### 5.4. Chốt Đơn & Chống Tranh Chấp Lượt Dùng (AC-02 Concurrency Safety)

Tại luồng `createOrder` trong transaction PostgreSQL:
1. Thực hiện `SELECT id, times_used, usage_limit, max_usage_per_customer FROM coupons WHERE id = $1 FOR UPDATE`.
2. Kiểm tra nếu `usage_limit IS NOT NULL AND times_used >= usage_limit` $\rightarrow$ Rollback với lỗi `COUPON_EXHAUSTED` ("Mã giảm giá đã hết lượt sử dụng").
3. Nếu có thông tin khách hàng, kiểm tra:
   ```sql
   SELECT count(*) FROM coupon_redemptions r
   JOIN orders o ON o.id = r.order_id
   WHERE r.coupon_id = $1 AND o.customer_id = $2 AND r.status = 'COMMITTED';
   ```
   Nếu `count >= max_usage_per_customer` $\rightarrow$ Rollback với lỗi `COUPON_PER_CUSTOMER_LIMIT_REACHED`.
4. Ghi nhận `UPDATE coupons SET times_used = times_used + 1 WHERE id = $1`.
5. Tạo bản ghi `coupon_redemptions` với trạng thái `COMMITTED`.

---

### 5.5. Thiết Kế Giao Diện Quản Trị Backoffice (`PromotionsManager.tsx`)

Bổ sung Studio tạo/sửa Coupon chia thành 4 tab/khối trực quan:
1. **Thông tin chung:** Mã code, Tiêu đề, Mô tả, Thời gian hiệu lực, Bật/Tắt.
2. **Đối tượng áp dụng (Targeting):** Lựa chọn Radio `Tất cả` | `Khách hàng mới` | `Theo hạng thành viên (Checkbox Silver/Gold/Diamond)` | `Khách hàng chỉ định`.
3. **Điều kiện & Phạm vi (Scope & Conditions):**
   - Giá trị đơn tối thiểu, Kênh áp dụng (Web/POS), Phương thức (Pickup/Delivery).
   - Chọn Danh mục áp dụng (Dropdown đa chọn từ Catalog Category).
   - Thiết lập khung giờ Happy Hour (tùy chọn).
4. **Mức ưu đãi & Hạn mức (Rewards & Limits):**
   - Loại giảm giá: `% (kèm giảm tối đa)`, `Số tiền cố định`, `Miễn phí giao hàng`.
   - Tổng lượt dùng toàn hệ thống & Giới hạn lượt dùng/khách hàng (mặc định 1 lần/khách).

---

## 6. Phân Công Chi Tiết Cho Builder (What's Left to the Builder)

1. **Migration SQL:** Tạo file `Sources/database/009-promotions-rule-engine.sql`.
2. **Backend Pricing Module:**
   - Cập nhật interfaces và DTOs trong `pricing.service.ts`.
   - Viết helper module `coupon-evaluator.ts` chuyên trách việc kiểm tra điều kiện (pure function, dễ viết unit test).
   - Cập nhật `saveCouponRule`, `listCouponRules`, `calculateQuote`.
3. **Backend Orders Module:**
   - Cập nhật luồng lock và tăng `times_used`, kiểm tra `max_usage_per_customer` trong `orders.service.ts`.
4. **Storefront Backoffice UI:**
   - Cập nhật `PromotionsManager.tsx` để hiển thị đầy đủ form nhập liệu theo 4 khối trực quan và kết nối chuẩn API.
5. **Bộ kiểm thử tự động:**
   - Viết unit test cho `coupon-evaluator.ts` với đầy đủ các ca biên: hết lượt, đơn chưa đủ tiền tối thiểu, vượt mức giảm tối đa, sai khung giờ, sai đối tượng khách hàng.
   - Bổ sung test case vào `integration-a01.mjs`.

---

## 7. Đánh Giá Khách Quan (Self Builder-Check)

- [x] **Có phá vỡ quy chuẩn P0 không?** Không, kiến trúc bám sát triết lý REST API, PostgreSQL ACID và không thêm dependency ngoài.
- [x] **Có rủi ro hiệu năng không?** Không, việc parse JSONB đã được tối ưu trong V8 Engine và bộ nhớ NestJS, không phát sinh thêm N+1 query.
- [x] **Đã xử lý tranh chấp đồng thời chưa?** Có, `SELECT ... FOR UPDATE` bảo vệ tuyệt đối hạn mức dùng cuối cùng (AC-02).
- [x] **Khả năng tương thích ngược?** Các coupon cũ đang có trong DB sẽ tự động nhận giá trị mặc định (`audience: ALL`, không ràng buộc điều kiện) và hoạt động bình thường.
