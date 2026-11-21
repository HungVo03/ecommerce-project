# Backoffice Settings Studio & Multi-Group Customizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nâng cấp hệ thống cấu hình cài đặt Backoffice thành trung tâm tùy biến đa nhóm chi tiết cao (Cửa hàng, Vận hành, Nhận diện thương hiệu, Giao vận, SEO, Thanh toán & Trợ lý Gemini AI), cho phép thao tác trực quan trên giao diện web và hỗ trợ AI sinh cấu hình tự động.

**Architecture:** Mở rộng cột `custom_config jsonb` trong bảng `store_settings`, cập nhật API NestJS `settings.controller.ts` & `access.service.ts` để đọc/ghi cấu hình đa nhóm bảo đảm an toàn concurrency; thêm API NestJS `ai.controller.ts` hỗ trợ Gemini AI sinh gợi ý cấu hình thương hiệu/SEO/banner; thiết kế lại tab Cài đặt trong Backoffice Next.js thành Swiss Luxury Settings Studio với 6 nhóm cấu hình trực quan, phản hồi thời gian thực và trợ lý AI thông minh.

**Tech Stack:** NestJS, TypeScript, PostgreSQL (pg, jsonb), Next.js 15 (React 19), Tailwind CSS, Lucide Icons, `@google/genai` (Gemini 3.8 Flash).

**Spec:** [Doc final/Proposal_v2.0_Chuan.md](../../../Doc%20final/Proposal_v2.0_Chuan.md), [Sources/CODE_RULES.md](../../../Sources/CODE_RULES.md), [Sources/PROJECT_MAP.md](../../../Sources/PROJECT_MAP.md).

## Global Constraints

- Không làm phá vỡ hợp đồng kiểm thử tích hợp hiện có (`integration-a01.mjs`).
- Concurrency control: Luôn kiểm tra `expectedVersion` và tăng `version` khi ghi.
- Bảo đảm phân quyền: Yêu cầu quyền `settings.read` khi đọc và `settings.write` + CSRF khi ghi.
- Giao diện tuân thủ phong cách Swiss Modern Luxury (màu sắc, viền, font chữ, badge, chuyển tab mượt mà).
- Dùng SDK chuẩn `@google/genai` với model `gemini-3.8-flash` cho tính năng AI, có cơ chế graceful fallback nếu API key chưa cấu hình.

## Review Focus

- Lưu và đọc cấu hình không làm mất dữ liệu các trường lõi (`displayName`, `hours`, `deliveryFeeVnd`, v.v.).
- Concurrency Conflict (HTTP 409) xử lý chuẩn mực khi 2 phiên cùng lưu.
- Hỗ trợ dữ liệu `customConfig` rỗng hoặc đầy đủ mà không bị lỗi runtime (defensive property access).
- Trợ lý AI gợi ý sinh cấu hình trả về định dạng JSON hợp lệ, tự động cập nhật vào form mà không ghi đè dữ liệu quan trọng ngoài ý muốn.
- Giao diện hiển thị đầy đủ 6 nhóm chức năng, hỗ trợ thao tác mượt mà trên desktop và tablet.

---

### Task 1: Mở rộng Schema Cơ sở Dữ liệu & Module Access (Backend)

**Files:**
- Modify: `Sources/database/003-store-settings.sql`
- Modify: `Sources/apps/backend/src/modules/access/settings.controller.ts`
- Modify: `Sources/apps/backend/src/modules/access/access.service.ts`
- Modify: `Sources/apps/backend/src/modules/access/access.repository.ts`

- [x] **Step 1.1**: Cập nhật file `003-store-settings.sql` thêm cột `custom_config jsonb NOT NULL DEFAULT '{}'`.
- [x] **Step 1.2**: Mở rộng interface `StoreSettingsInput` và `StoreSettings` trong `access.service.ts` để hỗ trợ trường tùy chọn `customConfig?: Record<string, any>`.
- [x] **Step 1.3**: Cập nhật hàm `readStoreSettings` và `saveStoreSettings` trong `access.service.ts` và `access.repository.ts` để đọc và ghi trường `custom_config`.
- [x] **Step 1.4**: Cập nhật `settings.controller.ts` cho phép trường `customConfig` hợp lệ trong PUT body mà không phá vỡ logic kiểm tra các trường cũ.
- [x] **Step 1.5**: Chạy kiểm tra TypeScript build cho backend `apps/backend` để xác nhận không có lỗi cú pháp hay kiểu dữ liệu.

---

### Task 2: Bổ sung API Trợ lý Gemini AI Gợi ý Cấu hình (Backend)

**Files:**
- Modify: `Sources/apps/backend/src/modules/ai/ai.service.ts`
- Modify: `Sources/apps/backend/src/modules/ai/ai.controller.ts`

- [x] **Step 2.1**: Trong `ai.service.ts`, thêm phương thức `generateSettingsDraft(prompt: string, currentSettings?: any)` sử dụng model `gemini-3.8-flash` qua `@google/genai` với system instruction tạo đề xuất cấu hình (Slogan, Banner text, Accent color, SEO Meta Title/Description, Policy note) kèm fallback thông minh nếu không có kết nối internet/API key.
- [x] **Step 2.2**: Trong `ai.controller.ts`, thêm endpoint `POST /api/v1/ai/generate-settings-draft` kết nối với `AiService`.
- [x] **Step 2.3**: Build và kiểm tra đơn vị API AI service.

---

### Task 3: Nâng cấp Giao diện Backoffice Settings Studio Đa Nhóm (Frontend)

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/page.tsx`

- [x] **Step 3.1**: Định nghĩa cấu trúc state cho `storeSettings` mở rộng bao gồm 6 nhóm: General, Delivery, Branding, Gemini AI, SEO, Payment & Policies.
- [x] **Step 3.2**: Thiết kế thanh chuyển nhóm cấu hình (Settings Sub-tabs) phong cách Swiss Luxury với các icon trực quan (Store, Truck, Palette, Sparkles, Globe, CreditCard).
- [x] **Step 3.3**: Xây dựng form nhập liệu chi tiết cho từng nhóm:
  - *Nhóm 1 - Cửa hàng & Lịch hoạt động*: Giờ mở/đóng từng ngày T2-CN, địa chỉ, hotline, email, giới hạn đơn quá tải.
  - *Nhóm 2 - Giao hàng & Fulfillment*: Bán kính, phí ship, ngưỡng freeship, thời gian chuẩn bị ước tính, công tắc nhận tại quầy/giao hàng.
  - *Nhóm 3 - Nhận diện thương hiệu (Branding)*: Slogan, banner thông báo đầu trang (bật/tắt, text, link), bộ chọn màu accent (Swiss Pine, Gold Amber, Charcoal).
  - *Nhóm 4 - Cấu hình Gemini AI*: Chọn model, công tắc bật/tắt Sommelier & CSKH, chỉnh tone giọng, system instruction và **Thanh công cụ "✨ Gemini AI Tự Động Gợi Ý Cấu Hình"**.
  - *Nhóm 5 - SEO & Mạng xã hội*: Meta Title, Description, Keywords, OG Image, link mạng xã hội (Facebook, Instagram, TikTok).
  - *Nhóm 6 - Thanh toán & Chính sách*: Tùy chọn COD, Chuyển khoản QR ngân hàng (Số TK, Ngân hàng, Chủ TK), tóm tắt chính sách đổi trả.
- [x] **Step 3.4**: Kết nối hàm gọi API `PUT /api/v1/settings/store` với payload đầy đủ gồm cả thông tin cơ bản và `customConfig`, xử lý optimistic concurrency và hiển thị toast/alert thông báo.
- [x] **Step 3.5**: Kết nối nút gọi Gemini AI trong Settings để gọi `POST /api/v1/ai/generate-settings-draft` và tự động cập nhật các trường được gợi ý lên form.

---

### Task 4: Kiểm thử, Xác minh & Cập nhật Bản đồ Dự án

**Files:**
- Verify: Chạy build Backend (`pnpm run build` hoặc `tsc -p tsconfig.json`).
- Verify: Chạy build Frontend (`pnpm run build` trong `apps/storefront`).
- Modify: `Sources/PROJECT_MAP.md` cập nhật chi tiết tính năng Settings Studio & Gemini AI Settings.

- [x] **Step 4.1**: Chạy kiểm thử TypeScript của backend và kiểm tra tính tương thích.
- [x] **Step 4.2**: Chạy kiểm thử Next.js lint/build của storefront để xác nhận không có lỗi UI.
- [x] **Step 4.3**: Cập nhật tài liệu `Sources/PROJECT_MAP.md` phản ánh các chức năng mới.
