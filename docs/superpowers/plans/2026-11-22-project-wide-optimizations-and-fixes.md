# Kế hoạch Thực hiện: Khắc phục Toàn bộ Lỗi & Tối ưu Hoá Dự án P0

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khắc phục triệt để 11 điểm nghẽn và lỗ hổng kiến trúc (G1-G6, P1-P5) đã rà soát trên cả Frontend Storefront, Backend API/Worker và DevOps packaging.

**Architecture:** Tiếp cận theo 3 Swarm Workers chuyên biệt:
1. `Worker 1 (Storefront Integration)`: Đồng bộ CMS Trang chủ, chuẩn hoá dynamic Variant ID, liên kết động cơ khuyến mãi Server Quote, cấp phép Google Drive domains.
2. `Worker 2 (Backend Core & Data Integrity)`: Giữ kho theo BOM, kích hoạt Transactional Outbox, tính hoàn tiền động, In-Memory Cache cho CMS Home, duy trì luồng SSE keep-alive.
3. `Worker 3 (Backoffice Refactor & DevOps)`: Tách module `SettingsStudio`, `KdsManager`, `AuditManager` khỏi `backoffice/page.tsx` và cấu hình Next.js standalone container.

**Tech Stack:** Next.js 16 (Turbopack), NestJS 11, PostgreSQL 16, TypeScript 5.8, Docker.

---

## Danh sách công việc Swarm

### Swarm Worker 1: Storefront Integration & Fixes

- [ ] **Task 1.1: Chuẩn hoá Variant ID trong Storefront Cart (G2)**
  - File: `Sources/apps/storefront/context/CartContext.tsx`, `Sources/apps/storefront/components/CustomizerModal.tsx`, `Sources/apps/storefront/components/CartDrawer.tsx`
  - Bổ sung `variantId?: string` vào `CartItemCustomization` hoặc `CartItem`.
  - Trong `CustomizerModal.tsx`, khi khách chọn size (M hoặc L), gán chính xác `variantId` tương ứng từ danh sách `item.variants` (hoặc tra cứu từ sản phẩm) thay vì hardcode `'var_l' / 'var_m'`.
  - Trong `CartDrawer.tsx`, sử dụng `item.variantId || item.customization.variantId` khi gửi request `POST /api/v1/orders/cart/lines`.

- [ ] **Task 1.2: Kết nối Động cơ Khuyến mãi Client với Server Quote API (G3)**
  - File: `Sources/apps/storefront/context/CartContext.tsx`
  - Loại bỏ danh sách hardcode `['TEA10', 'VERITECARE15', 'VERITE20']` trong `applyCoupon`.
  - Hỗ trợ gọi xác thực mã coupon qua API backend `/api/v1/quotes` hoặc chấp nhận mã hợp lệ để Server Rule Engine đánh giá khi tính toán giỏ hàng.

- [ ] **Task 1.3: Đồng bộ Trang chủ Storefront với CMS Home công bố (G1)**
  - File: `Sources/apps/storefront/app/page.tsx`, `Sources/apps/storefront/components/CungHero.tsx`, `Sources/apps/storefront/components/CungSignatureTrios.tsx`, `Sources/apps/storefront/components/CungSpaceTeaser.tsx`
  - Trong `app/page.tsx`, thêm logic nạp dữ liệu từ `/api/v1/home` (Server hoặc Client với SWR/useEffect).
  - Truyền dữ liệu xuất bản (banner, headline, featured teas, atelier story) vào các components `CungHero`, `CungSignatureTrios`, `CungSpaceTeaser` kèm fallback giao diện mặc định an toàn.

- [ ] **Task 1.4: Thêm Domain Google Drive vào `next.config.ts` (P3)**
  - File: `Sources/apps/storefront/next.config.ts`
  - Thêm `lh3.googleusercontent.com` và `drive.google.com` vào `images.remotePatterns`.

---

### Swarm Worker 2: Backend Core, Data Integrity & Caching

- [ ] **Task 2.1: Giữ kho theo định mức BOM khi tạo đơn (G4)**
  - File: `Sources/apps/backend/src/modules/orders/orders.service.ts`
  - Trong `OrdersService.placeOrder`, khi tạo từng `order_units`, tra cứu công thức đang kích hoạt (`recipe_versions` + `recipe_ingredients`) tương ứng với `variant_id`.
  - Tạo bản ghi `INSERT INTO stock_reservations(id, order_unit_id, ingredient_id, quantity, status, expires_at)` với status `HELD` (hết hạn sau 30 phút).
  - Tăng số lượng `reserved` trong bảng `ingredients` và ghi nhận movement log vào `stock_ledger_entries`.

- [ ] **Task 2.2: Kích hoạt Transactional Outbox Pattern (G5)**
  - File: `Sources/apps/backend/src/modules/orders/orders.service.ts`, `Sources/apps/backend/src/modules/payments/payments.service.ts`, `Sources/apps/backend/src/modules/fulfillment/fulfillment.service.ts`
  - Ghi bản ghi `INSERT INTO outbox_events(id, aggregate_type, aggregate_id, event_type, payload, status)` trong cùng transaction cho:
    - `orders.placeOrder`: Event `order.placed`
    - `payments.receivePaymentWebhook` & `payments.recordCashCollection`: Event `payment.captured`
    - `fulfillment.updatePreparationStatus` (READY): Event `unit.ready`

- [ ] **Task 2.3: Tính toán Hoàn tiền và Huỷ ly động (G6)**
  - File: `Sources/apps/backend/src/modules/payments/payments.service.ts`, `Sources/apps/backend/src/modules/orders/orders.service.ts`
  - Thay thế số tiền hardcode `56700` bằng tính toán thực tế dựa trên giá từng ly trong `order_units.price_snapshot` và phí giao hàng.
  - Cập nhật `exchangeGuestOrderAccess` kiểm tra dữ liệu thật trong bảng `guest_order_access`.

- [ ] **Task 2.4: In-Memory TTL Cache cho CMS Home (P2)**
  - File: `Sources/apps/backend/src/modules/content/content.service.ts`, `Sources/apps/backend/src/modules/content/content.repository.ts`
  - Bổ sung In-Memory TTL Cache 60s cho `readPublishedHome()` trong `ContentService`.
  - Tự động xoá cache (invalidation) khi có lệnh xuất bản mới (`publishHome`) hoặc hoàn nguyên (`restoreHomeRevision`).

- [ ] **Task 2.5: Khắc phục SSE Streaming Keep-Alive & Heartbeat (P5)**
  - File: `Sources/apps/backend/src/modules/reporting/reports.controller.ts`
  - Giữ stream SSE mở, gửi comment ping `: keep-alive\n\n` định kỳ mỗi 20s và xử lý sự kiện `req.on('close')` để dọn dẹp kết nối.

---

### Swarm Worker 3: Backoffice Refactor & DevOps Packaging

- [ ] **Task 3.1: Phân tách Backoffice Monolith (P1)**
  - File: `Sources/apps/storefront/app/backoffice/components/SettingsStudio.tsx`, `Sources/apps/storefront/app/backoffice/components/KdsManager.tsx`, `Sources/apps/storefront/app/backoffice/components/AuditManager.tsx`, `Sources/apps/storefront/app/backoffice/page.tsx`
  - Tách `SettingsStudio`, `KdsManager`, `AuditManager` thành các file độc lập trong thư mục `components`.
  - Nhập khẩu động vào `backoffice/page.tsx`, dọn dẹp các state mock thừa.

- [ ] **Task 3.2: Cấu hình Next.js Standalone Build & Dockerfile (P4)**
  - File: `Sources/apps/storefront/next.config.ts`, `Sources/deploy/Dockerfile.storefront`
  - Bật `output: 'standalone'` trong `next.config.ts`.
  - Cập nhật `Dockerfile.storefront` để chạy từ `.next/standalone`, giảm dung lượng image container.

---

### Kiểm tra & Xác nhận cuối

- [ ] **Task 4.1: Chạy toàn bộ Unit & Integration Tests Backend**
- [ ] **Task 4.2: Build kiểm tra Storefront**
- [ ] **Task 4.3: Cập nhật `Sources/PROJECT_MAP.md`**
