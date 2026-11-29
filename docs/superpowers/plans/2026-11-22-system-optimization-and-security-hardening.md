# Kế hoạch Tối ưu Toàn diện: Giảm nhẹ, Hiệu năng & Rà soát Bảo mật

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or native swarm workers to implement this plan task-by-task.

**Goal:** Giảm nhẹ dung lượng dự án, tăng tốc độ truy vấn/tải trang và củng cố bảo mật toàn diện cho hệ thống E-Commerce P0 (Storefront & Backend).

**Architecture:** Tiếp cận theo 3 phân hệ độc lập:
1. Frontend & Asset Bundle Optimization: Dọn dẹp thư mục rác 80MB, dynamic code-splitting cho Backoffice, tối ưu next.config.
2. Database & Query Performance: Thêm migration index cho các bảng giao dịch tần suất cao, in-memory caching cho Catalog Menu & Public Settings.
3. Security Hardening & OWASP Compliance: Thêm security headers, siết chặt CORS, giới hạn request body chống DoS, và Global Exception Filter ngăn chặn rò rỉ lỗi database/stack traces.

**Tech Stack:** Next.js 16, NestJS 11, PostgreSQL, TypeScript, Node.js crypto/zlib.

---

## Phân công nhiệm vụ Swarm

### Task 1: Giảm nhẹ dung lượng dự án & Tối ưu Bundle Frontend (`worker-cleanup-bundle`)
- Xóa bỏ hoàn toàn thư mục duplicate/test thừa `Sources/apps/storefront/.settings-test` (~80MB).
- Cập nhật `.gitignore` để ngăn chặn thư mục build tạm hoặc snapshot thử nghiệm phát sinh.
- Tối ưu `Sources/apps/storefront/app/backoffice/page.tsx`: chuyển 9-10 components quản trị nặng sang `next/dynamic` với loading skeleton fallback.
- Cập nhật `Sources/apps/storefront/next.config.ts`: tắt `poweredByHeader`, kích hoạt `compress`, thiết lập security/cache headers cho static assets.
- Kiểm tra build thành công `npm --prefix Sources/apps/storefront run build`.

### Task 2: Tối ưu Tốc độ, Hiệu năng Database & Caching (`worker-db-perf`)
- Tạo migration `Sources/database/010-performance-indexes.sql`:
  - `idx_orders_customer_created`: `orders(customer_id, created_at DESC)`
  - `idx_orders_status_created`: `orders(status, created_at DESC)`
  - `idx_order_units_status`: `order_units(status)`
  - `idx_payment_obligations_order`: `payment_obligations(order_id)`
  - `idx_payment_attempts_obligation`: `payment_attempts(obligation_id, status)`
  - `idx_payment_receipts_order`: `payment_receipts(order_id)`
  - `idx_cash_collections_order_shift`: `cash_collections(order_id, shift_id)`
  - `idx_refunds_order`: `refunds(order_id)`
  - `idx_stock_reservations_status_expiry`: `stock_reservations(status, expires_at)`
  - `idx_staff_sessions_staff_expiry`: `staff_sessions(staff_id, expires_at)`
  - `idx_staff_mfa_challenges_staff`: `staff_mfa_challenges(staff_id, expires_at)`
  - `idx_guest_order_access_order_expiry`: `guest_order_access(order_id, expires_at)`
  - `idx_coupon_redemptions_coupon_order`: `coupon_redemptions(coupon_id, order_id)`
- Bổ sung In-Memory TTL Cache cho Menu (`CatalogService` / `MenuController`) và Public Settings (`AccessService` / `SettingsController`) để tránh đánh trực tiếp vào DB trên mỗi lượt truy cập trang chủ và menu.
- Kiểm tra backend build và test: `npm --prefix Sources/apps/backend test`.

### Task 3: Rà soát & Tối ưu Bảo mật Backend/API (`worker-security`)
- Cập nhật `Sources/apps/backend/src/api.ts`:
  - Thêm Security Headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
  - Siết chặt CORS: Kiểm tra whitelist origin tin cậy hoặc cấu hình từ biến môi trường `ALLOWED_ORIGINS` khi bật `credentials: true`.
  - Giới hạn payload size: Middleware `express.json({ limit: '1mb' })` để phòng chống Denial-of-Service.
- Tạo `Sources/apps/backend/src/platform/http-exception.filter.ts`:
  - Bắt toàn bộ unhandled exceptions / database query errors.
  - Định dạng chuẩn phản hồi `{ error: { code, message }, meta: { requestId } }`.
  - Che giấu tuyệt đối stack trace và chi tiết câu lệnh SQL/cột bảng PostgreSQL trong môi trường production, chỉ log nội bộ kèm `X-Request-Id`.
- Cập nhật `Sources/PROJECT_MAP.md` với các điểm vào / module mới được bổ sung.
- Chạy toàn bộ test suite để đảm bảo không phát sinh regression.
