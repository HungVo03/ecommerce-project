# Thiết Kế Chi Tiết: Tối Ưu Hóa & Tái Cấu Trúc Toàn Diện Phân Hệ Quản Trị CMS & Giao Diện Trang Chủ (CMS Content Studio)

- **Ngày lập:** 22/11/2026
- **Phân hệ:** Backoffice · Quản Trị CMS & Đa Phương Tiện (`CmsMediaManager.tsx`, mã M01–M11)
- **Phong cách thiết kế:** Swiss Modern Luxury (Tối giản đương đại, thanh lịch, khoảng trắng có chủ đích, chuẩn mực WCAG 2.2 AA)
- **Mô hình kiến trúc:** Split Visual Builder (Mô hình 2 cột trực quan chuẩn Shopify Theme Editor & Sanity Studio)
- **Phương án đã chọn:** Phương án 1 – Trình Biên Tập Tách Đôi Trực Quan (Split Visual Builder)

---

## 1. Bối Cảnh & Động Cơ (Intent & Why)

Màn hình **Quản Trị CMS & Đa Phương Tiện** (`CMS Trang Chủ & Bản Nháp`) là công cụ chính để ban giám đốc, quản lý cửa hàng và bộ phận tiếp thị quản lý diện mạo website khách hàng (Storefront). Tuy nhiên, giao diện hiện tại gặp các vấn đề lớn gây rối mắt và cản trở người dùng:

1. **Tràn ngập mã nghiệm thu kỹ thuật:** Các mã kiểm thử nội bộ như `M01 — M11 Triển khai chuẩn`, `(M04)`, `(M05)`, `(M06)`, `(M07)`, `Section Type: HERO_SPLIT`, `EYEBROW BADGE`, `STORY_QUOTE` hiển thị dày đặc, khiến người dùng không hiểu trang đang làm gì.
2. **Nhân đôi nút bấm & Thanh điều khiển thừa thãi:** Nút "Lưu Bản Nháp" và "XUẤT BẢN LIVE" xuất hiện đồng thời ở cả thanh tiêu đề chính và thanh phụ bên dưới.
3. **Mô hình nhập liệu thô (Lack of Visual Context):** Người dùng phải nhập liệu mù quáng vào các ô form cơ sở dữ liệu dài dằng dặc mà không nhìn thấy sự liên kết với giao diện trang chủ thực tế.
4. **Chọn ảnh thủ công bất tiện:** Người dùng phải copy/paste link ảnh URL thay vì nhấp chọn trực quan từ Thư viện Media sẵn có.

**Mục tiêu:** Tái thiết kế toàn diện trang thành một **Content Studio** đẳng cấp, trực quan, chuyên nghiệp theo phong cách Swiss Modern Luxury, cho phép bất kỳ nhân viên nào cũng hiểu ngay công năng và biên tập trang chủ dễ dàng chỉ trong vài phút.

---

## 2. Mục Tiêu, Phi Mục Tiêu & Chống Mục Tiêu

### Mục tiêu (Goals)
1. **Thiết lập bố cục Split Visual Builder 2 cột cân xứng:**
   - **Cột trái (42% chiều rộng):** Trình biên tập nội dung dạng Accordion thông minh theo 3 khối trọng tâm (*Banner Chính Đầu Trang*, *Bộ Sưu Tập Món*, *Câu Chuyện Di Sản*), sử dụng 100% từ ngữ kinh doanh thuần Việt thân thiện.
   - **Cột phải (58% chiều rộng):** Canvas xem trước trực tiếp (Live Interactive Preview Canvas) phản ánh chính xác 100% website thật, có công cụ chuyển đổi tức thì giữa màn hình **Máy tính (Desktop)** và **Điện thoại (Mobile)**.
2. **Loại bỏ triệt để các mã kỹ thuật nội bộ:** Xóa toàn bộ các ký hiệu `(M01)` đến `(M11)`, các tên biến database kỹ thuật (`HERO_SPLIT`, `SUBLINE`, `EYEBROW`); thay bằng nhãn mô tả dễ hiểu như "Nhãn phụ", "Tiêu đề nổi bật", "Đoạn mô tả ngắn", "Nút hành động".
3. **Trải nghiệm chọn ảnh 1-chạm (Visual Media Picker Modal):** Bổ sung nút "Chọn từ thư viện ảnh" trực tiếp cạnh các trường ảnh, mở popup chọn ảnh có sẵn chỉ với 1 cú click.
4. **Hợp nhất thanh tác vụ (Unified Action Header):** Gom toàn bộ các nút *Lưu Nháp*, *Xem Trước*, *Xuất Bản Trực Tiếp* lên thanh tác vụ trên cùng với chỉ báo trạng thái trực quan: `Đang sửa Bản Nháp vX • Website thực tế đang chạy: Bản vY`.
5. **Đồng bộ hóa 2 Tab còn lại:** Nâng cấp tab *Kho Đa Phương Tiện* (tìm kiếm, tải ảnh kéo thả, gắn thẻ vị trí) và tab *Lịch Sử & Rollback* (bảng lịch sử bất biến, nút khôi phục phiên bản rõ ràng).

### Phi mục tiêu (Non-goals)
- Không làm thay đổi cấu trúc API backend hoặc endpoints REST `/api/v1/content/*` và `/api/v1/media/*`.
- Không làm sai lệch định dạng JSON lưu trữ của `HomepageDraft` và `HomeRevision`.

### Chống mục tiêu (Anti-goals)
- Tuyệt đối không giữ lại bất kỳ nhãn kiểm thử hoặc mã code kỹ thuật nào trên UI.
- Không để xảy ra tình trạng các nút bấm trùng lặp ở nhiều cấp giao diện.
- Không làm giật lag hay gián đoạn trải nghiệm khi người dùng gõ phím cập nhật nội dung xem trước.

---

## 3. Các Phương Án Đã Cân Nhắc (Approaches)

1. **Phương án 1: Trình Biên Tập Tách Đôi Trực Quan - Split Visual Builder (ĐƯỢC CHỌN):**
   - *Mô tả:* Cột trái biên tập các khối nội dung, cột phải xem trước Live Canvas có chuyển đổi Desktop/Mobile, đồng bộ tức thì mọi thao tác gõ phím.
   - *Ưu điểm:* Trực quan tối đa, tiệm cận trải nghiệm của các hệ thống hàng đầu thế giới (Shopify, Webflow), giảm thiểu 80% số bước thao tác thừa.
   - *Lý do chọn:* Người dùng trực tiếp phê duyệt và hoàn toàn phù hợp đặc tả thiết kế Swiss Modern Luxury.

2. **Phương án 2: Bố Cục Thẻ Tuần Tự (Tabbed Form Focus):**
   - *Mô tả:* Giữ bố cục 1 cột cuộn dọc, làm sạch mã kỹ thuật và dùng Modal pop-up để xem trước.
   - *Nhược điểm:* Phải mở/đóng modal liên tục để kiểm tra kết quả, trải nghiệm biên tập bị ngắt quãng.

---

## 4. Đặc Tả Chi Tiết Giao Diện & Tính Năng

### 4.1. Thanh Tiêu Đề & Tác Vụ Chung (Header & Universal Action Strip)
- **Tiêu đề phân hệ:** `Quản Trị CMS & Giao Diện Trang Chủ`.
- **Mô tả ngắn:** `Biên tập hình ảnh, thông điệp nổi bật trên website khách hàng và kiểm soát lịch sử xuất bản.`
- **Huy hiệu trạng thái trực quan:**
  - Chấm tròn xanh phát sáng nhịp nhàng: `Trang web đang chạy: Bản v{publishedVersion}`.
  - Nhãn hổ phách nhã nhặn: `Đang biên tập: Bản Nháp v{draftVersion}` kèm ngày giờ cập nhật gần nhất.
- **Nhóm nút tác vụ duy nhất:**
  - Nút `[ Lưu Bản Nháp ]`: Lưu nhanh trạng thái biên tập hiện tại vào cơ sở dữ liệu.
  - Nút `[ Xem Trước Toàn Màn Hình ]`: Mở chế độ duyệt web thử nghiệm toàn màn hình.
  - Nút `[ XUẤT BẢN TRỰC TIẾP ]` (Màu đen tuyền Swiss Dark): Mở modal xác nhận an toàn trước khi đẩy dữ liệu lên trang chủ chính thức của khách.

### 4.2. Hệ Thống 3 Tab Chức Năng Chính
1. **Biên Tập Trang Chủ (Visual Builder):** Nơi làm việc chính với mô hình 2 cột (Editor + Live Canvas).
2. **Kho Ảnh & Đa Phương Tiện:** Thư viện quản lý các tệp ảnh chất lượng cao WebP, hỗ trợ tải ảnh mới, tìm kiếm, lọc theo vị trí và xem kích thước.
3. **Lịch Sử Phiên Bản & Khôi Phục (Rollback):** Sổ lưu trữ các lần xuất bản bất biến, cho phép khôi phục về bất kỳ phiên bản nào trong quá khứ chỉ với 1 cú click.

### 4.3. Cột Trái: Trình Biên Tập Nội Dung Theo Khối (Section Inspector)
Chia thành 3 khối điều khiển độc lập dạng Accordion có icon trang nhã:
- **Khối 1: Banner Chính Đầu Trang (Hero Banner)**
  - *Nhãn phụ / Lời tựa:* Nhập thông điệp nhỏ mở đầu (Ví dụ: `VERITÉ TEA • BỘ SƯU TẬP MÙA THU 2026`).
  - *Tiêu đề nổi bật (Hero Headline):* Tiêu đề lớn thu hút khách hàng.
  - *Đoạn giới thiệu ngắn:* Mô tả triết lý trà hoặc ưu đãi chính.
  - *Nút hành động (CTA):* Tên nút bấm (Ví dụ: `Khám Phá Menu`) và Đường dẫn đích (`/menu`).
  - *Hình ảnh nền Banner:* Hiển thị xem trước ảnh nhỏ, ô link ảnh và nút `[ Chọn từ Thư Viện Ảnh ]`.
- **Khối 2: Bộ Sưu Tập Món Trà Nổi Bật (Featured Teas)**
  - *Tiêu đề & Nhãn bộ sưu tập:* Đặt tên cho cụm món ghim trên trang chủ.
  - *Danh sách thẻ món:* Hiển thị danh sách các món đặc trưng có ảnh thu nhỏ, tên món, giá tiền và nút Chỉnh sửa / Xóa / Thêm món mới.
- **Khối 3: Câu Chuyện Di Sản Thương Hiệu (Brand Story)**
  - *Tiêu đề khối & Châm ngôn triết lý (Quote).*
  - *Nội dung thuyết minh về thổ nhưỡng và quy trình làm trà.*

### 4.4. Cột Phải: Khung Xem Trước Trực Quan Thời Gian Thực (Live Preview Canvas)
- **Thanh điều khiển thiết bị (Device Switcher):**
  - Chế độ `Máy Tính (Desktop)`: Mô phỏng tỷ lệ khung nhìn màn hình rộng 16:9 với thanh điều hướng tối giản của Storefront.
  - Chế độ `Điện Thoại (Mobile)`: Mô phỏng khung nhìn dọc tỷ lệ chuẩn điện thoại (iPhone 390px), giúp kiểm tra tính hiển thị di động.
- **Tính năng đồng bộ tức thời:** Mọi thay đổi ở form bên trái (tiêu đề, lời tựa, ảnh) lập tức hiển thị trên Canvas mượt mà, không cần tải lại trang.

### 4.5. Hộp Thoại Hỗ Trợ (Modals)
- **Modal Chọn Ảnh Nhanh (Quick Media Picker):** Lưới ảnh từ thư viện cho phép nhấp chọn và áp dụng ngay vào trường ảnh đang chỉnh sửa.
- **Modal Tải Ảnh Mới:** Tải tệp kéo thả trực quan, tự động kiểm tra kích thước và gắn thẻ vị trí.
- **Modal Xác Nhận Xuất Bản & Rollback:** Cảnh báo an toàn, tóm tắt nội dung thay đổi trước khi ghi đè trang web chính thức.
