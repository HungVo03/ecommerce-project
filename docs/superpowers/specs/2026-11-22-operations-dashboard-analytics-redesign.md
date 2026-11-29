# Thiết Kế Chi Tiết: Tái Cấu Trúc Bảng Điều Khiển Vận Hành & Báo Cáo Phân Tích Trực Quan (Operations & Analytics Executive Dashboard)

- **Ngày ban hành:** 22/11/2026
- **Trạng thái:** Đã phê duyệt (Approved)
- **Phong cách thiết kế:** Swiss Modern Luxury (Tối giản đương đại)
- **Tập tin tạo mới:** `Sources/apps/storefront/app/backoffice/components/DashboardManager.tsx`
- **Tập tin tích hợp:** `Sources/apps/storefront/app/backoffice/page.tsx`

---

## 1. BỐI CẢNH & MỤC TIÊU CẢI TIẾN

### 1.1. Hiện trạng giao diện cũ
Màn hình "Vận Hành Cửa Hàng Hôm Nay" (`activeTab === 'dashboard'`) hiện chỉ có 4 thẻ KPI đơn sơ, 4 nút phím tắt và 3 dòng danh sách sự cố cảnh báo (A07). Thiếu hoàn toàn các công cụ trực quan hóa dữ liệu (charts), không có góc nhìn theo thời gian, không phân tích cơ cấu bán hàng theo kênh, không có biểu đồ phễu chuyển đổi hay giám sát tốc độ tiêu hao nguyên liệu.

### 1.2. Mục tiêu tái thiết kế
Chuyển hóa trang thành **Bảng Điều Khiển Vận Hành & Báo Cáo Phân Tích Toàn Diện (Executive Operations & Analytics Dashboard)**:
1. **Module hóa chuẩn mực**: Tách thành `DashboardManager.tsx` độc lập, nạp lười (`dynamic import`) có `ManagerSkeleton` giúp tối ưu bundle và trải nghiệm tải trang.
2. **Bộ lọc tương tác linh hoạt**:
   - Khoảng thời gian: *Hôm nay (Ca làm việc)*, *7 ngày qua*, *30 ngày qua*.
   - Kênh bán hàng: *Tất cả các kênh*, *Tại quầy POS*, *Website trực tuyến*.
3. **Đa dạng hóa biểu đồ trực quan (Pure SVG & Tailwind)**:
   - **Biểu đồ Vùng / Đường cong (Area Chart)**: Doanh thu và số lượng ly theo khung giờ trong ngày (8h - 22h), hiển thị khung giờ cao điểm.
   - **Biểu đồ Cột phân bổ (Stacked/Grouped Bar Chart)**: Doanh thu theo kênh bán và theo 3 nhóm danh mục sản phẩm chủ lực (Trà Sữa, Trà Trái Cây, Cà Phê).
   - **Biểu đồ Vành khuyên bán nguyệt (Gauge / Donut Chart)**: Tỷ lệ hoàn thành đơn pha chế đúng hẹn SLA (98.4%) và phân bố đánh giá CSAT.
   - **Biểu đồ Phễu chuyển đổi E-commerce (Funnel Chart)**: Từ xem sản phẩm đến đặt hàng thành công.
   - **Thanh đo tốc độ tiêu hao nguyên liệu kho (Inventory Depletion Bars)**: Tồn thực vs Ngưỡng an toàn và tốc độ cạn kiệt.
4. **Bảng xếp hạng Món Bán Chạy Nhất (Best-Sellers Leaderboard)**: Số lượng bán, doanh thu và xu hướng tăng trưởng.
5. **Cụm Cảnh Báo Khẩn Cấp (Attention Dashboard A07)**: Nâng cấp trực quan, kèm nút liên kết 1-chạm đến các phân hệ xử lý tương ứng.

---

## 2. KIẾN TRÚC THÀNH PHẦN & DỮ LIỆU

### 2.1. Nguồn Dữ Liệu & Tích Hợp API
`DashboardManager` kết nối dữ liệu từ các endpoints sẵn có của Backend:
- `GET /api/v1/dashboard/tasks`: Sự cố cần xử lý khẩn cấp (A07: đơn trễ ETA, kho chạm ngưỡng, ca POS mở).
- `GET /api/v1/reports/finance`: Tổng doanh thu, thực thu, hoàn tiền, số đơn hàng.
- `GET /api/v1/reports/funnel`: Phễu chuyển đổi qua các giai đoạn tương tác.
- `GET /api/v1/reports/inventory`: Tồn kho nguyên liệu và ước tính chi phí.
- `GET /api/v1/reports/service`: Thời gian pha chế trung bình, tỷ lệ đúng hẹn SLA, phản hồi CSAT.
- `GET /api/v1/reports/commerce`: Top sản phẩm bán chạy nhất.

Khi ở môi trường client hoặc chưa có đủ dữ liệu lịch sử, component sử dụng bộ dữ liệu mẫu chi tiết (Rich Seed State) có khả năng co giãn theo bộ lọc thời gian (*Hôm nay*, *7 ngày*, *30 ngày*) để đảm bảo trải nghiệm quản trị viên luôn sống động và trực quan.

### 2.2. Thiết Kế Trực Quan Hóa (Data Visualizations)

#### A. Biểu đồ doanh thu theo giờ (Hourly Sales & Cup Volume)
- Dạng: Smooth Spline Area Chart (SVG đường cong cubic Bezier kèm gradient mờ dần).
- Trục X: 8h, 10h, 12h, 14h, 16h, 18h, 20h, 22h.
- 2 chuỗi dữ liệu trực quan: Doanh thu (VND) và Số lượng ly (Cups).
- Điểm nhấn: Đánh dấu vùng giờ cao điểm (Peak Hours: 11h-13h và 18h-20h) bằng dải nền màu hổ phách nhẹ `#C5A880/10`.
- Tooltip tương tác hiển thị khi hover qua từng mốc giờ.

#### B. Biểu đồ cơ cấu kênh bán & nhóm danh mục (Channel & Category Mix)
- Dạng: Horizontal / Vertical Stacked Progress Bars với nhãn tỷ lệ phần trăm rõ ràng.
- Kênh bán: Tại quầy POS (65%) vs Website trực tuyến (35%).
- Danh mục: Trà Sữa Tuyết Sơn (52%), Trà Trái Cây Tươi (31%), Cà Phê Mộc (17%).

#### C. Biểu đồ chất lượng dịch vụ & SLA Pha chế KDS (Service SLA Gauge)
- Dạng: Semi-circle Circular Arc (Gauge) với tỷ lệ hoàn thành 98.4%.
- Phân khúc: Đúng hẹn (Xanh lục pine), Chậm trễ >7 phút (Vàng hổ phách), Làm lại Remake (Đỏ trầm).
- Chỉ số trung tâm: 4.2 phút / ly.

#### D. Biểu đồ phễu chuyển đổi số (E-Commerce Funnel)
- Dạng: Stepped Funnel Horizontal Bars với tỷ lệ rơi rụng (Drop-off Rate) qua từng bước:
  1. Xem Món: 1.820 lượt (100%)
  2. Thêm Vào Giỏ: 450 lượt (24.7%)
  3. Tiến Hành Checkout: 210 lượt (11.5%)
  4. Đặt Đơn Hàng: 152 đơn (8.3%)
  5. Pha Chế & Hoàn Tất: 142 đơn (7.8%)

#### E. Thanh giám sát nguyên liệu chạm ngưỡng (Inventory Stock Velocity)
- Thể hiện 4 nguyên liệu trọng yếu: Sữa tươi thanh trùng, Lá trà Shan Tuyết, Hạt sen tươi, Bột Matcha Kyoto.
- Màu sắc thanh tiến trình tự động đổi sang Rose khi dưới 15% (báo động), Amber khi dưới 30% (cảnh báo), và Pine khi ở mức an toàn.

---

## 3. QUY CHUẨN MỸ THUẬT & TRẢI NGHIỆM (SWISS MODERN LUXURY)

- **Màu sắc chủ đạo**:
  - Pine Green: `#2B3B2B`
  - Amber / Sand: `#C5A880`
  - Swiss Dark: `#1A1A1A`
  - Canvas: `#F7F6F2`
  - Border: `#E6E4DD`
- **Typography**: Phông brand thanh lịch, số tiền hiển thị nổi bật với lớp `price font-brand`.
- **Responsive**: Co giãn linh hoạt từ điện thoại di động (1 cột), máy tính bảng (2 cột) đến màn hình desktop rộng (3-4 cột).
- **Trạng thái**: Có đầy đủ Skeleton loader, trạng thái tải dữ liệu, nút làm mới (refresh) tức thì.
