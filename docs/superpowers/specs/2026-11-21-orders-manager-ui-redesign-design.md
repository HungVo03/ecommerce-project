# Thiết Kế Chi Tiết: Tái Cấu Trúc & Tối Ưu Giao Diện Quản Lý & Điều Phối Đơn Hàng (Orders Manager)

- **Ngày lập:** 21/11/2026
- **Phân hệ:** Backoffice · Quản Lý & Điều Phối Đơn Hàng (`OrdersManager.tsx`, mã nghiệm thu O06–O11)
- **Phong cách thiết kế:** Swiss Modern Luxury (Tối giản đương đại, chú trọng khoảng trắng có chủ đích, màu sắc nhã nhặn, chuẩn mực WCAG 2.2 AA)
- **Phương án đã chọn:** Phương án 1 – Bảng Dữ Liệu Tinh Giản Chuẩn Swiss Luxury (Refined Modern Data Table)

---

## 1. Bối Cảnh & Động Cơ (Intent & Why)

Màn hình **Quản Lý & Điều Phối Đơn Hàng** tại quầy thu ngân và quản lý vận hành hiện tại gặp các vấn đề lớn về trải nghiệm thị giác và thao tác:
1. **Dữ liệu phân mảnh quá mức (9 cột):** Chiều ngang bị dàn trải, mắt người vận hành phải đảo liên tục qua 9 cột để nắm 1 đơn hàng.
2. **Huy hiệu (Badges) quá nặng nề:** Nhiều huy hiệu mang màu đen đặc (`#2B231D`), cam chói và đỏ sẫm chiếm trọn sự chú ý thị giác một cách không cần thiết, làm chìm các thông tin quan trọng như Mã đơn và Tiền tệ.
3. **Trạng thái rời rạc:** Trạng thái Thanh toán, Pha chế và Giao nhận tách thành 3 cột riêng, tạo ra 3 badge khác nhau trên cùng một hàng.
4. **Cột thao tác bất đối xứng:** Hàng có nút bàn giao xanh lá cỡ lớn, hàng lại trống hoặc chỉ có nút rác đỏ, gây "răng cưa" thị giác khi cuộn danh sách.

Mục tiêu là tái thiết kế trang thành một giao diện quản trị đẳng cấp, tinh tế, êm mắt, chuẩn công năng (Task-first Clarity), giúp nhân viên nhận diện đơn và thao tác trong tích tắc.

---

## 2. Mục Tiêu, Phi Mục Tiêu & Chống Mục Tiêu

### Mục tiêu (Goals)
1. **Tinh gọn cấu trúc bảng dữ liệu:**
   - Gom 9 cột xuống còn 5 cột trọng tâm, tối ưu tỷ lệ vàng và khoảng cách thở (Whitespace).
   - Áp dụng hệ thống **Soft Tint Badges** (nền pastel mờ 10-15%, chữ đậm màu tương phản mềm mại, kèm chấm tròn trạng thái status-dot) thay cho các khối pill đen sì/cam gắt.
2. **Nâng cao năng lực quan sát tức thì (Glanceable UX):**
   - Bổ sung **Mini Metric Strip** gồm 4 thẻ chỉ số nhanh ở đầu trang: *Tổng đơn hôm nay*, *Đang pha chế*, *Sẵn sàng bàn giao*, *Tổng doanh thu đã thu*.
   - Tab trạng thái được làm mềm, các số đếm (counters) hiển thị tinh tế.
3. **Thanh tìm kiếm & Lọc kênh tích hợp:**
   - Đồng bộ chiều cao, bo góc chuẩn mực `rounded-2xl`, thêm phím tắt nhanh và thanh lọc kênh Segmented Control thanh lịch.
4. **Hành động nhất quán (Unified Action Column):**
   - Nút hành động chính (`Bàn Giao F05`, `Giao Xong`) được thiết kế đồng điệu với hệ thống, không phá vỡ nhịp điệu bảng. Nút Xem Chi Tiết và Hủy đơn đặt cân đối, trực quan.
5. **Đồng bộ Modals:**
   - Nâng cấp Modal Chi tiết đơn hàng và Modal Hủy đơn với typography sắc sảo, bảng phân tích ly nước rõ ràng, dễ đọc.

### Phi mục tiêu (Non-goals)
- Không thay đổi các API contracts hoặc endpoints backend (`/api/v1/orders/*`, `/api/v1/fulfillments/*`).
- Không can thiệp vào các logic nghiệp vụ lõi (quy tắc hủy ly, điều phối KDS, hoàn tiền, đối soát).

### Chống mục tiêu (Anti-goals)
- Tuyệt đối không dùng các khối màu đặc đen kịt hoặc màu neon chói mắt.
- Không thu nhỏ cỡ chữ đến mức khó đọc khi nhân viên đứng cách màn hình 50-70cm (tối thiểu text chính 13-14px, mã đơn 14-15px).
- Không làm giật lag khi danh sách đơn hàng cập nhật liên tục (giữ nguyên hiệu năng mượt mà).

---

## 3. Các Phương Án Đã Cân Nhắc (Approaches)

1. **Phương án 1: Bảng Dữ Liệu Tinh Giản Chuẩn Swiss Luxury (ĐƯỢC CHỌN):**
   - *Mô tả:* Gộp thông minh thành 5 cột, Soft Tint Badges, Mini Metric Strip, chuẩn hóa cột thao tác.
   - *Ưu điểm:* Cân bằng hoàn hảo giữa thẩm mỹ sang trọng, dễ nhìn và tốc độ xử lý đơn hàng cao; không làm thay đổi thói quen thao tác của thu ngân.
   - *Lý do chọn:* Người dùng trực tiếp phê duyệt Phương án 1.

2. **Phương án 2: Bố cục Dạng Thẻ Trực Quan (Operational Cards / Kanban):**
   - *Ưu điểm:* Trực quan cho bếp pha chế.
   - *Nhược điểm:* Tốn diện tích cuộn ngang, khó tra cứu hàng chục đơn hàng một lúc tại quầy thu ngân.

3. **Phương án 3: Bảng Tối Giản Kèm Drawer Trượt Phải (Slide-over Inspector):**
   - *Ưu điểm:* Bảng siêu gọn.
   - *Nhược điểm:* Buộc người dùng click mở ngăn kéo mới xem được chi tiết, làm chậm tốc độ bàn giao đồ uống tại quầy.

---

## 4. Đặc Tả Chi Tiết Giao Diện Mới

### 4.1. Mini Metric Strip (Thanh Chỉ Số Vận Hành Đầu Trang)
Bố trí 4 thẻ số liệu dạng thẻ phẳng trên nền `swiss-surface`, viền mỏng `swiss-border`:
- **Tổng Đơn Ngày:** Icon `ShoppingBag`, tổng số đơn.
- **Đang Pha Chế:** Icon `Coffee`, số đơn đang trong bếp.
- **Sẵn Sàng Bàn Giao:** Icon `Sparkles` / `Clock`, số đơn cần giao khách/shipper ngay (nhấn mạnh nhẹ màu hổ phách dịu).
- **Đã Hoàn Tất:** Icon `CheckCircle`, số đơn đã giao thành công.

### 4.2. Bộ Lọc Trạng Thái & Tìm Kiếm Đa Năng
- **Tab Trạng thái:** Tất cả, Chờ xử lý, Đang pha, Sẵn sàng, Hoàn tất, Đã hủy. Thiết kế dạng Pill Tab chuyển đổi mượt mà, số đếm đơn hàng nằm trong badge xám ngà tinh gọn.
- **Thanh Tìm kiếm:** Bo góc tròn nhẹ, icon search tinh xảo, placeholder hướng dẫn tìm kiếm theo mã, khách, SĐT.
- **Lọc Kênh (Segmented Control):** Nút trượt chuyển mạch `Tất Cả` | `Website` | `POS Tại Quầy`.

### 4.3. Bảng Dữ Liệu 5 Cột Tinh Giản (The 5-Column Data Table)

| Cột | Nội dung & Phân cấp thị giác |
| :--- | :--- |
| **1. Đơn Hàng & Kênh** | **`#VRT-8821`** (font semi-bold sắc nét) · Tag kênh mỏng `WEB` (xanh nhạt) hoặc `POS` (vàng ngà nhạt)<br><span style="color:#7A7067; font-size:11px;">⏰ 17:15 · 2 ly</span> |
| **2. Khách Hàng** | **Hoàng Long** (font chữ thường 13px, thanh lịch)<br><span style="color:#7A7067; font-size:11px;">📞 0901234567</span> |
| **3. Thanh Toán** | **146.000 ₫** (font thương hiệu tabular-nums)<br><span style="font-size:11px;">● Đã thu</span> (Soft Tint xanh dịu `#E8F5E9` chữ `#1B5E20`) |
| **4. Tiến Độ Vận Hành** | **Trạng thái kết hợp thông minh:**<br>• *Đang pha chế:* Soft Tint xanh trà `#E6F0EC` chữ `#1E3F32` + Dot nhấp nháy êm ái.<br>• *Sẵn sàng bàn giao:* Soft Tint cam ngà `#FEF3C7` chữ `#92400E` + Dot nổi bật.<br>• *Chờ pha chế:* Soft Tint xám ngà `#F4F3EF` chữ `#647067`.<br>• *Đã giao xong / Hoàn tất:* Soft Tint xanh thanh `#E0F2FE` chữ `#0369A1`.<br>• *Đã hủy:* Soft Tint hoa hồng nhạt `#FEE2E2` chữ `#991B1B`. |
| **5. Thao Tác** | Nhóm nút đồng bộ chiều cao (34px):<br>• Nếu trạng thái `READY`: Nút `Bàn Giao (F05)` xanh ngọc dịu dàng bo cong trang nhã.<br>• Nút `Chi Tiết` viền xám mỏng trang nhã kèm icon mắt.<br>• Nút phụ `Hủy đơn` dạng icon tối giản không viền đỏ gắt, chỉ hiện cảnh báo khi hover. |

### 4.4. Cải Tiến Modal Chi Tiết & Hủy Đơn
- **Modal Chi Tiết Đơn Hàng:** Phân chia 2 cột rõ ràng (Bên trái: Thông tin khách + thanh toán + mã vạch; Bên phải: Danh sách ly trà kèm cấu hình size, đá, đường, topping và nút hủy ly).
- **Modal Hủy Đơn:** Giao diện xác nhận trang nhã, lý do hủy rõ ràng, cảnh báo hoàn tiền minh bạch theo đúng quy chuẩn tài chính.

---

## 5. Quy Chuẩn Kỹ Thuật & Tệp Liên Quan

- **Tệp chỉnh sửa chính:** `Sources/apps/storefront/app/backoffice/components/OrdersManager.tsx`
- **Không phá vỡ types hoặc props:** Tiếp tục sử dụng các interfaces hiện có (`BackofficeOrderSummary`, `OrderDetail`, `OrderItemDetail`).
- **Khả năng tương thích:** Tương thích hoàn toàn với Next.js 15, Tailwind v4 và hệ thống `ModalPortal`.

---

## 6. Xác Minh & Kiểm Thử (Verification Plan)
1. **Kiểm tra trực quan:** So sánh trực tiếp ảnh trước và sau khi triển khai, đảm bảo loại bỏ hoàn toàn cảm giác rối mắt và các khối badge đen đặc/cam chói.
2. **Kiểm tra tính năng:**
   - Lọc tab trạng thái (Tất cả, Đang pha, Sẵn sàng, Hoàn tất, Đã hủy).
   - Tìm kiếm theo từ khóa (Mã đơn, SĐT, Tên khách).
   - Thao tác nhanh Bàn giao (F05).
   - Mở modal Chi tiết đơn hàng và in hóa đơn.
   - Thao tác hủy đơn và hủy từng ly.
3. **Build xác minh:** Chạy `pnpm build` hoặc `npm run build` trong `Sources/apps/storefront` đảm bảo không có lỗi TypeScript hay build break.
