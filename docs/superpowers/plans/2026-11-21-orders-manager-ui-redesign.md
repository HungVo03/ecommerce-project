# Orders Manager UI/UX Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tái cấu trúc và thiết kế lại giao diện Quản Lý & Điều Phối Đơn Hàng (`OrdersManager.tsx`) theo chuẩn Swiss Modern Luxury, loại bỏ hoàn toàn cảm giác rối mắt, gộp từ 9 cột xuống 5 cột tinh gọn, thay thế các khối badge đen/cam chói bằng Soft Tint Badges và bổ sung thanh chỉ số Mini Metric Strip.

**Architecture:** Giữ nguyên 100% logic trạng thái, API REST (`/api/v1/orders/*`, `/api/v1/fulfillments/*`) và modal portals. Tái cấu trúc lớp trình bày (Presentational Layer) của `OrdersManager.tsx` bằng Tailwind v4 và Lucide icons: tách thanh metric nhanh, tối ưu hóa tab/search bar, và gộp các cột bảng dữ liệu thành 5 cột mạch lạc với Soft Tint Pills.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, Lucide React.

**Spec:** [docs/superpowers/specs/2026-11-21-orders-manager-ui-redesign-design.md](file:///e:/Projec%20E-Commerce/docs/superpowers/specs/2026-11-21-orders-manager-ui-redesign-design.md)

## Global Constraints

- Không thay đổi hoặc làm sai lệch contracts/types của `OrderItem`, `OrderUnit`, `OrderStatusTab`, `OrderChannelFilter`.
- Không thay đổi logic gọi API `handleHandoff`, `handleCompleteDelivery`, `handleCancelOrder`, `handleCancelUnit`, `fetchOrders`.
- Đảm bảo tuân thủ tiêu chuẩn tiếp cận thị giác WCAG 2.2 AA (độ tương phản văn bản tối thiểu 4.5:1).
- Mọi con số tiền tệ VND phải sử dụng CSS class `tabular-nums` và `toLocaleString('vi-VN')`.

## Review Focus

1. **Bộ lọc trạng thái & Kênh kết hợp:** Khi chọn tab 'PREPARING' và lọc kênh 'POS', bảng phải lọc chính xác không bị sót đơn.
2. **Hiển thị Soft Tint Badges trên mọi trạng thái:** Đảm bảo đủ các case `QUEUED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED` đều có màu sắc nhã nhặn, không còn bất kỳ badge đen kịt nào.
3. **Thao tác nhanh bàn giao (F05):** Hàng có trạng thái `READY` hiển thị nút Bàn Giao cân đối, không làm vỡ chiều cao hàng so với các hàng khác.
4. **Trực quan trên màn hình nhỏ/vừa (Responsive):** Bảng cuộn ngang mượt mà trên tablet/laptop mà không bị co cụm chữ.
5. **Modal Chi Tiết & Hủy Đơn:** Giữ nguyên khả năng hủy từng ly (O10) và in phiếu hóa đơn mô phỏng.

---

### Task 1: Định nghĩa hệ thống Soft Tint Badges & Thẻ Trạng Thái Vận Hành

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/OrdersManager.tsx:770-800`

**Interfaces:**
- Consumes: `OrderItem['prepStatus']`, `OrderItem['fulfillmentStatus']`, `OrderItem['paymentStatus']`
- Produces: `renderOperationalStatusBadge(ord: OrderItem) -> JSX.Element`, `renderPaymentStatusBadge(status: string) -> JSX.Element`

- [ ] **Step 1: Viết hàm `renderOperationalStatusBadge` và `renderPaymentStatusBadge` với Soft Tint Pills**
  - Chuyển `renderStatusBadge` và `renderPaymentBadge` cũ sang định dạng Soft Tint:
    - Nền pastel mờ (`bg-emerald-50 text-emerald-800 border-emerald-200/60`, `bg-amber-50 text-amber-900 border-amber-200/60`, `bg-sky-50 text-sky-800 border-sky-200/60`, `bg-rose-50 text-rose-800 border-rose-200/60`).
    - Thêm chấm tròn trạng thái tinh xảo (`w-1.5 h-1.5 rounded-full`) có hiệu ứng pulse nhẹ cho trạng thái `PREPARING`.
- [ ] **Step 2: Kiểm tra biên dịch component qua TypeScript check**
  Run: `cd Sources/apps/storefront && pnpm tsc --noEmit`
  Expected: Không có lỗi TypeScript.

---

### Task 2: Thêm Mini Metric Strip (4 Thẻ Chỉ Số Nhanh Đầu Trang)

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/OrdersManager.tsx:800-840`

**Interfaces:**
- Consumes: `orders: OrderItem[]`, `tabCounts`
- Produces: 4 metric summary cards hiển thị:
  1. *Tổng Đơn Trong Ngày* (`ShoppingBag`)
  2. *Đang Pha Chế Tại Quầy/Bếp* (`Coffee`)
  3. *Sẵn Sàng Bàn Giao* (`Sparkles` - nổi bật nhẹ màu hổ phách/amber)
  4. *Đã Hoàn Tất Giao* (`CheckCircle2`)

- [ ] **Step 1: Tính toán các chỉ số thống kê mở rộng trong `useMemo`**
  - Tính số đơn sẵn sàng, số đơn đang pha, số đơn hoàn tất, và tổng doanh thu đã thanh toán hôm nay.
- [ ] **Step 2: Triển khai giao diện Mini Metric Strip dạng Grid 2x2 trên mobile và 4 cột trên desktop**
  - Đặt ngay bên dưới tiêu đề trang, áp dụng thẻ nền trắng, bo góc `rounded-2xl`, viền mỏng `border-swiss-border`, typography sang trọng.
- [ ] **Step 3: Kiểm tra hiển thị và kiểm tra TypeScript**
  Run: `cd Sources/apps/storefront && pnpm tsc --noEmit`
  Expected: PASS

---

### Task 3: Tái thiết kế Thanh Bộ Lọc Tab & Tìm Kiếm / Lọc Kênh

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/OrdersManager.tsx:830-908`

**Interfaces:**
- Consumes: `statusTab`, `setStatusTab`, `searchQuery`, `setSearchQuery`, `channelFilter`, `setChannelFilter`, `tabCounts`
- Produces: Clean segmented tab bar + unified search and channel control

- [ ] **Step 1: Tối ưu thanh Tab trạng thái**
  - Thiết kế tab dạng thanh trượt nhẹ nhàng, pill đếm số đơn nhỏ gọn với nền màu ngà `bg-swiss-sand` chữ xám `text-swiss-secondary`, khi active thì nền trắng viền mỏng nổi khối `shadow-xs`.
- [ ] **Step 2: Tinh chỉnh Search Input & Segmented Channel Filter**
  - Ô tìm kiếm tích hợp icon Search xám nhạt, nút X xóa nhanh khi có text, bo góc `rounded-2xl`.
  - Bộ lọc Kênh chuyển thành Segmented Switch thanh lịch với 3 nút `Tất Cả` | `Website` | `POS Tại Quầy`.
- [ ] **Step 3: Kiểm tra biên dịch**
  Run: `cd Sources/apps/storefront && pnpm tsc --noEmit`
  Expected: PASS

---

### Task 4: Tái cấu trúc Bảng Đơn Hàng 5 Cột Tinh Gọn (5-Column Streamlined Table)

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/OrdersManager.tsx:910-1075`

**Interfaces:**
- Consumes: `filteredOrders: OrderItem[]`, `handleHandoff`, `handleCompleteDelivery`, `handleOpenDetail`, `openCancelOrderModal`
- Produces: 5-column table:
  1. `Đơn Hàng & Kênh` (Mã đơn `#VRT-xxxx`, tag kênh mỏng, thời gian đặt, số ly)
  2. `Khách Hàng` (Tên khách in đậm nhẹ, SĐT mono)
  3. `Giá Trị & Thanh Toán` (Tổng tiền `tabular-nums`, pill thanh toán mềm)
  4. `Tiến Độ Vận Hành` (Pha chế & Giao nhận gộp thành 1 cột Soft Tint Badge)
  5. `Thao Tác` (Hàng nút 34px đồng đều, nút Bàn Giao bo cong nhẹ, nút Chi Tiết, nút Hủy đơn)

- [ ] **Step 1: Viết lại thẻ `<thead>` với 5 tiêu đề cột rõ ràng**
  - `MÃ ĐƠN & KÊNH` · `KHÁCH HÀNG` · `TỔNG TIỀN & THANH TOÁN` · `TIẾN ĐỘ VẬN HÀNH` · `THAO TÁC` (căn phải).
- [ ] **Step 2: Viết lại cấu trúc từng hàng `<tr>`**
  - Gộp thông tin mã đơn + kênh + giờ + số lượng ly thành khối thông tin trực quan ở Cột 1.
  - Cột 3 hiển thị giá tiền font bán đậm `font-brand text-sm` và pill thanh toán mềm.
  - Cột 4 hiển thị Soft Tint Badge chỉ rõ tiến trình hiện tại.
  - Cột 5 chuẩn hóa nút `Bàn Giao (F05)` màu xanh ngọc thanh lịch, nút `Chi Tiết` viền xám tinh tế, nút `Hủy` icon gọn gàng hover cảnh báo.
- [ ] **Step 3: Kiểm tra trạng thái trống (Empty State)**
  - Hiển thị thông báo thân thiện khi không có đơn khớp bộ lọc.
- [ ] **Step 4: Kiểm tra biên dịch**
  Run: `cd Sources/apps/storefront && pnpm tsc --noEmit`
  Expected: PASS

---

### Task 5: Tinh chỉnh Modal Chi Tiết, Modal Hủy Đơn & Modal In Hóa Đơn

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/OrdersManager.tsx:1076-1508`

**Interfaces:**
- Consumes: `selectedOrder`, `cancelModalState`, `receiptOrder`
- Produces: Polished modals matching the Swiss Luxury aesthetic

- [ ] **Step 1: Cập nhật Modal Chi Tiết Đơn Hàng**
  - Thay các badge đen kịt trong bảng tóm tắt và danh sách ly bằng Soft Tint Badges.
  - Tối ưu khoảng cách phân tách giữa thông tin khách hàng và thông tin thanh toán.
- [ ] **Step 2: Cập nhật Modal Xác Nhận Hủy Đơn (O10)**
  - Tinh chỉnh thông báo hoàn tiền, ô nhập lý do hủy bắt buộc.
- [ ] **Step 3: Cập nhật Modal In Phiếu Hóa Đơn**
  - Đảm bảo font chữ in biên lai rõ ràng, phân dòng đứt nét thanh mảnh.
- [ ] **Step 4: Kiểm tra biên dịch**
  Run: `cd Sources/apps/storefront && pnpm tsc --noEmit`
  Expected: PASS

---

### Task 6: Kiểm Thử Toàn Diện & Build Xác Minh Next.js

**Files:**
- Verify: `Sources/apps/storefront/app/backoffice/components/OrdersManager.tsx`

- [ ] **Step 1: Chạy build Next.js storefront để xác minh toàn bộ codebase**
  Run: `cd Sources/apps/storefront && pnpm build` (hoặc `npm run build`)
  Expected: Build thành công không có lỗi syntax, lint hay TypeScript error.
- [ ] **Step 2: Kiểm tra đối chiếu với yêu cầu của người dùng**
  - Xác nhận trang không còn bị rối mắt, bảng thoáng đãng, các khối màu đen đặc biến mất hoàn toàn.
