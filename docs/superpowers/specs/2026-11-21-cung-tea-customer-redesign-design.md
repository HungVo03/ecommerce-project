# Thiết Kế Chi Tiết: Tái Cấu Trúc & Thiết Kế Lại Giao Diện Khách Hàng "Trà Sữa Cưng" (Cưng Tea)

- **Ngày lập:** 21/11/2026
- **Thương hiệu:** Trà Sữa Cưng (Cưng Tea)
- **Phong cách thẩm mỹ đã chọn:** Hướng B – Tối giản Hiện đại Phong cách Cafe Hàn Quốc (Korean Aesthetic Minimalist)
- **Phạm vi:** Toàn bộ phân hệ khách hàng (Storefront) của thương hiệu đồ uống đa kênh (Next.js 15 App Router, Tailwind CSS, TypeScript).

---

## 1. Bối Cảnh & Động Cơ (Intent & Why)

Giao diện trước đây mang phong cách hàn lâm cổ điển (*VÉRITÉ Haute Théologie*), sử dụng tông màu xanh đen/xám trầm, tập trung vào triết lý trà cổ thụ vùng cao. Điều này không tương thích với định vị thực tế của quán: **Trà Sữa Cưng**, chuyên phục vụ 3 dòng sản phẩm cốt lõi:
1. **Trà Sữa** (Trà sữa mộc, ô long nướng, kem cheese béo mặn, trân châu hoàng kim).
2. **Trà Trái Cây** (Trà đào cam sả, dâu tằm, ổi hồng, lục trà kim quất tươi mát).
3. **Cà Phê** (Cà phê muối béo ngậy, bạc xỉu, cà phê pha phin truyền thống, latte).

Khách hàng cần một giao diện đẹp mắt, ấm áp, thư thái và ngon mắt, chia tách các trang chức năng rõ ràng thay vì dồn toàn bộ vào một trang cuộn dài.

---

## 2. Mục Tiêu, Phi Mục Tiêu & Chống Mục Tiêu

### Mục tiêu (Goals)
1. **Kiến trúc trang tách biệt, rõ ràng:**
   - **Trang chủ (`/`):** Hero chào đón phong cách cafe ấm áp, Signature Trios (Top Trà sữa, Trà trái cây, Cà phê), góc giới thiệu không gian quán và ưu đãi nổi bật.
   - **Trang Thực Đơn (`/menu`):** Trải nghiệm duyệt món độc lập, phân tab 3 nhóm (Trà sữa · Trà trái cây · Cà phê), lọc giá, xem chi tiết và kích hoạt modal tùy biến ly.
   - **Trang Ưu Đãi & Combo Cưng (`/uu-dai`):** Danh sách các combo đồ uống tiết kiệm, mã voucher giảm giá, giờ vàng freeship.
   - **Trang Về Quán & Không Gian (`/ve-quan`):** Giới thiệu không gian cafe thư thái, địa chỉ quán, hotline, giờ mở cửa và tiện ích (wifi, máy lạnh, đỗ xe).
2. **Bộ nhận diện hình ảnh mới (Style B - Korean Aesthetic Cafe):**
   - Palette màu ấm áp: Trắng ngà (`#FAF8F5`), Be sáng (`#F0EBE1`), Nâu be ấm (`#E5DFD5`), Nâu hạt dẻ Mocha (`#8C7A6B`), Espresso đậm (`#2B231D`).
   - Typography hiện đại, sạch sẽ: Sans-serif Plus Jakarta Sans / Outfit kết hợp điểm nhấn thanh lịch.
   - Hình ảnh ly nước chụp trên phông nền sáng, đá mát lạnh, bọt sữa và trái cây tươi rõ nét.
3. **Kế thừa và nâng cấp các chức năng hiện có:**
   - `CartDrawer`: Giữ nguyên tính năng tính quote tự động qua backend (`/api/v1/quotes`), thanh tiến trình freeship, áp dụng voucher.
   - `CustomizerModal`: Giao diện tùy biến Size (M/L), độ ngọt (0% - 100%), mức đá, topping thủ công, ghi chú cho barista.
   - `Navbar` & `Footer`: Cập nhật thương hiệu **Trà Sữa Cưng**, hệ thống link điều hướng mới, giữ nguyên nút Tra Cứu Đơn Hàng (`/tracking`) và Giỏ hàng.

### Phi mục tiêu (Non-goals)
- Không can thiệp hoặc thay đổi các logic nghiệp vụ backend NestJS (Workflow báo giá, kiểm kho BOM, cổng thanh toán, KDS bếp).
- Không thay đổi các trang quản trị vận hành Backoffice nội bộ (`/backoffice`).

### Chống mục tiêu (Anti-goals)
- Không dùng màu neon sặc sỡ hoặc biến trang thành giao diện hoạt hình trẻ con; giữ đúng chuẩn Korean Aesthetic (sang xịn, tinh tế, sạch sẽ).
- Không làm giảm tốc độ tải trang; hình ảnh sử dụng Next.js Image tối ưu, layout không gây giật (CLS = 0).
- Không phá vỡ trải nghiệm trên di động (Mobile First, 390px - 768px).

---

## 3. Các Phương Án Đã Cân Nhắc (Approaches)

1. **Phương án 1 (Hướng A - Tươi tắn, Ngọt ngào, Cam đào Pastel):**
   - *Ưu điểm:* Rực rỡ, trẻ trung, rất "cưng xỉu".
   - *Nhược điểm:* Dễ gây cảm giác hơi đại trà, dễ chói mắt nếu khách hàng thích không gian nhẹ nhàng.
2. **Phương án 2 (Hướng B - Tối giản Hiện đại Phong cách Cafe Hàn Quốc - ĐƯỢC CHỌN):**
   - *Ưu điểm:* Sang trọng, thư thái, hiện đại, chụp ảnh sống ảo và hiển thị đồ uống cực kỳ tinh tế; tôn vinh được cả 3 dòng sản phẩm (Trà sữa, Trà trái cây thanh mát lẫn Cà phê đậm vị).
   - *Lý do chọn:* Người dùng trực tiếp lựa chọn Hướng B sau khi xem bản mẫu so sánh trực quan.

---

## 4. Đặc Tả Chi Tiết Từng Trang & Thành Phần

### 4.1. Theme Tokens (Style B)
- Background chính (`bg-cung-canvas`): `#FAF8F5` (Trắng ngà ấm áp)
- Surface card (`bg-cung-surface`): `#FFFFFF`
- Khối điểm nhấn phụ (`bg-cung-sand`): `#F0EBE1`
- Border mỏng tinh tế: `#E8E2D8`
- Text chính (`text-cung-dark`): `#2B231D` (Nâu đen hạt dẻ)
- Text phụ (`text-cung-sub`): `#7A7067`
- Accent chính: `#8C7A6B` (Mocha) & `#D97706` / `#C58F49` (Vàng caramel ngọt ngào)

### 4.2. Thanh Điều Hướng (Navbar)
- Logo: **Trà Sữa Cưng** kèm tagline nhỏ `Cưng Tea · Daily Brew & Chill`.
- Menu links:
  - Trang Chủ (`/`)
  - Thực Đơn (`/menu`)
  - Ưu Đãi (`/uu-dai`)
  - Về Quán (`/ve-quan`)
  - Tra Cứu Đơn (`/tracking`)
- Actions: Nút Giỏ Hàng kèm số lượng badge, link đăng nhập hội viên/vận hành.

### 4.3. Trang Chủ (`app/page.tsx`)
- **Hero Section:** Banner khổ lớn với thông điệp *"Một Chút Ngọt Ngào, Thêm Nhiều Thư Thái"*, hình ảnh ly trà sữa và trà trái cây mọng nước, nút CTA "Khám Phá Menu" và "Xem Ưu Đãi".
- **Signature Trios:** Bộ 3 dòng thức uống chủ lực:
  1. Trà Sữa Mộc Đậm Vị (ảnh trà sữa trân châu/kem cheese).
  2. Trà Trái Cây Giải Nhiệt (ảnh trà đào cam sả/ổi hồng tươi rói).
  3. Cà Phê Muối & Pha Phin (ảnh cà phê kem béo).
- **Trải Nghiệm Không Gian Quán (Teaser):** Giới thiệu góc cafe check-in xinh xắn, bàn gỗ tự nhiên, máy lạnh mát rượi.
- **Cam Kết Tươi Ngon:** 100% lá trà mộc, trái cây tươi trong ngày, không hương liệu độc hại.

### 4.4. Trang Thực Đơn (`app/menu/page.tsx`)
- **Header:** Giới thiệu thực đơn đầy đủ với thanh tìm kiếm món và bộ lọc danh mục trực quan dạng pill tabs:
  - Tất Cả
  - 🧋 Trà Sữa Mộc
  - 🍑 Trà Trái Cây Tươi
  - ☕ Cà Phê
- **Grid món:** Thẻ món chuẩn phong cách Cafe Hàn Quốc:
  - Ảnh đồ uống sắc nét tỉ lệ 1:1, bo góc 16px.
  - Tên món, nốt vị mô tả ngắn gọn (VD: *Trà ô long nướng thơm lừng, kem sữa béo dịu, trân châu dẻo*).
  - Giá tiền định dạng VND rõ ràng (`tnum`).
  - Nút "Tùy Biến Ly" mở `CustomizerModal`.
- **Trạng thái:** Tương thích với API backend `/api/v1/menu` khi có dữ liệu động, fallback mượt mà vào danh sách món tiêu chuẩn của quán.

### 4.5. Trang Ưu Đãi & Combo Cưng (`app/uu-dai/page.tsx`)
- Danh sách Combo hấp dẫn:
  - *Combo Cưng Sáng:* 1 Cà Phê Muối + 1 Bạc Xỉu chỉ 49.000 ₫.
  - *Combo Hẹn Hò:* 1 Trà Sữa Nướng + 1 Trà Đào Cam Sả chỉ 69.000 ₫.
- Danh sách Mã Voucher áp dụng được ngay tại giỏ hàng:
  - `CUNGTEA10`: Giảm 10% đơn đầu tiên.
  - `FREESHIP`: Miễn phí giao hàng cho đơn từ 120.000 ₫.
- Nút "Sao chép mã" và "Áp dụng ngay vào giỏ hàng".

### 4.6. Trang Về Quán & Không Gian (`app/ve-quan/page.tsx`)
- Câu chuyện thương hiệu **Trà Sữa Cưng**: Bắt đầu từ niềm đam mê đem lại ly nước ngon, cưng chiều khách hàng từng chi tiết nhỏ.
- Bộ ảnh không gian quán phong cách Hàn Quốc tối giản (ánh sáng ấm, góc sống ảo).
- Thông tin liên hệ & Đặt hàng:
  - Địa chỉ: 152 Pasteur, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh
  - Giờ mở cửa: 07:30 – 22:30 hàng ngày
  - Hotline: 0903 888 999
  - Tiện ích: Máy lạnh 24/7, Wifi tốc độ cao, Chỗ đỗ xe máy miễn phí.

### 4.7. Modal Tùy Biến Ly & Giỏ Hàng
- Điều chỉnh màu sắc và bo góc của `CustomizerModal` và `CartDrawer` theo bảng màu Style B (nền trắng ngà, nút nâu mocha/espresso, badge thanh lịch).

---

## 5. Những Việc Giao Lại Cho Kỹ Sư Triển Khai (What's Left to Builder)
- Tối ưu hóa đường dẫn hình ảnh đồ uống chất lượng cao từ Unsplash hoặc thư viện assets cục bộ.
- Đảm bảo tính nhất quán của trạng thái CartContext khi chuyển đổi qua lại giữa các trang (`/`, `/menu`, `/uu-dai`).
- Kiểm tra tính tương thích trên trình duyệt di động (Safari iOS, Chrome Android) và đảm bảo các thẻ bấm chạm đạt chuẩn tiếp cận WCAG (tối thiểu 44px).
