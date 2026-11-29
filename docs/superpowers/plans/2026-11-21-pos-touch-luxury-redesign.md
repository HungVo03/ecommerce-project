# POS Touch-First Swiss Luxury & Drink Customizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tái cấu trúc giao diện POS Bán Hàng Tại Quầy sang phong cách Swiss Modern Luxury và tích hợp Modal tùy biến đồ uống (Size, Đường, Đá, Topping, Ghi chú) chuyên sâu, kèm bộ phím tiền mặt nhanh.

**Architecture:** Tạo component `PosCustomizerModal.tsx` để xử lý việc cấu hình ly (Size/Variant, Tùy chọn đường/đá, Toppings phụ thu, Ghi chú, Qty); tái cấu trúc `pos-panel.tsx` với thanh Category Pills + Search bar, Product Touch-Cards có ảnh, bảng Đơn tại quầy có tính năng chỉnh sửa ly (✏️ Edit line), phím gõ tiền nhanh và banner ca tiền mặt tinh tế.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React icons, ModalPortal.

**Spec:** `docs/superpowers/specs/2026-11-21-pos-touch-luxury-redesign-design.md`

## Global Constraints

- Tuân thủ nghiêm ngặt bảng màu Swiss Modern Luxury: `swiss-dark` (#1A1410), `swiss-pine` (#1A2E26), `swiss-canvas` (#FBF9F5), `swiss-sand` (#E8E2D8), `swiss-border` (#E8E2D8).
- Không thay đổi contracts backend `/api/v1/menu`, `/api/v1/cart`, `/api/v1/quotes`, `/api/v1/orders`, `/api/v1/cash-shifts`.
- Toàn bộ Dialog/Modal phải bao bọc bằng `<ModalPortal>` để không bị lỗi z-index với Sidebar Backoffice.
- Tiền tệ hiển thị dạng VND có định dạng phân cách hàng nghìn (`toLocaleString('vi-VN') ₫`).

## Review Focus

1. **Khách hàng gọi nhiều tùy biến**: Đảm bảo Topping phụ thu cộng dồn chuẩn xác vào đơn giá ly và hiển thị đúng trong tóm tắt giỏ.
2. **Chỉnh sửa lại ly đã thêm (✏️ Edit)**: Khi bấm sửa một ly trong giỏ, Modal nạp lại đúng cấu hình cũ và thay thế đúng vị trí ly trong giỏ mà không bị nhân bản.
3. **Phím tiền nhanh (Fast Cash)**: Bấm các nút 50k, 100k, 200k, 500k, Tiền Đúng lập tức cập nhật ô tiền khách đưa và tính tiền thối lại theo thời gian thực.
4. **Không mở ca tiền mặt**: Khóa nút tạo đơn và hiển thị thẻ nhắc nhở nhẹ nhàng thay vì báo lỗi crash.
5. **Món hết hàng (Out of stock)**: Thẻ món hiển thị badge "Hết hàng" và vô hiệu hóa click an toàn.

---

### Task 1: Xây dựng Component `PosCustomizerModal.tsx`

**Files:**
- Create: `Sources/apps/storefront/app/backoffice/components/PosCustomizerModal.tsx`

**Interfaces:**
- Consumes:
  - `MenuItem`: `{ id: string; slug: string; name: string; fromPrice: number; available: boolean; imageUrl?: string | null; tasteDescription?: string | null }`
  - `Variant`: `{ id: string; name: string; price: number; available: boolean }`
  - `ModifierOption`: `{ id: string; name: string; surcharge: number; isDefault?: boolean; suspended?: boolean }`
  - `ModifierGroup`: `{ id: string; name: string; minSelections: number; maxSelections: number; options: ModifierOption[] }`
  - `Line`: `{ productId: string; variantId: string; name: string; variant: string; price: number; quantity: number; optionIds?: string[]; optionSummary?: string; note?: string }`
- Produces:
  - `PosCustomizerModal` React component nhận props:
    ```typescript
    interface PosCustomizerModalProps {
      isOpen: boolean;
      item: MenuItem | null;
      editingLineIndex: number | null;
      initialLine?: Line | null;
      onClose: () => void;
      onConfirm: (line: Line, editIndex: number | null) => void;
    }
    ```

- [ ] **Step 1: Viết Component `PosCustomizerModal.tsx`**
  - Tải chi tiết sản phẩm `/api/v1/menu/:slug` khi mở modal để lấy danh sách `variants` và `modifierGroups`.
  - Hỗ trợ chọn Size (Variants), Sugar (0%, 30%, 50%, 70%, 100%), Ice (0%, 50%, 100%, Đá riêng, Uống nóng), Toppings (đa chọn với phụ thu), Note, Số lượng (Qty).
  - Tự động nạp giá trị ban đầu nếu đang sửa một dòng (`initialLine`).
  - Nút "Thêm vào đơn" hoặc "Cập nhật ly" tính tổng tiền động theo thời gian thực.
- [ ] **Step 2: Kiểm tra kiểu dữ liệu TypeScript**
  - Chạy `tsc --noEmit` hoặc build check để đảm bảo không có lỗi type.

---

### Task 2: Tái Cấu Trúc Giao Diện & Nghiệp Vụ `PosPanel` trong `pos-panel.tsx`

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/pos-panel.tsx`

**Interfaces:**
- Consumes:
  - `PosCustomizerModal` từ `./components/PosCustomizerModal`
  - `/api/v1/menu?limit=100`, `/api/v1/cash-shifts?status=OPEN&limit=100`, `/api/v1/cart`, `/api/v1/quotes`, `/api/v1/orders`
- Produces:
  - Trải nghiệm POS Touch-First Swiss Modern Luxury toàn diện:
    1. Thẻ trạng thái ca tiền mặt (Shift Banner) cao cấp với nút Mở/Đóng ca.
    2. Thanh Tab danh mục dạng viên thuốc (Pill tabs) cuộn mượt mà + Ô tìm kiếm tức thì.
    3. Lưới sản phẩm Touch-Card kèm ảnh đại diện món, nốt hương vị, giá "Từ ...", badge trạng thái.
    4. Cột Đơn tại quầy chi tiết kèm nút ✏️ Sửa ly, nút 🗑️ Xóa ly, tăng giảm Qty.
    5. Bộ nút tiền mặt nhanh: `[Tiền Đúng]`, `[50k]`, `[100k]`, `[200k]`, `[500k]`.
    6. Khối hiển thị tiền thối lại (Soft Emerald).
    7. Giữ nguyên modal in nhiệt 80mm khi hoàn tất thanh toán.

- [ ] **Step 1: Cập nhật giao diện `pos-panel.tsx`**
  - Tích hợp `PosCustomizerModal` vào luồng chọn món (khi click vào card món thì mở modal thay vì auto-add).
  - Thêm tính năng sửa món (click nút ✏️ trên đơn hàng sẽ mở lại `PosCustomizerModal` với dữ liệu của dòng đó).
  - Thêm Category Tabs và Search Filter.
  - Thêm các nút tiền nhanh và tính tiền thối lại trực quan.
  - Thêm thẻ quản lý ca tiền mặt sang trọng.
- [ ] **Step 2: Kiểm tra chức năng và trạng thái**
  - Đảm bảo khi chưa mở ca, nút thanh toán được khóa an toàn kèm hướng dẫn mở ca.
  - Đảm bảo khi chọn món và tùy biến, đơn giá và tóm tắt hiển thị chuẩn xác.

---

### Task 3: Build & Kiểm Tra Tích Hợp Toàn Diện

**Files:**
- Test verification across `Sources/apps/storefront`

- [ ] **Step 1: Chạy kiểm tra TypeScript và Build**
  - Chạy lệnh kiểm tra type và build của ứng dụng Next.js storefront để xác minh không có lỗi compile.
- [ ] **Step 2: Cập nhật bản đồ dự án `Sources/PROJECT_MAP.md`**
  - Cập nhật thông tin module POS trong `Sources/PROJECT_MAP.md` phản ánh việc bổ sung `PosCustomizerModal.tsx`.
