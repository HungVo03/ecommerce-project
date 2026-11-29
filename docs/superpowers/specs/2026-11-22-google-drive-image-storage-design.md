# Thiết Kế Kỹ Thuật: Tích Hợp Lưu Trữ Ảnh Lên Google Drive & Lưu Liên Kết Vào Database

- **Ngày lập:** 22/11/2026
- **Phân hệ:** Backend (`apps/backend`) & Storefront/Backoffice (`apps/storefront`)
- **Nghiệp vụ liên quan:** Quản lý Đa Phương Tiện CMS (`M01–M03`), Quản lý Danh mục Món (`CatalogManager`), Lưu trữ dữ liệu (`media_assets`)
- **Phương án đã chọn:** Phương án 1 – Tích hợp Google Drive API (v3) qua Service Account & Lưu Direct Public URL vào PostgreSQL

---

## 1. Bối Cảnh & Động Cơ (Intent & Why)

Hiện tại, hệ thống quản trị sản phẩm và CMS đang sử dụng cơ chế mô phỏng tải ảnh (URL giả lập `https://storage.example/upload/...` hoặc ảnh mẫu Unsplash) và lưu khóa định danh nội bộ `media_assets.object_key`.

Người dùng mong muốn:
- Khi tải ảnh từ trang web quản trị (Backoffice: Quản lý món, Banner, CMS Content Studio), tệp ảnh thực tế sẽ được đưa trực tiếp lên một thư mục trên **Google Drive**.
- Hệ thống tự động tạo quyền xem công khai cho tệp và lưu lại đường dẫn URL trực tiếp (`public_url`) cùng mã tệp (`drive_file_id`) vào cơ sở dữ liệu (`media_assets`).
- Storefront và Backoffice sẽ trực tiếp gọi link ảnh này từ cơ sở dữ liệu để hiển thị hình ảnh sản phẩm, thực đơn và banner.

---

## 2. Mục Tiêu, Phi Mục Tiêu & Chống Mục Tiêu

### Mục tiêu (Goals)
1. **Google Drive Integration Service:** Xây dựng module dịch vụ Google Drive trên Backend (`GoogleDriveService`) xác thực qua Google Cloud Service Account (hoặc file cấu hình JSON/biến môi trường).
2. **Cơ chế tải lên trực tiếp (Multipart Form-Data Endpoint):**
   - Bổ sung endpoint `POST /api/v1/cms/media/upload-drive` cho phép nhận tệp nhị phân (`image/png`, `image/jpeg`, `image/webp`, `image/gif`) từ client.
   - Upload luồng dữ liệu (stream/buffer) lên Google Drive vào thư mục được chỉ định (`GOOGLE_DRIVE_FOLDER_ID`).
   - Cấp quyền đọc công khai cho tệp (`role: 'reader'`, `type: 'anyone'`).
   - Trích xuất đường dẫn xem ảnh trực tiếp dạng: `https://lh3.googleusercontent.com/d/{fileId}` (hoặc `https://drive.google.com/thumbnail?id={fileId}&sz=w1600` / `webContentLink`).
3. **Cập nhật Schema & Repository:**
   - Cập nhật bảng `media_assets`: bổ sung cột `public_url text`, `drive_file_id text`.
   - Các API truy vấn danh mục món (`/api/v1/catalog/products`) và thư viện ảnh (`/api/v1/cms/media`) trả về trực tiếp `imageUrl = public_url`.
4. **Tích hợp giao diện Backoffice:**
   - Cập nhật `CmsMediaManager.tsx` (Kho Đa Phương Tiện): khi người dùng chọn file ảnh, form sẽ tải tệp lên endpoint Google Drive mới, nhận về URL Drive và cập nhật danh sách ảnh.
   - Cập nhật `CatalogManager.tsx` (Quản lý món): hỗ trợ tải ảnh trực tiếp lên Drive ngay khi thêm/sửa món đồ uống.
5. **Cơ chế Fallback an toàn (Graceful Degradation):** Nếu chưa cấu hình Service Account key, hệ thống tự động ghi nhận cảnh báo và sinh URL an toàn thay vì làm sập ứng dụng.

### Phi mục tiêu (Non-goals)
- Không can thiệp hoặc thay đổi các quy trình nghiệp vụ đặt đơn, tính tiền, trừ kho BOM hay báo cáo tài chính.
- Không sử dụng OAuth2 ủy quyền theo tài khoản cá nhân từng nhân viên (tất cả ảnh dùng chung 1 Service Account của hệ thống cửa hàng).

### Chống mục tiêu (Anti-goals)
- Không để lộ khóa bí mật (`client_secret` hoặc `private_key` của Service Account) xuống trình duyệt phía Frontend. Toàn bộ xác thực Google Drive chỉ thực hiện tại Backend.
- Không lưu các file ảnh cục bộ trên ổ cứng server gây tràn dung lượng đĩa.
- Không làm gián đoạn các bài kiểm thử tự động hiện có (`integration-a01.mjs`).

---

## 3. Các Phương Án Đã Cân Nhắc (Approaches)

1. **Phương án 1 (ĐƯỢC CHỌN) - Google Drive API qua Service Account Backend:**
   - *Luồng:* Client gửi file lên Backend -> Backend upload lên Google Drive bằng Service Account -> Cấp quyền Anyone Reader -> Trả link Direct CDN -> Lưu DB.
   - *Ưu điểm:* Quản lý tập trung trên Google Drive, người quản trị có thể mở Drive xem ngay các ảnh đã up, bảo mật tuyệt đối thông tin xác thực.
   - *Lý do chọn:* Đáp ứng đúng 100% nguyện vọng của người dùng.

2. **Phương án 2 - Lưu ảnh trên Cloud Storage / CDN chuyên dụng (Cloudflare R2 / AWS S3):**
   - *Ưu điểm:* Không bị giới hạn rate-limit, tốc độ tải ảnh cực nhanh.
   - *Lý do loại:* Người dùng đã xác nhận chọn Phương án 1 để quản lý ảnh trên Drive.

---

## 4. Thiết Kế Chi Tiết Kiến Trúc & Dữ Liệu

### 4.1. Cơ sở dữ liệu (`database/011-google-drive-media.sql`)

Thêm trực tiếp cột lưu đường dẫn ảnh `image_url` vào các bảng dữ liệu hiện có trong dự án, **tuyệt đối không tạo thêm bảng mới**:

```sql
-- Thêm cột lưu đường dẫn ảnh Google Drive vào các bảng hiện có
ALTER TABLE media_assets 
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS drive_file_id text;

ALTER TABLE catalog_products 
  ADD COLUMN IF NOT EXISTS image_url text;

ALTER TABLE catalog_categories 
  ADD COLUMN IF NOT EXISTS image_url text;
```

### 4.2. Cấu hình Backend (`apps/backend`)

Các biến môi trường cần thiết (đặt trong `.env` hoặc cấu hình runtime):
- `GOOGLE_SERVICE_ACCOUNT_EMAIL`: Email của Google Cloud Service Account.
- `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`: Khóa riêng tư RSA (`-----BEGIN PRIVATE KEY...`).
- `GOOGLE_DRIVE_FOLDER_ID`: ID thư mục trên Google Drive (được chia sẻ quyền Editor cho Service Account).

### 4.3. API Endpoint mới

- **`POST /api/v1/cms/media/upload-drive`**:
  - Quyền truy cập: Yêu cầu quyền `cms.media.write` (Token nhân sự + CSRF).
  - Header: `Content-Type: multipart/form-data`.
  - Body: `file` (binary), `alt` (text), `source` (text).
  - Phản hồi thành công (201):
    ```json
    {
      "mediaId": "img_a1b2c3d4e5f6",
      "driveFileId": "1a2b3c4d5e6f7g8h9",
      "fileName": "tra-sua-oolong.webp",
      "publicUrl": "https://lh3.googleusercontent.com/d/1a2b3c4d5e6f7g8h9",
      "status": "READY"
    }
    ```

### 4.4. Cập nhật Frontend (`apps/storefront`)

- Trong `CmsMediaManager.tsx`:
  - Tại modal `Tải Lên Hình Ảnh Mới`, khi nhấn `Tải Lên & Xác Thực`, dùng `FormData` gọi `POST /api/v1/cms/media/upload-drive`.
  - Lưu trữ trực tiếp `publicUrl` để xem trước và chèn vào các khối Banner / Story / Bộ sưu tập.
- Trong `CatalogManager.tsx`:
  - Bổ sung nút chọn file ảnh cho món đồ uống. Khi chọn file, tự động tải lên Google Drive và điền `mediaId` cùng link xem trước.

---

## 5. Kế Hoạch Xác Minh & Kiểm Thử

1. **Kiểm thử Unit/Service:**
   - Dịch vụ `GoogleDriveService` xử lý đúng cấu hình xác thực, bắt lỗi file quá lớn hoặc lỗi kết nối mạng.
2. **Kiểm thử Tích hợp API:**
   - Thử nghiệm gọi endpoint tải file lên backend, kiểm tra bản ghi trong bảng `media_assets` có đầy đủ `public_url` và `drive_file_id`.
3. **Kiểm thử Hồi quy Toàn diện:**
   - Chạy bộ kiểm thử tự động `node integration-a01.mjs` đảm bảo không ảnh hưởng đến bất kỳ API nào từ A01 đến U13.
4. **Kiểm thử Giao diện Người dùng:**
   - Mở giao diện Backoffice, thực hiện tải file ảnh từ máy tính, kiểm tra ảnh hiển thị đúng bằng đường link Google Drive.
