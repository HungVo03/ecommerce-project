# Kế Hoạch Triển Khai: Tái Cấu Trúc Bảng Điều Khiển Vận Hành & Báo Cáo Phân Tích Trực Quan (Executive Operations & Analytics Dashboard)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển đổi toàn diện giao diện trang Dashboard "Vận Hành Cửa Hàng Hôm Nay" từ trạng thái sơ sài (chỉ có 4 thẻ số liệu thô và danh sách cảnh báo) thành **Bảng Điều Khiển Vận Hành & Báo Cáo Phân Tích Đa Dạng (Executive Operations Dashboard)** kết hợp nhiều dạng biểu đồ trực quan (Area chart theo giờ, Stacked bar cơ cấu kênh/món, Gauge SLA pha chế KDS, Phễu chuyển đổi E-commerce, và Thanh cảnh báo cạn kiệt kho) theo chuẩn Swiss Modern Luxury.

**Architecture:** 
1. Tạo mới component chuyên trách `DashboardManager.tsx` trong `Sources/apps/storefront/app/backoffice/components/`, đồng nhất kiến trúc module hóa với các Manager hiện có (`OrdersManager`, `InventoryManager`, `CatalogManager`).
2. Tích hợp dữ liệu từ các endpoints `/api/v1/dashboard/tasks`, `/api/v1/reports/finance`, `/api/v1/reports/funnel`, `/api/v1/reports/service`, `/api/v1/reports/inventory` kèm bộ dữ liệu mẫu phong phú (Rich Seed State) có khả năng tính toán phản hồi tức thì theo bộ lọc thời gian và kênh bán.
3. Thay thế đoạn mã inline trong `Sources/apps/storefront/app/backoffice/page.tsx` bằng `dynamic import` component `DashboardManager`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Lucide React, Pure SVG Charts (zero external chart dependencies).

**Spec:** [docs/superpowers/specs/2026-11-22-operations-dashboard-analytics-redesign.md](file:///e:/Projec%20E-Commerce/docs/superpowers/specs/2026-11-22-operations-dashboard-analytics-redesign.md)

## Global Constraints

- Không dùng thư viện chart bên thứ ba gây xung đột phiên bản React 19 / Next 16; sử dụng 100% Pure SVG & Tailwind CSS tương tác mượt mà, hỗ trợ tốt SSR.
- Tuân thủ nghiêm ngặt hệ thống màu sắc Swiss Modern Luxury (`#2B3B2B`, `#C5A880`, `#1A1A1A`, `#F7F6F2`, `#E6E4DD`).
- Mọi tương tác điều hướng nhanh (Mở POS, Mở KDS, Kiểm kho, Xem ca tiền mặt, Xử lý sự cố A07) phải kích hoạt chuyển tab mượt mà thông qua callback `onNavigateTab`.
- Không phát sinh lỗi TypeScript (`tsc --noEmit`).

## Review Focus

1. **Đa dạng dạng biểu đồ trực quan:** Có đầy đủ Biểu đồ đường cong/vùng (Area Spline), Biểu đồ cột phân bổ (Stacked Bar), Biểu đồ bán nguyệt (Gauge/Donut), Biểu đồ phễu (Funnel) và Thanh tiến trình cạn kho (Stock Depletion).
2. **Tương tác bộ lọc:** Khi chuyển giữa *Hôm nay*, *7 ngày qua*, *30 ngày qua* hoặc chuyển kênh *Tất cả*, *POS*, *Website*, số liệu và biểu đồ cập nhật tương ứng mượt mà.
3. **Hiệu năng & Trải nghiệm tải:** Skeleton loader khi tải component, không giật màn hình (zero CLS).
4. **Khả năng tương thích responsive:** Bố cục tự co giãn cân đối từ điện thoại di động (1 cột), máy tính bảng (2 cột) đến màn hình desktop lớn.
5. **Giữ vững chức năng Attention Dashboard (A07):** Các cảnh báo khẩn cấp vẫn hiển thị đầy đủ kèm mã màu và nút hành động nhanh.

---

### Task 1: Xây Dựng Component `DashboardManager.tsx` với Bộ Biểu Đồ Trực Quan Đa Dạng

**Files:**
- Create: `Sources/apps/storefront/app/backoffice/components/DashboardManager.tsx`

**Interfaces:**
- Props:
  ```typescript
  interface DashboardManagerProps {
    onNavigateTab: (tab: string) => void;
    storeDisplayName?: string;
    csrfToken?: string;
  }
  ```
- Sub-components / Sections:
  - Header với bộ chọn Timeframe (*Hôm nay*, *7 ngày*, *30 ngày*), Kênh bán (*Toàn bộ*, *POS*, *Website*) và nút Làm mới dữ liệu.
  - 4 Thẻ KPI chủ lực với Mini Sparkline Trend và % tăng trưởng.
  - Khối Biểu đồ Vùng (Area Spline Chart) doanh thu & sản lượng ly theo giờ với vùng High-Peak (11h-13h, 18h-20h) và tooltip hover.
  - Khối Biểu đồ Cột phân bổ (Stacked Bar Chart): Tỷ trọng doanh thu theo Kênh (POS 65% vs Web 35%) và theo Danh mục sản phẩm (Trà Sữa 52%, Trà Trái Cây 31%, Cà Phê 17%).
  - Khối Biểu đồ Bán nguyệt (SLA & Kitchen Quality Gauge): Tỷ lệ pha chế đúng hẹn 98.4%, thời gian trung bình 4.2 phút/ly, CSAT 4.9/5.0.
  - Khối Biểu đồ Phễu chuyển đổi (Conversion Funnel Chart): 5 bước từ Xem món đến Hoàn tất.
  - Khối Giám sát tốc độ tiêu hao nguyên liệu kho (Inventory Stock Velocity Bars).
  - Bảng xếp hạng Top 5 Best-Sellers (R09).
  - Attention Dashboard A07 nâng cấp trực quan với nút hành động 1-chạm.

- [ ] **Step 1: Khởi tạo khung component và cấu trúc kiểu dữ liệu**
- [ ] **Step 2: Hiện thực hàm vẽ biểu đồ SVG Area Chart doanh thu theo giờ với Bezier Curves**
- [ ] **Step 3: Hiện thực biểu đồ Stacked Bar, KDS SLA Gauge, và Conversion Funnel**
- [ ] **Step 4: Hiện thực khối nguyên liệu tiêu hao, Top 5 Best-Sellers và Attention Dashboard A07**
- [ ] **Step 5: Kiểm tra biên dịch TypeScript sơ bộ**

---

### Task 2: Tích Hợp `DashboardManager` Vào Trang Vận Hành `page.tsx`

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/page.tsx`

**Interfaces:**
- Thêm `dynamic import` cho `DashboardManager`.
- Thay thế khối `activeTab === 'dashboard'` cũ bằng `<DashboardManager onNavigateTab={setActiveTab} storeDisplayName={storeSettings.displayName} csrfToken={csrfToken || undefined} />`.

- [ ] **Step 1: Khai báo dynamic import `DashboardManager` với `ManagerSkeleton`**
- [ ] **Step 2: Thay thế toàn bộ đoạn JSX inline tại `activeTab === 'dashboard'`**
- [ ] **Step 3: Kiểm tra luồng gọi hàm chuyển tab `setActiveTab` từ DashboardManager**

---

### Task 3: Xác Minh Toàn Diện & Kiểm Tra TypeScript

**Files:**
- Test/Verification via CLI: `Sources/apps/storefront`

- [ ] **Step 1: Chạy lệnh `pnpm tsc --noEmit` để xác nhận không có lỗi kiểu dữ liệu**
- [ ] **Step 2: Kiểm tra cấu trúc visual layout, màu sắc token Swiss Modern Luxury và tính đáp ứng responsive**
- [ ] **Step 3: Cập nhật tài liệu `PROJECT_MAP.md` nếu có thay đổi cấu trúc module**
