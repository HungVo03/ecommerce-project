# Hướng Dẫn Cấu Hình Lưu Trữ Hình Ảnh Lên Google Drive

Hệ thống E-Commerce đã được tích hợp đầy đủ với **Google Drive**, hỗ trợ tải ảnh trực tiếp từ Backoffice lên Drive, cấp quyền đọc công khai tự động và lưu đường dẫn ảnh trực tiếp (`image_url`) vào cơ sở dữ liệu (các bảng `media_assets`, `catalog_products`, `catalog_categories`).

---

## 1. Trạng Thái Kết Nối Hiện Tại (Đã Hoàn Tất)

- **Tài khoản Google Drive:** `hvo2k31904@gmail.com`
- **Thư mục lưu trữ hình ảnh:** `CungTea_Media_Assets`
- **Mã thư mục (Folder ID):** `1Gmw_nCb9ch3OjLsSaqbUCEJqbk5pVOyX`
- **Trạng thái thư mục:** Đã chia sẻ công khai cho bất kỳ ai có liên kết đều có thể xem ảnh (`role: reader, type: anyone`).
- **File token xác thực:** Đã lưu tự động tại `C:\Users\HUNG VO\.gemini\antigravity\plugin_data\gdrive\token.json` (tự động làm mới khi hết hạn).

---

## 2. Các Phương Thức Xác Thực Được Hỗ Trợ

Backend (`GoogleDriveService`) hỗ trợ 3 cơ chế xác thực theo thứ tự ưu tiên:
1. **OAuth2 Plugin Token (Ưu tiên số 1 - Đang hoạt động):** Tự động nhận diện token từ tài khoản cá nhân `hvo2k31904@gmail.com` thông qua plugin Google Drive.
2. **Service Account Key (Ưu tiên số 2):** Cấu hình qua biến môi trường `GOOGLE_SERVICE_ACCOUNT_KEY` hoặc `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`.
3. **Chế độ Giả lập an toàn (Fallback):** Tự động sinh ID an toàn nếu chạy trong môi trường CI/CD không có kết nối mạng bên ngoài.

---

## 3. Cấu Hình Môi Trường Tùy Chọn (`apps/backend`)

Nếu triển khai lên máy chủ VPS hoặc Docker production không có plugin, bạn có thể truyền biến môi trường:

```env
# Thư mục Google Drive đích
GOOGLE_DRIVE_FOLDER_ID=1Gmw_nCb9ch3OjLsSaqbUCEJqbk5pVOyX

# Cấu hình Service Account (nếu dùng trên máy chủ độc lập)
GOOGLE_SERVICE_ACCOUNT_KEY=./config/credentials.json
```

---

## 4. API Endpoints

- **Tải ảnh trực tiếp lên Google Drive**: `POST /api/v1/cms/media/upload-drive`
  - Yêu cầu: Quyền `cms.media.write` (Staff Token + CSRF)
  - Payload: `{ fileName, contentType, base64Data, alt, source }`
  - Kết quả trả về:
    ```json
    {
      "mediaId": "img_0a1b2c3d4e5f6789",
      "driveFileId": "1Gmw_nCb9ch3OjLsSaqbUCEJqbk5pVOyX",
      "fileName": "tra_sua_oolong.webp",
      "publicUrl": "https://lh3.googleusercontent.com/d/1Gmw_nCb9ch3OjLsSaqbUCEJqbk5pVOyX",
      "status": "READY"
    }
    ```

- **Định dạng hiển thị trực tiếp**:
  Mỗi ảnh tải lên thành công sẽ có link CDN chuẩn của Google:
  `https://lh3.googleusercontent.com/d/{fileId}`
  Đường link này được lưu trực tiếp vào cột `image_url` của bảng `catalog_products`, `media_assets` và sẵn sàng hiển thị trên Storefront / Backoffice.
