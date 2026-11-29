# Thiết Kế Chi Tiết: Tái Cấu Trúc POS Bán Hàng Tại Quầy & Tùy Biến Đồ Uống Chuyên Sâu (Touch-First Swiss Luxury)

- **Ngày lập:** 21/11/2026
- **Phân hệ:** Backoffice · POS Thu Ngân Tại Quầy (`pos-panel.tsx`, mã nghiệm thu P06, P10–P12)
- **Phong cách thiết kế:** Swiss Modern Luxury (Tối giản đương đại, chuẩn cảm ứng Touch-First, màu sắc nhã nhặn, chuẩn WCAG 2.2 AA)
- **Phương án đã chọn:** Phương án 1 – POS Touch-First Swiss Luxury + Modal Tùy Biến Chuyên Sâu (PosCustomizerModal)

---

## 1. Bối Cảnh & Động Cơ (Intent & Why)

Màn hình **POS Thu Ngân Bán Hàng Tại Quầy** hiện tại đang gặp 2 bất cập nghiêm trọng đối với nghiệp vụ thực tế của thu ngân và barista:
1. **Hoàn toàn không cho tùy chỉnh đồ uống khi chọn món**:
   - Khi thu ngân chạm vào một món (VD: Bạch Trà Nhài Tuyết Sơn), hàm `add(item)` âm thầm chọn biến thể đầu tiên và tùy chọn mặc định rồi đẩy ngay vào giỏ.
   - Thu ngân không thể chọn Size (M / L), mức Đường (0%, 30%, 50%, 70%, 100%), mức Đá (0%, 50%, 100%, Nóng, Đá riêng), không thể thêm Topping theo yêu cầu của khách, và không thể ghi chú cho quầy bar (ít ngọt, ly mang đi...).
2. **Giao diện thô sơ, thiếu năng lực vận hành cao điểm**:
   - Thẻ món chỉ là các ô chữ nhật trắng viền mỏng không có hình ảnh minh họa sản phẩm (`imageUrl`), không có phân loại danh mục (Pill tabs) và không có thanh tìm kiếm nhanh khiến thu ngân lúng túng khi quán có 30-50 món.
   - Khối quản lý Ca tiền mặt (`Shift`) bố trí các ô input thô sơ làm mất mỹ quan tổng thể của Backoffice.
   - Cột Đơn hàng bên phải thiếu các công cụ tăng tốc thanh toán: không có các phím tiền mặt nhanh (50k, 100k, 200k, 500k, Tiền đúng), thiếu nút chỉnh sửa lại ly đã vào giỏ, và thiếu lựa chọn hình thức thanh toán trực quan (Tiền mặt / Chuyển khoản QR).

Mục tiêu là tái thiết kế toàn diện màn hình POS thành một trạm bán hàng cảm ứng hiện đại, sang trọng theo chuẩn **Swiss Modern Luxury**, mượt mà, đầy đủ tính năng tùy biến ly và tối ưu tốc độ thanh toán trong giờ cao điểm.

---

## 2. Mục Tiêu, Phi Mục Tiêu & Chống Mục Tiêu

### Mục tiêu (Goals)
1. **Modal Tùy Biến Đồ Uống Đa Năng (`PosCustomizerModal`)**:
   - Khi click vào món từ menu, tự động gọi API lấy chi tiết `/api/v1/menu/:slug` và mở Modal tùy biến trực quan:
     - Chọn Size / Biến thể (M, L) hiển thị rõ chênh lệch giá.
     - Chọn Tùy chọn Đường & Đá trực quan theo các phím bấm pill lớn, dễ bấm bằng ngón tay hoặc chuột.
     - Chọn Topping đa lựa chọn (Trân châu hoàng kim, Kem cheese, Thạch dừa, Sương sáo...) có tính phụ thu tức thì vào giá ly.
     - Ô ghi chú nhanh cho Barista.
     - Bộ điều khiển số lượng (Qty +/-) ngay trong modal.
     - Nút "Thêm Vào Đơn" hiển thị tổng tiền ly theo thời gian thực.
   - Cho phép thu ngân bấm vào biểu tượng chỉnh sửa (✏️) trên từng ly trong giỏ để mở lại Modal và cập nhật tùy biến mà không cần xóa đi gọi lại.
2. **Bộ Lọc Danh Mục & Tìm Kiếm Tức Thì (Instant Search & Category Pills)**:
   - Thanh Tab danh mục dạng viên thuốc (Tất Cả, Trà Sữa Cưng, Trà Trái Cây, Cold Brew, Cà Phê, Matcha...) lấy động từ API `/api/v1/menu`.
   - Ô tìm kiếm món với icon kính lúp, hỗ trợ tìm kiếm không dấu / có dấu tức thời.
3. **Thẻ Món Touch-Card Đẳng Cấp Swiss Luxury**:
   - Bố cục lưới Responsive 2 - 4 cột cân đối.
   - Thẻ món tích hợp ảnh sản phẩm sắc nét bo góc 16px, hiệu ứng đổ bóng mờ nhạt, typography phân tầng rõ ràng (Tên món, Nốt hương vị tóm tắt, Giá "Từ ...").
   - Badge trạng thái món "Hết món" hoặc "Tạm ngưng" tự động làm mờ và vô hiệu hóa an toàn.
4. **Bảng Đơn Hàng & Thu Ngân Nhanh (Fast Cash & Order Panel)**:
   - Thẻ hiển thị từng ly chi tiết: Tên món, Size, tóm tắt tùy chọn (50% đường, 50% đá, +Kem Cheese), ghi chú, đơn giá, số lượng.
   - Hàng phím gõ tiền nhanh: `[Tiền Đúng]`, `[50.000 ₫]`, `[100.000 ₫]`, `[200.000 ₫]`, `[500.000 ₫]` giúp thu ngân bấm 1 chạm.
   - Tính toán và làm nổi bật tiền thối lại (Soft Emerald Badge) tức thì.
   - Hỗ trợ chọn phương thức thanh toán `Tiền mặt` hoặc `Chuyển khoản QR` (tạo mã VietQR mô phỏng chuẩn xác).
5. **Thẻ Trạng Thái Ca Tiền Mặt (Shift Status Banner)**:
   - Thiết kế dạng Card cao cấp phía trên màn hình, phân biệt rõ ca đang mở (Mã ca, Tiền đầu ca, Doanh thu trong ca, Dự kiến két) hoặc ca chưa mở với Modal Mở/Đóng ca lịch sự.

### Phi mục tiêu (Non-goals)
- Không can thiệp vào các API contracts backend (`/api/v1/menu`, `/api/v1/cart`, `/api/v1/quotes`, `/api/v1/orders`, `/api/v1/cash-shifts`).
- Không thay đổi quy tắc tính giá của backend (backend quote engine vẫn là nguồn chân lý duy nhất về tính toán tiền tệ).

### Chống mục tiêu (Anti-goals)
- Tuyệt đối không dùng các khối màu tương phản gắt gỏng hoặc font chữ generic thiếu tinh tế.
- Không để popup hay modal bị giật lag khi mở trên thiết bị màn hình cảm ứng hoặc tablet.
- Không để xảy ra tình trạng mất dữ liệu giỏ hàng hoặc sai lệch Idempotency Key khi mạng chập chờn.

---

## 3. Các Phương Án Đã Cân Nhắc (Approaches)

1. **Phương án 1: POS Touch-First Swiss Luxury + Modal Tùy Biến Chuyên Sâu (ĐƯỢC CHỌN)**:
   - *Ưu điểm:* Tách bạch giữa không gian duyệt menu và không gian cấu hình chi tiết ly; giao diện touch thân thiện, các nút bấm to bản dễ thao tác bằng ngón tay; hỗ trợ đầy đủ Size, Đường, Đá, Topping, Ghi chú và phím tiền nhanh.
   - *Lý do chọn:* Người dùng trực tiếp phê duyệt và hoàn toàn tối ưu cho cả máy POS cảm ứng lẫn máy tính quầy.

2. **Phương án 2: Tùy Biến Dạng Drawer / Accordion Thu Nhỏ Bên Cột Giỏ**:
   - *Ưu điểm:* Không che khuất menu.
   - *Nhược điểm:* Khiến cột giỏ bên phải bị chật chội, thu ngân phải cuộn liên tục để chọn topping, dễ bấm nhầm và làm chậm tốc độ phục vụ giờ cao điểm.

---

## 4. Kiến Trúc & Luồng Dữ Liệu

```
[POS Panel Component]
    │
    ├──> 1. Tải danh mục & sản phẩm: GET /api/v1/menu?limit=100
    ├──> 2. Kiểm tra ca tiền mặt: GET /api/v1/cash-shifts?status=OPEN&limit=100
    │
    ├──> [Click Món] ──> Fetch GET /api/v1/menu/:slug
    │                         │
    │                         ▼
    │              [PosCustomizerModal]
    │              • Chọn Variant (Size M / L)
    │              • Chọn Đường (0% - 100%)
    │              • Chọn Đá (0% - 100% / Nóng / Đá riêng)
    │              • Chọn Topping phụ thu
    │              • Ghi chú
    │              • Qty +/-
    │              • "Xác nhận thêm vào đơn" / "Cập nhật ly"
    │                         │
    │                         ▼
    │               Cập nhật state `lines`
    │
    ├──> [Cột Đơn Tại Quầy]
    │    • Hiển thị danh sách ly kèm tags chi tiết
    │    • Nút ✏️ Sửa ly (mở lại CustomizerModal) / Nút 🗑️ Xóa ly / Tăng giảm Qty
    │    • Phím số tiền nhanh (50k, 100k, 200k, 500k, Tiền đúng)
    │    • Nút "Tạo đơn và thu tiền"
    │         │
    │         ├──> POST /api/v1/cart + lines
    │         ├──> POST /api/v1/quotes
    │         ├──> POST /api/v1/orders (Idempotency-Key)
    │         └──> POST /api/v1/orders/:id/cash-collections
    │
    └──> [Modal In Hóa Đơn Nhiệt 80mm] ──> Tự động mở khi thanh toán hoàn tất
```

---

## 5. Quy Chuẩn Kỹ Thuật

- **Tệp nguồn chính:** `Sources/apps/storefront/app/backoffice/pos-panel.tsx`
- **Thư viện icon:** `lucide-react` (Coffee, Search, Plus, Minus, Edit3, Trash2, Check, Printer, X, Sparkles, CreditCard, DollarSign, RefreshCw)
- **Cổng Portal:** `ModalPortal` (`@/components/ModalPortal`) bảo đảm modal luôn nổi trên viewport cao nhất, tránh lỗi z-index với sidebar backoffice.
- **Color Palette (Swiss Luxury):**
  - Nền chính: `#FBF9F5` (Canvas), `#FFFFFF` (Surface)
  - Màu thương hiệu chính: `#1A2E26` (Swiss Pine), `#1A1410` (Swiss Dark)
  - Viền & Phân tách: `#E8E2D8` (Swiss Border), `#E2DDD5` (Sand)
  - Màu điểm nhấn trạng thái: Soft Emerald (`#ECFDF5` / `#065F46`), Soft Amber (`#FFFBEB` / `#92400E`), Soft Rose (`#FEF2F2` / `#991B1B`).
