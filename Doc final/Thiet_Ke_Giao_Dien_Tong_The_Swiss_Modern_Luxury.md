# ĐẶC TẢ THIẾT KẾ GIAO DIỆN TỔNG THỂ DỰ ÁN (MASTER UI/UX SPECIFICATION)
## PHONG CÁCH CHÍNH THỨC: SWISS MODERN LUXURY
### Nền Tảng Kinh Doanh Trà & Trà Sữa Đa Kênh (Phạm Vi P0)

- **Phiên bản:** 3.0 (Official Design System)
- **Ngày hoàn thiện:** 20/11/2026
- **Trạng thái:** Đã chốt và phê duyệt áp dụng toàn bộ dự án
- **Định dạng chuẩn:** Tiếng Việt `vi-VN` · Tiền tệ VND (`₫`) · Múi giờ `Asia/Ho_Chi_Minh` · WCAG 2.2 AA

---

## MỤC LỤC
1. [Tầm Nhìn & Triết Lý Thiết Kế Swiss Modern Luxury](#1-tầm-nhìn--triết-lý-thiết-kế-swiss-modern-luxury)
2. [Hình Ảnh Thực Tế Trích Xuất Từ Bản Demo Đã Chốt](#2-hình-ảnh-thực-tế-trích-xuất-từ-bản-demo-đã-chốt)
3. [Quy Chuẩn Design System Toàn Diện](#3-quy-chuẩn-design-system-toàn-diện)
   - 3.1. Bảng màu chuẩn (Color Tokens)
   - 3.2. Kiểu chữ & Cỡ chữ (Typography Tokens)
   - 3.3. Khoảng cách & Lưới (Spacing, Radius & Layout)
   - 3.4. Chuyển động & Tương tác (Motion & Micro-interactions)
4. [Đặc Tả Chi Tiết Từng Phân Hệ Giao Diện](#4-đặc-tả-chi-tiết-từng-phân-hệ-giao-diện)
   - 4.1. Phân hệ Website Khách Hàng (Storefront)
   - 4.2. Phân hệ Bán Hàng Tại Quầy (POS - Point of Sale)
   - 4.3. Phân hệ Màn Hình Pha Chế Quầy Bar (KDS - Kitchen Display System)
   - 4.4. Phân hệ Quản Trị Hệ Thống & CMS Trang Chủ (Admin & CMS Builder)
   - 4.5. Phân hệ Quản Lý Kho & Công Thức Định Lượng (Inventory & BOM)
   - 4.6. Phân hệ Báo Cáo & Phân Tích Kinh Doanh (Analytics & Ledger)
   - 4.7. Phân hệ Khách Hàng, Chăm Sóc & Quyền Riêng Tư (CRM & Privacy)
5. [Tiêu Chuẩn Tiếp Cận & Khả Năng Tương Thích (Accessibility & Responsive)](#5-tiêu-chuẩn-tiếp-cận--khả-năng-tương-thích)
6. [Ma Trận Trạng Thái Giao Diện (State Matrix)](#6-ma-trận-trạng-thái-giao-diện)

---

## 1. TẦM NHÌN & TRIẾT LÝ THIẾT KẾ SWISS MODERN LUXURY

Dựa trên đề xuất dự án [Proposal.md](file:///e:/Projec%20E-Commerce/Proposal.md) và phản hồi phê duyệt chính thức của ban dự án, phong cách **Swiss Modern Luxury (Tối giản Đương đại phong cách Apple / Polestar)** được chọn làm ngôn ngữ thiết kế độc quyền xuyên suốt tất cả các phân hệ.

### 4 Trụ Cột Triết Lý Cốt Lõi:
1. **Less, but better (Tối giản đỉnh cao):** Loại bỏ triệt để mọi chi tiết trang trí rườm rà, các mảng màu neon gay gắt hoặc bóng đổ dày nặng. Tôn vinh vẻ đẹp nguyên bản của lá trà vùng cao, sự thanh khiết của nước và giọt sữa mộc.
2. **Generous Intentional Whitespace (Khoảng trắng có chủ đích):** Mọi thành phần trên giao diện đều có "khoảng thở" cân đối theo tỷ lệ vàng. Khoảng trắng không phải là vùng trống vô nghĩa, mà là yếu tố dẫn dắt thị giác tinh tế và mang lại cảm giác sang trọng, tĩnh lặng.
3. **Motion With Purpose (Chuyển động có chiều sâu):**
   - **Tương tác với trang (Scroll-driven):** Cuộn trang điều khiển mượt mà độ co giãn phóng to nhẹ nhàng của ly trà (progressive zoom) và đưa các khối nội dung xuất hiện mềm mại có quán tính.
   - **Tương tác với người dùng (Micro-interactions):** Con trỏ chuột tương tác (Magnetic Custom Cursor) tự động hút nhẹ vào các nút bấm và thẻ sản phẩm; thanh tùy chỉnh mức đường/đá nảy êm ái theo quy luật đàn hồi (Spring physics).
4. **Task-First Clarity (Chính xác & Hiệu quả):** Dù sang trọng, giao diện bán hàng và vận hành (POS, KDS, Kho) phải đạt tốc độ thao tác tối đa, hiển thị số tiền rõ ràng, không gây nhầm lẫn trong điều kiện quầy bán bận rộn.

---

## 2. HÌNH ẢNH THỰC TẾ TRÍCH XUẤT TỪ BẢN DEMO ĐÃ CHỐT

Tất cả hình ảnh dưới đây được chụp trực tiếp từ bản demo **Swiss Modern Luxury** đang vận hành tại máy chủ cục bộ:  
🔗 **Demo trực tiếp:** [http://localhost:3000/demo/demo1-swiss-luxury/index.html](http://localhost:3000/demo/demo1-swiss-luxury/index.html)  
📂 **Mã nguồn Demo:** [demo/demo1-swiss-luxury/index.html](file:///e:/Projec%20E-Commerce/demo/demo1-swiss-luxury/index.html)

---

### 2.1. Màn Hình Trang Chủ & Hero Banner Tương Tác (Desktop 1440px)
Hiển thị thanh điều hướng tối giản thanh mảnh, tiêu đề phong cách biên tập (editorial typography), và khối hình ảnh ly trà Signature trung tâm có khả năng phóng to mượt mà theo tiến trình cuộn trang.

![Hero Banner Desktop](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/01_hero_desktop.png)  
*Đường dẫn tệp gốc:* [Doc final/screenshots/01_hero_desktop.png](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/01_hero_desktop.png)

---

### 2.2. Khu Vực Thực Đơn Tinh Tuyển & Bộ Lọc Tab Phẳng (Menu Collection)
Bố cục thẻ món 3 cột cân xứng, đường kẻ mỏng nhẹ phân cách, nút tùy biến bo tròn trang nhã và nhãn độ cao vùng nguyên liệu lá trà (2.100m).

![Menu Collection](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/02_menu_collection.png)  
*Đường dẫn tệp gốc:* [Doc final/screenshots/02_menu_collection.png](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/02_menu_collection.png)

---

### 2.3. Modal Tùy Biến Thức Uống (Drink Customizer Modal)
Modal nổi giữa màn hình với nền kính mờ dịu nhẹ. Người dùng dễ dàng chọn Kích cỡ (Size M/L), Độ ngọt tự nhiên (0% - 100%), Mức nhiệt/đá, Topping thủ công và tự động tính toán đơn giá theo thời gian thực.

![Drink Customizer Modal](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/03_customizer_modal.png)  
*Đường dẫn tệp gốc:* [Doc final/screenshots/03_customizer_modal.png](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/03_customizer_modal.png)

---

### 2.4. Ngăn Kéo Giỏ Trà & Báo Giá Tài Chính (Cart Drawer)
Ngăn kéo trượt ra êm ái từ cạnh phải màn hình. Hiển thị danh sách ly trà kèm cấu hình chi tiết, trường áp dụng mã ưu đãi (`TEA10` giảm 10%), phí vận chuyển tự động tính (miễn phí từ 150.000 ₫) và nút xác nhận đặt hàng nổi bật.

![Cart Drawer](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/04_cart_drawer.png)  
*Đường dẫn tệp gốc:* [Doc final/screenshots/04_cart_drawer.png](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/04_cart_drawer.png)

---

### 2.5. Khối Kể Chuyện Thổ Nhưỡng & Triết Lý Nguyên Bản (Terroir & Philosophy)
Bố cục bất đối xứng có kiểm soát, hình ảnh thu hoạch lá trà Shan Tuyết cổ thụ trên độ cao 2.100m, kết hợp bảng thông số cam kết 0% chất bảo quản.

![Terroir Story](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/05_terroir_story.png)  
*Đường dẫn tệp gốc:* [Doc final/screenshots/05_terroir_story.png](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/05_terroir_story.png)

---

### 2.6. Trải Nghiệm Co Giãn Trên Điện Thoại Di Động (Mobile 390px - iPhone 15 Pro)
Bố cục một cột co giãn tự nhiên, vùng chạm nút bấm chuẩn 44–48px, giữ nguyên sự thoáng đãng, phông chữ dễ đọc và chuyển động lướt trang mượt mà.

![Mobile View](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/06_mobile_view.png)  
*Đường dẫn tệp gốc:* [Doc final/screenshots/06_mobile_view.png](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/06_mobile_view.png)

---

## 3. QUY CHUẨN DESIGN SYSTEM TOÀN DIỆN

### 3.1. Bảng Màu Chuẩn (Color Tokens)

Toàn bộ hệ thống sử dụng bảng màu mộc mạc cao cấp, đảm bảo tỷ lệ tương phản đạt tiêu chuẩn WCAG 2.2 AA (tối thiểu 4.5:1 cho văn bản thường, 3:1 cho tiêu đề lớn).

| Tên Token | Mã HEX / RGBA | Vai Trò & Vị Trí Ứng Dụng |
| :--- | :--- | :--- |
| **`swiss-canvas`** | `#F9F9F8` | Nền chính của toàn bộ trang web và ứng dụng (Off-white ngà ấm). |
| **`swiss-surface`** | `#FFFFFF` | Nền của các thẻ nội dung (Cards), Modal, Drawer và bảng dữ liệu. |
| **`swiss-sand`** | `#EFEFEA` | Nền phụ, khối chứa ảnh hoặc khung trạng thái trung tính. |
| **`swiss-dark`** | `#111614` | Màu chữ chính (Text Primary), nút bấm quan trọng nhất, viền nhấn (Onyx). |
| **`swiss-secondary`** | `#647067` | Màu chữ phụ (Text Secondary), mô tả vị, nhãn chỉ dẫn, icon phụ. |
| **`swiss-border`** | `#E8E8E4` | Đường viền ngăn cách tinh tế, đường phân cách giữa các dòng bảng. |
| **`swiss-border-control`** | `#7B877C` | Viền của các ô nhập liệu (Input), Radio button, Checkbox khi chưa chọn. |
| **`swiss-pine`** | `#1E3F32` | Màu nhận diện thương hiệu (Xanh thông cổ thụ), nút hoàn tất, trạng thái chọn. |
| **`swiss-pine-dark`** | `#12261E` | Trạng thái Hover của nút bấm chính, mảng nhận diện cao cấp. |
| **`swiss-amber`** | `#C58F49` | Màu điểm nhấn (Nước trà vàng hổ phách), huy hiệu Signature, mốc thời gian. |
| **`swiss-error`** | `#A32626` | Trạng thái lỗi form, cảnh báo hết nguyên liệu, hủy đơn. |
| **`swiss-warning`** | `#8A5200` | Cảnh báo trễ đơn quầy pha chế, tồn kho chạm ngưỡng sắp hết. |
| **`swiss-info`** | `#245B83` | Trạng thái đang xác minh thanh toán, kết nối hệ thống. |

---

### 3.2. Kiểu Chữ & Cỡ Chữ (Typography Tokens)

Sự kết hợp hoàn hảo giữa nét cổ điển sang trọng của phông có chân (*Newsreader*) và sự sắc sảo, công năng hiện đại của phông không chân (*Plus Jakarta Sans* / *Be Vietnam Pro*):

1. **Phông Tiêu Đề Thương Hiệu (*Newsreader Serif*):** Ứng dụng cho tên thương hiệu, tiêu đề các phần lớn (H1, H2), giá tiền và các điểm nhấn cảm xúc.
2. **Phông Thao Tác & Dữ Liệu (*Plus Jakarta Sans*):** Ứng dụng cho thanh menu, form nhập liệu, bảng biểu POS/Admin, số lượng giỏ hàng và thông báo trạng thái. Sử dụng thuộc tính `tabular-nums` cho toàn bộ số tiền VND để tránh nhảy chữ số khi cập nhật.

| Cấp Bậc | Kích Thước Desktop | Kích Thước Mobile | Line Height | Phông Chữ | Font Weight |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Display** | 64px – 72px | 38px – 44px | 1.08 | *Newsreader* | 300 / 400 (Light / Regular) |
| **H1** | 48px – 56px | 32px – 36px | 1.12 | *Newsreader* | 400 (Regular) |
| **H2** | 32px – 36px | 24px – 28px | 1.20 | *Newsreader* | 400 (Regular) |
| **H3** | 22px – 24px | 18px – 20px | 1.30 | *Plus Jakarta Sans* | 600 (Semi-bold) |
| **Body Large** | 18px | 16px | 1.60 | *Plus Jakarta Sans* | 300 / 400 |
| **Body** | 15px – 16px | 14px – 15px | 1.60 | *Plus Jakarta Sans* | 400 (Regular) |
| **Body Small** | 13px – 14px | 13px | 1.50 | *Plus Jakarta Sans* | 400 / 500 |
| **Caption / Code** | 11px – 12px | 11px | 1.40 | *Plus Jakarta Sans* | 600 (Semi-bold, Uppercase) |

---

### 3.3. Khoảng Cách & Bố Cục (Spacing & Grid)

- **Hệ thống Spacing:** Thang tỷ lệ 4px chuẩn mực: `4px` · `8px` · `12px` · `16px` · `24px` · `32px` · `48px` · `64px` · `96px` · `128px`.
- **Bo góc (Border Radius):**
  - Nút bấm nhỏ / Chip / Tag: `999px` (Bo tròn toàn phần Pill shape).
  - Ô nhập liệu (Input) / Nút phụ: `12px` – `16px`.
  - Thẻ sản phẩm (Cards) / Khối nội dung: `24px`.
  - Khung Hero / Modal / Drawer: `28px` – `32px`.
- **Hệ thống Lưới (Grid):**
  - **Desktop (≥ 1024px):** Lưới 12 cột, chiều rộng nội dung tối đa `1.280px` (có thể mở rộng đến `1.440px`), lề ngoài `32px` – `48px`.
  - **Tablet (768px – 1023px):** Lưới 8 cột, lề ngoài `24px`.
  - **Mobile (< 768px):** Lưới 4 cột, lề ngoài `16px` – `20px`. Vùng chạm tối thiểu `44px × 44px`.

---

### 3.4. Chuyển Động & Tương Tác (Motion & Micro-interactions)

```
Fast (100–140ms)   : Phản hồi nhấp chuột, đổi màu nút, hiệu ứng scale nhẹ khi active (0.98x).
Normal (160–200ms) : Đổi tab, mở dropdown, thanh chọn size/đường/đá nảy lò xo (Spring easing).
Moderate (240–300ms): Mở Modal tùy biến, ngăn kéo giỏ hàng trượt ra từ cạnh phải.
Slow (350–500ms)   : Tiến trình cuộn trang phóng to ảnh (Scroll-driven scale), lộ diện nội dung.
```

- **Quy luật lò xo (Spring Transition):** Sử dụng cubic-bezier nảy êm: `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Magnetic Custom Cursor:**
  - Điểm tâm `5px` di chuyển tức thời theo con trỏ chuột.
  - Vòng tròn ngoài `36px` di chuyển trễ nhẹ theo thuật toán nội suy tuyến tính (Linear Interpolation `lerp: 0.18`).
  - Khi hover vào các nút hoặc thẻ tương tác (`.interactive-elem`), vòng tròn tự động phóng to lên `60px` và đổi màu nền bán trong suốt `rgba(30, 63, 50, 0.08)`.
  - Tự động ẩn hoàn toàn trên các thiết bị cảm ứng thông qua truy vấn `@media (pointer: coarse)`.
- **Hỗ trợ Giảm chuyển động:** Tự động tắt các hiệu ứng chuyển động phức tạp nếu người dùng cài đặt `prefers-reduced-motion: reduce`.

---

## 4. ĐẶC TẢ CHI TIẾT TỪNG PHÂN HỆ GIAO DIỆN

Áp dụng đồng nhất tinh thần **Swiss Modern Luxury** vào toàn bộ 7 phân hệ của nền tảng kinh doanh theo yêu cầu Proposal P0.

---

### 4.1. Phân Hệ Website Khách Hàng (Storefront)

Storefront là bộ mặt thương hiệu, ưu tiên cảm xúc tinh tế, thao tác đặt hàng nhanh gọn không cần tài khoản.

```
+-----------------------------------------------------------------------------------+
|  [ VÉRITÉ ]           BỘ SƯU TẬP      THỔ NHƯỠNG      TRẢI NGHIỆM      [ TÚI TRÀ 0 ]|
+-----------------------------------------------------------------------------------+
|                                                                                   |
|  PHÁT HÀNH THU 2026 · P0 EDITION                                                  |
|  Sự chuẩn mực tối giản trong nghệ thuật thưởng trà.                              |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  | [ HÌNH ẢNH LY TRÀ CỔ THỤ - SCROLL DRIVEN ZOOM ]                             |  |
|  |                                                                             |  |
|  | Ô Long Sen Vàng Tuyết Sơn                                   63.000 ₫         |  |
|  | Nốt vị: Hạt sen tươi, khói nhẹ thảo mộc, kem sen tuyết.      [ TÙY BIẾN LY ]  |  |
|  +-----------------------------------------------------------------------------+  |
|                                                                                   |
|  THỰC ĐƠN ĐƯƠNG ĐẠI                                                              |
|  [ Tất Cả ]   [ Ô Long Cổ Thụ ]   [ Trà Sữa Mộc ]   [ Bạch Trà Ủ Lạnh ]            |
|                                                                                   |
|  +------------------+    +------------------+    +------------------+             |
|  | Ảnh 4:3          |    | Ảnh 4:3          |    | Ảnh 4:3          |             |
|  | Ô Long Sen Vàng  |    | Trà Sữa Thiết QA |    | Bạch Trà Mẫu Đơn |             |
|  | 63.000 ₫         |    | 65.000 ₫         |    | 58.000 ₫         |             |
|  | [ Tùy Biến ]     |    | [ Tùy Biến ]     |    | [ Tùy Biến ]     |             |
|  +------------------+    +------------------+    +------------------+             |
+-----------------------------------------------------------------------------------+
```

#### Các thành phần bắt buộc:
1. **Header Sticky:** Thanh điều hướng bán trong suốt (`backdrop-blur-xl`), logo Vérité tối giản, chỉ số túi trà cập nhật thời gian thực.
2. **Hero Showcase:** Khung hình ảnh ly trà lớn có khả năng phóng to từ `1.0x` đến `1.18x` khi cuộn chuột, tạo cảm giác sang trọng, đắm chìm.
3. **Thực đơn & Bộ lọc:** Tab lọc phẳng gạch chân tinh tế. Thẻ sản phẩm hiển thị ảnh tỷ lệ 4:3, nhãn độ cao vùng nguyên liệu, tên món, mô tả vị 1 dòng và giá tiền niêm yết rõ ràng.
4. **Bộ Tùy Biến Ly Trà (Modal Customizer):**
   - Chọn Size: Size M (chuẩn), Size L (+15.000 ₫) dạng viên nang (Pills).
   - Chọn Đường: 0%, 30%, 50%, 70%, 100%.
   - Chọn Đá: Nóng ấm, Không đá, 50% đá, 100% đá.
   - Topping có phí: Khách hàng tự tay chọn (không bao giờ chọn sẵn topping có phí).
   - Ghi chú Barista: Ô nhập chữ một dòng thanh lịch.
   - Đơn giá tính toán tức thời (Reactive Price).
5. **Giỏ Hàng Nổi & Báo Giá (Cart Drawer):**
   - Danh sách chi tiết từng ly (Size, Đường, Đá, Topping, Ghi chú, Giá).
   - Tính năng tăng/giảm số lượng hoặc xóa từng ly.
   - Nhập mã ưu đãi (ví dụ: `TEA10` giảm 10% tiền hàng theo thuật toán phân bổ Proposal P0).
   - Phí vận chuyển: 15.000 ₫ (tự động chuyển thành 0 ₫ Miễn phí cho đơn từ 150.000 ₫).
   - Hạn dùng báo giá (Quote TTL) 5 phút. Khi hết hạn giữ nguyên dữ liệu và yêu cầu người dùng xác nhận giá mới.
6. **Luồng Thanh Toán 1-Trang (Fluid Checkout):**
   - Hình thức nhận: Nhận tại quầy hoặc Giao hàng tận nơi (trường địa chỉ chỉ hiển thị khi chọn giao hàng).
   - Không ép buộc tạo tài khoản (Guest Checkout với token bảo mật có thời hạn).
   - Phương thức thanh toán: COD, Thẻ/Ví điện tử một cổng thanh toán duy nhất.
7. **Theo Dõi Đơn Hàng (Order Tracker Timeline):**
   - Tách bạch 4 trạng thái độc lập theo quy tắc P0:
     `Đã tiếp nhận (Khóa tồn kho) ➔ Đang pha chế (ETA 5-8 phút) ➔ Đóng gói sẵn sàng ➔ Đã bàn giao`.

---

### 4.2. Phân Hệ Bán Hàng Tại Quầy (POS - Point of Sale)

Dành cho thiết bị máy tính bảng (iPad) hoặc màn hình cảm ứng tại quầy thu ngân. Phong cách tối giản giúp nhân viên không mỏi mắt trong ca làm việc dài và thao tác cực nhanh.

```
+-----------------------------------------------------------------------------------+
| [ VÉRITÉ POS ] · CỬA HÀNG SỐ 01 · CA SÁNG                  THU NGÂN: MINH TRẦN    |
+--------------------------------------------------+--------------------------------+
| TÌM KIẾM MÓN [F2]...          [TẤT CẢ DANH MỤC]  | ĐƠN HÀNG #POS-8821             |
|--------------------------------------------------|--------------------------------|
| [ Ô LONG SEN VÀNG ]   [ TRÀ SỮA THIẾT QA ]       | 1x Ô Long Sen Vàng Tuyết Sơn   |
| 63.000 ₫              65.000 ₫                   |    Size L · 50% Đá · 50% Đường |
|                                                  |    + Trân châu hoàng kim       |
| [ BẠCH TRÀ MẪU ĐƠN ]  [ LỤC TRÀ NHÀI ]           |    Thành tiền: 88.000 ₫        |
| 58.000 ₫              55.000 ₫                   |--------------------------------|
|                                                  | Tiền hàng:            88.000 ₫ |
| [ MATCHA PHÔ MAI ]    [ HỒNG TRÀ CỔ THỤ ]        | Giảm giá (TEA10):     -8.800 ₫ |
| 68.000 ₫              62.000 ₫                   | TỔNG CỘNG:            79.200 ₫ |
|                                                  |--------------------------------|
| [ TÙY CHỈNH SIZE / ĐƯỜNG / ĐÁ / TOPPING NHANH ]  | Tiền khách đưa:      100.000 ₫ |
| [ M ]  [ L +15k ]   [ 0% ] [ 50% ] [ 100% ]      | Tiền thừa thối:       20.800 ₫ |
|                                                  | [ IN PHIẾU & THU TIỀN (SPACE) ]|
+--------------------------------------------------+--------------------------------+
```

#### Quy chuẩn nghiệp vụ POS Swiss Luxury:
- **Bố cục 2 cột cố định:** Cột trái (65% chiều rộng) gồm thanh tìm kiếm nhanh hỗ trợ phím tắt (`F2`), danh mục cuộn mượt và lưới gạch món (Tiles) tối giản có số lượng tồn khả dụng (Available OnHand). Cột phải (35%) là hóa đơn đang lập.
- **Thao tác 1 chạm:** Chọn món tự động vào giỏ với cấu hình mặc định (M - 50% đường - 50% đá); chạm vào dòng để mở thanh tùy chỉnh nhanh bên dưới.
- **Tính toán tiền thừa:** Các nút tiền mặt gợi ý thông minh (`100.000 ₫`, `200.000 ₫`, `500.000 ₫`, `Đúng số tiền`) giúp thu ngân chốt bill dưới 3 giây.
- **Phục hồi sau sự cố:** Toàn bộ trạng thái giỏ hàng POS được lưu cục bộ (Local Storage/IndexedDB), không mất dữ liệu khi mất mạng hoặc tải lại trang.
- **Quản lý ca bán (Cash Drawer):** Sổ ca đầu ca (tiền đầu ngày), tiền thực thu trong ca, tiền hoàn, tiền dự kiến và tiền thực đếm khi kết ca kèm giải trình chênh lệch.

---

### 4.3. Phân Hệ Màn Hình Pha Chế Quầy Bar (KDS - Kitchen Display System)

Màn hình đặt tại quầy pha chế cho Barista, ưu tiên phông chữ lớn, độ tương phản sắc nét, thông tin định lượng rõ ràng.

```
+-----------------------------------------------------------------------------------+
| [ VÉRITÉ KDS ] · HÀNG ĐỢI PHA CHẾ                   8 ĐƠN ĐANG CHỜ · ETA TB: 4 PHÚT|
+------------------------+------------------------+------------------------+--------+
| ĐƠN #8021 · 02 PHÚT    | ĐƠN #8022 · 05 PHÚT    | ĐƠN #8023 · MỚI TIẾP NHẬN        |
| KHÁCH: ANH HOÀNG (WEB) | TẠI QUẦY (POS)         | KHÁCH: CHỊ MAI (GIAO HÀNG)       |
|------------------------|------------------------|------------------------|--------|
| LY 1/2: Ô LONG SEN VÀNG| LY 1/1: TRÀ SỮA NƯỚNG  | LY 1/1: MATCHA PHÔ MAI           |
| • Size L (700ml)       | • Size M (500ml)       | • Size L (700ml)                 |
| • 50% Đường · 50% Đá   | • Nóng ấm              | • 30% Đường · Không đá           |
| • + Trân châu hoàng kim| • + Kem phô mai tươi   | • + Thạch sương sâm              |
| • Lưu ý: Ít đá hơn     |                        |                                  |
|------------------------|------------------------|------------------------|--------|
| LY 2/2: BẠCH TRÀ CAM   |                        |                                  |
| • Size M · 0% Đường    |                        |                                  |
|------------------------|------------------------|------------------------|--------|
| [ BẮT ĐẦU PHA ]        | [ ĐÃ SẴN SÀNG ]        | [ BẮT ĐẦU PHA ]                  |
| [ LÀM LẠI (REMAKE) ]   | [ BÀN GIAO ]           |                                  |
+------------------------+------------------------+------------------------+--------+
```

#### Quy chuẩn KDS Swiss Luxury:
- **Cột phiếu thông minh:** Hiển thị thời gian chờ thực tế, đổi màu nhãn Amber khi quá 7 phút và màu Đỏ khi quá 10 phút.
- **Nguyên tắc bất biến vị trí:** Thẻ phiếu đang thao tác không được tự động nhảy vị trí khi có đơn mới xuất hiện, tránh làm Barista ấn nhầm.
- **Tiêu hao nguyên liệu nguyên tử (Atomic BOM Consumption):** Bấm nút `[ BẮT ĐẦU PHA ]` sẽ chính thức tiêu hao nguyên liệu trong kho (chuyển từ *Reserved* sang *Consumed*). Bấm `[ LÀM LẠI ]` sẽ ghi nhận một lần pha lại độc lập kèm lý do hỏng mẻ trà mà không làm sai lệch số ly của khách.
- **Đóng gói & Bàn giao:** Trạng thái `[ ĐÃ SẴN SÀNG ]` gửi thông báo SSE đến màn hình khách; trạng thái `[ BÀN GIAO ]` hoàn tất chu trình tại quầy.

---

### 4.4. Phân Hệ Quản Trị Hệ Thống & CMS Trang Chủ (Admin & CMS Builder)

Thiết kế trang quản trị thanh lịch, cấu trúc thanh bên (Sidebar) thu gọn, sử dụng tông xám ấm và trắng sáng của Swiss Luxury giúp quản trị viên tập trung xử lý công việc.

```
+-----------------------------------------------------------------------------------+
| [ VÉRITÉ ADMIN ]   [ Tìm kiếm ]                       🔔 Thông báo   👤 Quản Trị Viên|
+-----------------+-----------------------------------------------------------------+
| • Tổng Quan     | CMS BUILDER TRANG CHỦ · PHIÊN BẢN V3.2 (ĐÃ XUẤT BẢN)             |
| • Catalog & Menu| +---------------------+-----------------------+----------------+|
| • Đơn Hàng      | | CÂY SECTION         | CANVAS XEM TRƯỚC      | BẢNG THUỘC TÍNH||
| • CMS Trang Chủ | |---------------------| [Desktop][Tablet][Mob]|----------------||
| • Kho & BOM     | | 1. Hero Banner      | VÉRITÉ                | Tiêu đề chính: ||
| • Khách Hàng    | | 2. Bộ Sưu Tập Món   | Sự chuẩn mực tối giản | "Sự chuẩn mực" ||
| • Báo Cáo       | | 3. Khối Thổ Nhưỡng  | trong nghệ thuật...   |                ||
| • Cài Đặt       | | 4. FAQ & Chân Trang |                       | Ảnh nền:       ||
|                 | |                     | [ + Thêm Section ]    | oolong_hero.jpg||
|                 | | [ Sắp xếp kéo thả ] |                       | [ LƯU BẢN NHÁP]||
|                 | | [ + Thêm mới ]      |                       | [ XUẤT BẢN ]   ||
+-----------------+---------------------+-----------------------+----------------+|
```

#### Quy chuẩn CMS Trang Chủ:
- **Bố cục 3 vùng độc lập:**
  1. *Cột trái:* Danh sách các Section trang chủ (bật/tắt, kéo thả thay đổi thứ tự).
  2. *Khung giữa:* Canvas xem trước trực quan (Desktop / Tablet / Mobile) phản ánh đúng 100% giao diện thực tế.
  3. *Cột phải (Inspector):* Chỉnh sửa tiêu đề, mô tả, hình ảnh từ thư viện media, liên kết CTA, thiết lập lịch xuất bản tự động.
- **Quy trình xuất bản an toàn (Safe Publishing Pipeline):**
  `Chỉnh sửa ➔ Lưu bản nháp (Draft) ➔ Kiểm tra xung đột đồng thời ➔ Xem trước (Preview) ➔ Xác nhận xuất bản nguyên tử (Atomic Publish)`.
- **Lịch sử phiên bản & Rollback:** Cho phép khôi phục phiên bản trang chủ trước đó trong 1 cú nhấp chuột nếu bản mới gặp sự cố nội dung.
- **Ràng buộc nghiệp vụ:** Tuyệt đối không cho phép sửa đổi giá bán sản phẩm trong CMS trang chủ (giá chỉ được chỉnh sửa trong phân hệ Catalog có phê duyệt).

---

### 4.5. Phân Hệ Quản Lý Kho & Công Thức Định Lượng (Inventory & BOM)

Theo dõi chặt chẽ nguyên liệu trà, sữa, đường, topping theo đúng kiến trúc số dư bất biến (Immutable Ledger) đã cam kết trong Proposal P0.

```
+-----------------------------------------------------------------------------------+
| KHO NGUYÊN LIỆU · CỬA HÀNG SỐ 01                           [ + NHẬP KHO ] [ KIỂM KÊ ]|
+-----------------------------------------------------------------------------------+
| NGUYÊN LIỆU              ĐƠN VỊ   TỒN THỰC   ĐANG GIỮ   KHẢ DỤNG   TRẠNG THÁI     |
|-----------------------------------------------------------------------------------|
| Lá Trà Shan Tuyết Tây CL  gram     12.500     1.200      11.300     Bình thường    |
| Sữa Tươi Thanh Trùng ĐL   ml       45.000     3.500      41.500     Bình thường    |
| Hạt Sen Huế Ninh Đường    gram      4.200       800       3.400     Bình thường    |
| Bột Trà Xanh Uji Kyoto    gram      1.100       450         650     ⚠️ SẮP HẾT     |
| Trân Châu Hoàng Kim       gram      8.000     1.600       6.400     Bình thường    |
+-----------------------------------------------------------------------------------+
| CÔNG THỨC ĐỊNH LƯỢNG (BOM) · Ô LONG SEN VÀNG TUYẾT SƠN (SIZE L - V2.1)            |
| • Lá Trà Shan Tuyết: 18g · Nước sôi 92°C: 250ml · Hạt Sen Tươi: 40g · Sữa Sen: 80ml|
| [ CHỈNH SỬA CÔNG THỨC CÓ PHIÊN BẢN ]   [ XEM LỊCH SỬ BIẾN ĐỘNG (LEDGER AUDIT) ]    |
+-----------------------------------------------------------------------------------+
```

#### Quy tắc hiển thị 3 trạng thái tồn kho:
1. **Tồn thực (OnHand):** Lượng thực tế đang có trong kho cửa hàng.
2. **Tồn giữ (Reserved):** Lượng nguyên liệu đã bị khóa cho các đơn hàng vừa tiếp nhận hoặc đang pha chế.
3. **Tồn khả dụng (Available):** Bằng `Tồn thực - Tồn giữ`. Khi Tồn khả dụng về 0, hệ thống tự động khóa bán món trên Storefront và POS.

---

### 4.6. Phân Hệ Báo Cáo & Phân Tích Kinh Doanh (Analytics & Ledger)

Thiết kế biểu đồ tối giản, chính xác, không dùng biểu đồ 3D gây biến dạng dữ liệu.

```
+-----------------------------------------------------------------------------------+
| TỔNG QUAN DOANH THU & ĐỐI SOÁT TÀI CHÍNH · THÁNG 11/2026         [ KỲ: HÔM NAY ▾ ]|
+-----------------------------------------------------------------------------------+
| DOANH THU GỘP       TIỀN THỰC THU       HOÀN TIỀN           TIỀN MẶT TẠI QUẦY     |
| 28.640.000 ₫        26.450.000 ₫        450.000 ₫           8.200.000 ₫           |
| (142 Đơn hàng)      (Đã trừ chiết khấu) (03 Ly hủy trước pha) (Đã khớp sổ ca POS) |
+-----------------------------------------------------------------------------------+
| PHỄU CHUYỂN ĐỔI (STOREFRONT FUNNEL)                                               |
| Xem Món (1.820) ➔ Thêm Giỏ (450) ➔ Checkout (210) ➔ Đặt Đơn (152) ➔ Thành Công(142)|
| Tỷ lệ hoàn tất phễu: 7.8% · Tỷ lệ hủy đơn: 1.2%                                   |
+-----------------------------------------------------------------------------------+
```

- Phân tách rõ ràng giữa **Doanh thu niêm yết**, **Chiết khấu coupon**, **Doanh thu thực thu** và **Tiền hoàn**.
- Phân bổ chiết khấu xuống từng dòng và từng ly theo phương pháp phần dư lớn nhất của Proposal P0.

---

### 4.7. Phân Hệ Khách Hàng, Chăm Sóc & Quyền Riêng Tư (CRM & Privacy)

Tuân thủ nghiêm ngặt Luật Bảo vệ Dữ liệu Cá nhân và Nghị định của Chính phủ:
- **Sổ Quản Lý Đồng Ý (Consent Ledger):** Ghi nhận chi tiết lịch sử khách hàng đồng ý/rút đồng ý đối với từng mục đích (tiếp thị, phân tích, liên hệ đơn hàng). Mặc định các mục đích tùy chọn luôn tắt.
- **Quyền Dữ Liệu Khách Hàng:** Giao diện cho phép xuất dữ liệu cá nhân hoặc ẩn danh hóa/xóa dữ liệu theo yêu cầu chính đáng của khách.
- **Trung Tâm Chăm Sóc Khách Hàng:** Quản lý yêu cầu hỗ trợ (Ticket), gắn nhãn mức độ ưu tiên, theo dõi thời hạn xử lý SLA độc lập với nghiệp vụ hoàn tiền tài chính.

---

## 5. TIÊU CHUẨN TIẾP CẬN & KHẢ NĂNG TƯƠNG THÍCH (ACCESSIBILITY & RESPONSIVE)

### 5.1. Tiêu Chuẩn Tiếp Cận WCAG 2.2 AA
- **Độ tương phản (Contrast Ratio):** Văn bản thông thường đạt tỷ lệ tương phản tối thiểu `4.5:1` so với màu nền. Văn bản lớn (≥ 24px) đạt tối thiểu `3:1`.
- **Thao tác hoàn toàn bằng bàn phím (Keyboard Accessible):** Mọi nút bấm, liên kết, ô nhập liệu và modal đều có thể điều hướng bằng phím `Tab`, kích hoạt bằng `Enter` / `Space`, và đóng bằng `Esc`.
- **Đường viền tiêu điểm (Focus Ring):** Hiển thị rõ ràng viền `2px solid #1E3F32` với khoảng cách `offset 2px` khi người dùng điều hướng bằng bàn phím.
- **Văn bản thay thế (Alt Text):** 100% hình ảnh đồ uống và nguyên liệu đều có thẻ `alt` mô tả trực quan ngắn gọn, dễ hiểu cho trình đọc màn hình (Screen Reader).

### 5.2. Khả Năng Co Giãn (Responsive Breakpoints)

| Thiết Bị | Viewport Rộng | Cấu Trúc Bố Cục | Padding Lề Ngoài |
| :--- | :--- | :--- | :--- |
| **Mobile Nhỏ** | `320px – 360px` | 1 Cột, nút full-width, menu ẩn trong drawer | `16px` |
| **Mobile Chuẩn** | `375px – 430px` (iPhone/Android) | 1 Cột, ảnh ly trà tỷ lệ 4:3, thanh giỏ hàng nổi chân trang | `20px` |
| **Tablet Dọc** | `768px – 834px` (iPad) | 2 Cột thực đơn, lưới linh hoạt | `24px` |
| **Tablet Ngang** | `1024px` (POS Counter) | 2 Cột tỷ lệ 65% / 35%, cố định khung hóa đơn | `32px` |
| **Desktop Chuẩn**| `1280px – 1440px` | Lưới 3 cột món, vùng nội dung tối đa 1280px | `48px` |
| **Màn Hình Lớn** | `≥ 1920px` | Canh giữa toàn bộ nội dung, lề tự động mở rộng | `64px` |

---

## 6. MA TRẬN TRẠNG THÁI GIAO DIỆN (STATE MATRIX)

Tất cả các thành phần tương tác trên mọi phân hệ bắt buộc phải có đầy đủ 8 trạng thái hiển thị chuẩn mực:

| Trạng Thái | Hành Vi Giao Diện | Quy Chuẩn Thiết Kế Swiss Luxury |
| :--- | :--- | :--- |
| **1. Khởi Tạo / Đang Tải (Loading)** | Hiển thị khung xương (Skeleton Loader) dạng sóng mờ nhẹ thay vì spinner giật lag. | Khung xám ngà `#EFEFEA` chuyển động gradient mượt, giữ nguyên chiều cao bố cục, chống giật layout (CLS = 0). |
| **2. Trống Dữ Liệu (Empty)** | Chưa có món trong giỏ, chưa có đơn hàng, kho hết dữ liệu. | Thông điệp trang nhã, phông chữ Newsreader mộc mạc, kèm nút dẫn tới hành động tiếp theo. |
| **3. Lỗi Người Dùng (Client Error)** | Nhập sai số điện thoại, chưa chọn kích cỡ bắt buộc, mã coupon sai. | Hiển thị dòng cảnh báo chữ màu đỏ trầm `#A32626` ngay dưới trường nhập, giữ nguyên toàn bộ dữ liệu đã nhập khác. |
| **4. Lỗi Hệ Thống / Mất Mạng (Offline / Timeout)** | Cổng thanh toán timeout, mất kết nối mạng tại quầy POS. | Hiển thị banner trạng thái "Đang kiểm tra kết nối", lưu tạm giao dịch offline, tuyệt đối không tự ý kết luận đơn thất bại. |
| **5. Thành Công (Success)** | Đặt đơn thành công, xuất bản CMS thành công. | Biểu tượng dấu tick tối giản, hiệu ứng chuyển cảnh mềm mại sang màn hình mã đơn hoặc timeline theo dõi. |
| **6. Vô Hiệu Hóa (Disabled)** | Nút thêm giỏ khi món tạm ngưng bán, nút thanh toán khi giỏ trống. | Giảm độ mờ xuống 40%, con trỏ chuột dạng `not-allowed`, có nhãn giải thích lý do khi hover. |
| **7. Đang Xác Minh (Pending / Verifying)** | Trạng thái cổng thanh toán online đang mở đối soát. | Thông điệp "Đang xác minh thanh toán" kèm nút kiểm tra lại trạng thái thủ công. |
| **8. Xung Đột Dữ Liệu (Conflict / Stale)** | Hai người cùng sửa một phiên bản CMS, hai khách cùng tranh suất coupon cuối. | Hộp thoại thông báo lịch sự "Dữ liệu đã được cập nhật bởi quản trị viên khác. Vui lòng làm mới để xem bản mới nhất". |

---

## 7. KẾT LUẬN & HƯỚNG DẪN TRIỂN KHAI

Tài liệu này là căn cứ kỹ thuật và mỹ thuật chính thức (Single Source of Truth) để đội ngũ kỹ sư Frontend, Backend và UI/UX Designer triển khai mã nguồn cho các gói công việc W04 (Thương hiệu & UI/UX), W09 (Website & CMS), W12 (Admin, POS & Pha chế) thuộc phạm vi P0.

- **Toàn bộ mã nguồn Demo tham chiếu:** Thư mục [demo/demo1-swiss-luxury/](file:///e:/Projec%20E-Commerce/demo/demo1-swiss-luxury/)
- **Toàn bộ hình ảnh tham chiếu chất lượng cao:** Thư mục [Doc final/screenshots/](file:///e:/Projec%20E-Commerce/Doc%20final/screenshots/)
- **Máy chủ kiểm thử trực quan cục bộ:** `http://localhost:3000/demo/index.html`
