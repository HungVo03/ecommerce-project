# Kế Hoạch Triển Khai: Tối Ưu Hóa & Tái Cấu Trúc Toàn Diện Phân Hệ Quản Trị CMS & Giao Diện Trang Chủ (Split Visual Builder)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển đổi toàn diện giao diện Quản Trị CMS & Đa Phương Tiện (`CmsMediaManager.tsx`) từ form nhập liệu thô chứa nhiều mã kỹ thuật nội bộ sang mô hình **Split Visual Builder 2 cột trực quan** (Shopify Theme Editor & Webflow mental model), loại bỏ 100% mã kỹ thuật `(M01)-(M11)`, hợp nhất nút bấm và tích hợp Canvas xem trước thời gian thực hỗ trợ Desktop/Mobile.

**Architecture:** Giữ nguyên 100% contracts API backend (`/api/v1/content/*`, `/api/v1/media/*`), kiểu dữ liệu `HomepageDraft`, `MediaAsset`, `HomeRevision` và các luồng nghiệp vụ. Tái cấu trúc toàn bộ tầng hiển thị trong `CmsMediaManager.tsx`:
1. Hợp nhất thanh Header & Status Strip.
2. Xây dựng bố cục Split View 2 cột (Cột trái: Accordion Section Inspector; Cột phải: Live Canvas Preview với switcher Desktop/Mobile).
3. Bổ sung modal Quick Media Picker 1-chạm để chọn ảnh từ thư viện đưa vào giao diện.
4. Tinh gọn 2 Tab Kho Đa Phương Tiện và Lịch Sử & Phục Hồi (Rollback).

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, Lucide React.

**Spec:** [docs/superpowers/specs/2026-11-22-cms-visual-builder-design.md](file:///e:/Projec%20E-Commerce/docs/superpowers/specs/2026-11-22-cms-visual-builder-design.md)

## Global Constraints

- Không thay đổi contracts API REST: `POST /api/v1/content/homepage/draft`, `POST /api/v1/content/homepage/publish`, `POST /api/v1/content/homepage/rollback`, `GET /api/v1/media/assets`, v.v.
- Không làm thay đổi cấu trúc dữ liệu `HomepageDraft` (`heroBanner`, `promoCollection`, `brandStory`).
- Loại bỏ hoàn toàn các mã kỹ thuật `(M01)` đến `(M11)`, `HERO_SPLIT`, `EYEBROW BADGE`, `STORY_QUOTE` trên toàn bộ giao diện người dùng.
- Mọi hình ảnh hiển thị phải có fallback an toàn, không bị vỡ layout khi ảnh chưa tải xong.
- Tuân thủ tiêu chuẩn tiếp cận WCAG 2.2 AA và ngôn ngữ thiết kế Swiss Modern Luxury.

## Review Focus

1. **Đồng bộ thời gian thực (Live Preview):** Khi gõ phím thay đổi tiêu đề hoặc đổi ảnh ở cột trái, khung Canvas bên phải phải cập nhật tức thì mà không bị trễ hay giật lag.
2. **Chuyển đổi thiết bị (Desktop ↔ Mobile):** Khung xem trước chuyển đổi mượt mà giữa tỷ lệ màn hình rộng máy tính và khung dọc điện thoại (390px) mà không tràn màn hình.
3. **Bộ chọn ảnh 1-chạm (Quick Media Picker):** Nhấp chọn ảnh từ thư viện sẽ tự động điền URL vào trường ảnh đang sửa mà không phải sao chép link thủ công.
4. **Không còn nút bấm trùng lặp:** Loại bỏ hoàn toàn thanh action bar phụ bên trong tab soạn thảo; toàn bộ nút Lưu nháp, Xem trước, Xuất bản đặt duy nhất ở Header.
5. **Độ tương thích TypeScript:** Toàn bộ component biên dịch sạch sẽ không có lỗi type.

---

### Task 1: Hợp nhất Thanh Tiêu Đề Tác Vụ (Unified Header) & Loại bỏ Mã Kỹ Thuật

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/CmsMediaManager.tsx:795-935`

**Interfaces:**
- Consumes: `draft: HomepageDraft`, `revisions: HomeRevision[]`, `mediaList: MediaAsset[]`
- Produces: Universal Header với các nút:
  - Chỉ báo trạng thái: `● Đang chạy Live: Bản v{draft.publishedVersion}` | `Đang sửa: Bản Nháp v{draft.draftVersion}`
  - Nút Xem trước toàn màn hình (`handleOpenPreview`)
  - Nút Lưu bản nháp (`handleSaveDraft`)
  - Nút Xuất bản trực tiếp (`handlePublishLive`)
  - 3 Tab điều hướng chính tinh giản: *Biên Tập Giao Diện*, *Kho Đa Phương Tiện ({count})*, *Lịch Sử & Phục Hồi ({count})*.

- [x] **Step 1: Viết lại cụm Header trên cùng**
  - Loại bỏ các chuỗi `CMS & Content Studio • M01 — M11 Triển khai chuẩn`, `(M05)`, `(M06)`, `(M07)`.
  - Thay bằng tiêu đề thanh lịch: `Quản Trị CMS & Giao Diện Trang Chủ` kèm mô tả súc tích.
  - Gom toàn bộ các nút tác vụ (Lưu Nháp, Xem Trước, Xuất Bản Live) vào 1 hàng duy nhất ở góc trên bên phải.
  - Thiết kế huy hiệu trạng thái mềm mại (Soft Tint Status Badges).
- [x] **Step 2: Tinh giản thanh 3 Tab điều hướng**
  - Tab 1: `Biên Tập Giao Diện` (kèm badge v{draft.draftVersion})
  - Tab 2: `Kho Đa Phương Tiện` (kèm số lượng ảnh)
  - Tab 3: `Lịch Sử & Phục Hồi` (kèm số lượng bản ghi)
- [x] **Step 3: Kiểm tra biên dịch TypeScript**
  Run: `cd "Sources/apps/storefront" && pnpm tsc --noEmit`

---

### Task 2: Xây dựng Cột Trái (Accordion Section Inspector) & Modal Chọn Ảnh Nhanh

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/CmsMediaManager.tsx`

**Interfaces:**
- State:
  - `activeSection: 'hero' | 'collection' | 'story'`
  - `mediaPickerTarget: { section: 'hero' | 'story' | 'item', itemId?: string } | null`
- Produces:
  - Khối 1: Banner Chính Đầu Trang (Hero Banner) - Form gọn gàng, có nút `[ Chọn từ Thư Viện 🖼️ ]`.
  - Khối 2: Bộ Sưu Tập Món Trà Nổi Bật (Featured Teas) - Quản lý món trà, thêm/sửa/xóa nhanh.
  - Khối 3: Câu Chuyện Di Sản & Thổ Nhưỡng (Brand Story) - Châm ngôn triết lý & mô tả.
  - Quick Media Picker Modal: popup lưới ảnh hiển thị danh sách ảnh sẵn có để nhấp chọn ngay lập tức.

- [x] **Step 1: Thêm state quản lý `activeSection` và `mediaPickerTarget`**
- [x] **Step 2: Viết giao diện Accordion 3 khối cho Cột Trái**
  - Xóa bỏ hoàn toàn thanh phụ duplicate (dòng 1239-1279 cũ).
  - Khối 1: Banner đầu trang với các trường tiếng Việt rõ ràng (*Lời tựa nhỏ*, *Tiêu đề nổi bật*, *Đoạn giới thiệu ngắn*, *Nút hành động*, *Đường dẫn đích*, *Hình ảnh nền*).
  - Khối 2: Bộ sưu tập món với danh sách thẻ món trực quan, nút thêm món trà mới.
  - Khối 3: Câu chuyện di sản với tiêu đề, trích dẫn châm ngôn và nội dung thuyết minh.
- [x] **Step 3: Triển khai Modal Chọn Ảnh Nhanh (Quick Media Picker Modal)**
  - Cho phép người dùng duyệt thư viện ảnh và bấm vào bất kỳ ảnh nào để tự động cập nhật URL vào trường tương ứng.
- [x] **Step 4: Kiểm tra biên dịch TypeScript**
  Run: `cd "Sources/apps/storefront" && pnpm tsc --noEmit`

---

### Task 3: Xây dựng Cột Phải (Live Responsive Preview Canvas)

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/CmsMediaManager.tsx`

**Interfaces:**
- State: `previewDevice: 'desktop' | 'mobile'`
- Produces: Khung Canvas mô phỏng giao diện Storefront thực tế:
  - Thanh công cụ phía trên Canvas: Bộ chuyển đổi chế độ xem `Máy Tính` (`Monitor`) / `Điện Thoại` (`Smartphone`), cùng nút `Mở toàn màn hình`.
  - Khung hình Canvas mô phỏng trung thực giao diện Storefront Swiss Luxury:
    - Mô phỏng thanh Navbar tối giản VÉRITÉ.
    - Hero Banner: Hiển thị đúng ảnh nền, lớp phủ gradient, Lời tựa nhỏ, Tiêu đề lớn sang trọng, Mô tả và nút bấm CTA.
    - Khối Món Trà Nổi Bật: Hiển thị lưới sản phẩm với ảnh, tag, tên món và giá tiền.
    - Khối Brand Story: Hiển thị thẻ di sản xanh thông Swiss Pine với châm ngôn in nghiêng.
  - Tự động co giãn theo tỷ lệ Desktop (full width) hoặc Mobile (khung 390px bo tròn viền điện thoại tinh xảo).

- [x] **Step 1: Thêm state `previewDevice` và component Header của Canvas**
- [x] **Step 2: Dựng Canvas mô phỏng Storefront cập nhật thời gian thực**
  - Liên kết trực tiếp với dữ liệu `draft.heroBanner`, `draft.promoCollection`, `draft.brandStory`.
  - Áp dụng các class CSS chuẩn Swiss Luxury (`font-serif`, `bg-swiss-dark`, `bg-swiss-pine`, v.v.).
- [x] **Step 3: Hỗ trợ chuyển đổi mượt mà giữa chế độ Desktop và Mobile**
- [x] **Step 4: Kiểm tra biên dịch TypeScript**
  Run: `cd "Sources/apps/storefront" && pnpm tsc --noEmit`

---

### Task 4: Tinh Chỉnh & Làm Sạch 2 Tab Còn Lại (Kho Media & Lịch Sử Rollback)

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/CmsMediaManager.tsx`

**Interfaces:**
- Tinh chỉnh Tab Kho Đa Phương Tiện (xóa mã M01-M03, làm đẹp thanh tìm kiếm và bộ lọc trạng thái).
- Tinh chỉnh Tab Lịch Sử & Rollback (xóa mã M08-M10, làm nổi bật bản đang chạy Live, nút khôi phục rõ ràng).

- [x] **Step 1: Loại bỏ toàn bộ mã test trong Tab Kho Đa Phương Tiện**
  - Đổi các nút như `Tải Ảnh Lên (M01)` thành `Tải Ảnh Mới`.
  - Nâng cấp giao diện thẻ ảnh dạng lưới và danh sách.
- [x] **Step 2: Loại bỏ toàn bộ mã test trong Tab Lịch Sử & Rollback**
  - Đổi `Rollback (M10)` thành `Khôi Phục Phiên Bản`.
  - Làm đẹp bảng lịch sử phiên bản bất biến.
- [x] **Step 3: Kiểm tra biên dịch TypeScript**
  Run: `cd "Sources/apps/storefront" && pnpm tsc --noEmit`

---

### Task 5: Xác Minh Tổng Thể, Kiểm Thử & Hoàn Tất

**Files:**
- Check: `Sources/apps/storefront/app/backoffice/components/CmsMediaManager.tsx`
- Update: `Sources/PROJECT_MAP.md` (nếu cần ghi nhận thay đổi giao diện)

- [x] **Step 1: Chạy kiểm tra toàn bộ TypeScript của dự án storefront**
  Run: `cd "Sources/apps/storefront" && pnpm tsc --noEmit`
- [x] **Step 2: Xác minh không còn sót mã kỹ thuật `(Mxx)` nào trên giao diện**
- [x] **Step 3: Báo cáo kết quả và tài liệu liên quan cho người dùng**
