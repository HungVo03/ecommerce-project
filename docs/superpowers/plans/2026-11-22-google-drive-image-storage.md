# Google Drive Image Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tích hợp tải ảnh lên Google Drive qua Google Drive API (v3), tự động cấp quyền đọc công khai, lưu liên kết ảnh trực tiếp (`public_url`) và `drive_file_id` vào cơ sở dữ liệu (`media_assets`), đồng thời cập nhật giao diện Backoffice để hiển thị và chọn ảnh từ Drive.

**Architecture:** 
- Phía Backend: Xây dựng `GoogleDriveService` trong `apps/backend/src/platform/` để thực hiện xác thực Service Account JWT và tải file lên Google Drive REST API v3. Thêm endpoint `POST /api/v1/cms/media/upload-drive` trong `cms.controller.ts` để nhận tệp ảnh, upload lên Drive, lưu bản ghi vào `media_assets` với trạng thái `READY` và trả về `publicUrl`. Cập nhật `catalog.repository.ts` và `content.repository.ts` để đọc và trả về `public_url`.
- Phía Database: Tạo migration `database/011-google-drive-media.sql` bổ sung cột `public_url text` và `drive_file_id text` cho bảng `media_assets`.
- Phía Frontend: Nâng cấp `CmsMediaManager.tsx` và `CatalogManager.tsx` để hỗ trợ tải ảnh trực tiếp từ máy tính lên Google Drive và điền URL xem ảnh.

**Tech Stack:** TypeScript, NestJS 11, Express 5, PostgreSQL (`pg`), Google Drive API v3 (REST / Service Account JWT), Next.js 15, React, Tailwind CSS.

**Spec:** `docs/superpowers/specs/2026-11-22-google-drive-image-storage-design.md`

## Global Constraints

- Backend chạy trên Node.js 20+ và NestJS 11 với cổng mặc định 55440.
- PostgreSQL schema phải tương thích và không phá vỡ bất kỳ ràng buộc khóa ngoại nào từ `001-access.sql` đến `010-performance-indexes.sql`.
- Bảo mật: Không bao giờ để lộ Google Cloud Service Account Private Key xuống client. Toàn bộ upload và cấu hình token diễn ra tại server.
- Fallback an toàn: Khi môi trường chưa có `GOOGLE_SERVICE_ACCOUNT_KEY` hoặc `GOOGLE_SERVICE_ACCOUNT_EMAIL`, hệ thống tự động chạy chế độ giả lập an toàn (Simulated Google Drive URL) thay vì làm gián đoạn hệ thống.
- Bộ kiểm thử `node integration-a01.mjs` phải đạt 100% PASS sau khi hoàn tất.

## Review Focus

1. **Tệp rỗng hoặc định dạng không phải ảnh**: Hệ thống phải từ chối (HTTP 400 `VALIDATION_ERROR`) nếu file không có nội dung hoặc dung lượng vượt quá 15MB.
2. **Thiếu quyền hạn nhân sự**: Chỉ tài khoản có quyền `cms.media.write` cùng CSRF hợp lệ mới được upload ảnh lên Drive (HTTP 403 `FORBIDDEN`).
3. **Mạng ngoài / Google Drive API lỗi kết nối**: Bắt lỗi kết nối ngoại lệ, trả mã HTTP 502 / 500 kèm thông điệp rõ ràng, không để rò rỉ stack trace.
4. **URL ảnh trả về chuẩn hiển thị trên Web**: URL trả về phải có định dạng `https://lh3.googleusercontent.com/d/{fileId}` để các thẻ `<img>` của Storefront/Backoffice tải ảnh trực tiếp mà không bị lỗi xác thực cookie.
5. **Đồng bộ hóa dữ liệu danh mục**: Khi một sản phẩm được gán `image_id`, các truy vấn danh mục (`/api/v1/catalog/products`) phải trả về `imageUrl` trỏ tới `public_url` từ Google Drive.

---

### Task 1: Database Migration Cho Các Bảng Lưu Ảnh Hiện Có

**Files:**
- Create: `Sources/database/011-google-drive-media.sql`
- Modify: `Sources/apps/backend/integration-a01.mjs:29-30`

**Interfaces:**
- Consumes: Các bảng hiện có `media_assets`, `catalog_products`, `catalog_categories`
- Produces: Cột `image_url text` và `drive_file_id text` trên `media_assets`, `image_url text` trên `catalog_products` và `catalog_categories` (không tạo bảng mới)

- [ ] **Step 1: Tạo file migration `011-google-drive-media.sql`**
Tạo file `Sources/database/011-google-drive-media.sql` thêm cột trực tiếp vào các bảng hiện có:
```sql
ALTER TABLE media_assets 
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS drive_file_id text;

ALTER TABLE catalog_products 
  ADD COLUMN IF NOT EXISTS image_url text;

ALTER TABLE catalog_categories 
  ADD COLUMN IF NOT EXISTS image_url text;
```

- [ ] **Step 2: Cập nhật `integration-a01.mjs` để nạp migration 011**
Thêm lệnh chạy migration 011 ngay sau migration 010 trong `Sources/apps/backend/integration-a01.mjs`.

- [ ] **Step 3: Kiểm tra migration với PostgreSQL**
Chạy: `node Sources/apps/backend/integration-a01.mjs` (kiểm tra phần khởi tạo schema không có lỗi).
Expected: PASS nạp 011-google-drive-media.sql thành công.

- [ ] **Step 4: Commit**
```bash
git add Sources/database/011-google-drive-media.sql Sources/apps/backend/integration-a01.mjs
git commit -m "feat(db): add public_url and drive_file_id columns to media_assets"
```

---

### Task 2: Xây Dựng `GoogleDriveService` Trên Backend

**Files:**
- Create: `Sources/apps/backend/src/platform/google-drive.service.ts`
- Create: `Sources/apps/backend/src/platform/google-drive.service.test.ts`

**Interfaces:**
- Consumes: `process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL`, `process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `process.env.GOOGLE_DRIVE_FOLDER_ID`
- Produces: `GoogleDriveService.uploadFile({ fileName, contentType, buffer }): Promise<{ fileId: string; publicUrl: string; webViewLink: string }>`

- [ ] **Step 1: Viết bài kiểm thử đơn vị cho `GoogleDriveService`**
Tạo file `Sources/apps/backend/src/platform/google-drive.service.test.ts` kiểm thử:
- Sinh URL xem ảnh chuẩn `https://lh3.googleusercontent.com/d/{fileId}`
- Hoạt động ổn định ở chế độ giả lập (khi chưa cấu hình Service Account key)
- Bắt lỗi khi buffer rỗng hoặc fileName không hợp lệ.

- [ ] **Step 2: Chạy kiểm thử để xác nhận thất bại**
Chạy: `pnpm --dir Sources/apps/backend exec tsx Sources/apps/backend/src/platform/google-drive.service.test.ts` (hoặc `node --test`).
Expected: FAIL do service chưa được định nghĩa.

- [ ] **Step 3: Triển khai `GoogleDriveService` trong `Sources/apps/backend/src/platform/google-drive.service.ts`**
- Xác thực Service Account bằng chuẩn JWT RSA-SHA256 (sử dụng thư viện `node:crypto` có sẵn).
- Lấy `access_token` từ `https://oauth2.googleapis.com/token`.
- Tải file lên `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`.
- Đặt quyền xem công khai `POST https://www.googleapis.com/drive/v3/files/{fileId}/permissions` với `role: 'reader'`, `type: 'anyone'`.
- Trả về đối tượng `{ fileId, publicUrl, webViewLink }`.
- Nếu không có biến môi trường credentials, fallback sinh mock ID `gdrive_mock_...` và trả về URL xem trực tiếp.

- [ ] **Step 4: Chạy kiểm thử đơn vị để xác nhận thành công**
Chạy: `pnpm --dir Sources/apps/backend exec tsx Sources/apps/backend/src/platform/google-drive.service.test.ts`
Expected: PASS toàn bộ các test case.

- [ ] **Step 5: Commit**
```bash
git add Sources/apps/backend/src/platform/google-drive.service.ts Sources/apps/backend/src/platform/google-drive.service.test.ts
git commit -m "feat(platform): implement GoogleDriveService with JWT auth and graceful fallback"
```

---

### Task 3: Tích Hợp Upload Google Drive Vào Content Module & Catalog Repository

**Files:**
- Modify: `Sources/apps/backend/src/modules/content/content.service.ts`
- Modify: `Sources/apps/backend/src/modules/content/content.repository.ts`
- Modify: `Sources/apps/backend/src/modules/content/cms.controller.ts`
- Modify: `Sources/apps/backend/src/modules/catalog/catalog.repository.ts`

**Interfaces:**
- Consumes: `GoogleDriveService.uploadFile`
- Produces: Endpoint `POST /api/v1/cms/media/upload-drive` nhận tệp, lưu DB và trả về `{ mediaId, driveFileId, fileName, publicUrl, status }`

- [ ] **Step 1: Cập nhật `content.repository.ts`, `catalog.repository.ts` và `save-product.workflow.ts`**
- Trong `content.repository.ts`:
  - `listMedia`: Lấy `image_url` từ `media_assets`, nếu có trả về `url = r.image_url`, ngược lại fallback `/api/v1/media/${r.id}`.
- Trong `catalog.repository.ts`:
  - `listProducts` và `getProductBySlug`: Đọc trực tiếp `p.image_url` (hoặc fallback `m.image_url`) và gán vào `imageUrl`.
- Trong `save-product.workflow.ts`:
  - Hỗ trợ lưu trực tiếp `image_url` vào bảng `catalog_products`.

- [ ] **Step 2: Thêm phương thức `uploadDriveMedia` vào `content.service.ts`**
- Nhận token nhân sự, csrf, file info (`fileName`, `contentType`, `buffer`, `alt`, `source`).
- Kiểm tra quyền `cms.media.write` qua `AccessService.authorizeWrite`.
- Gọi `GoogleDriveService.uploadFile` để đưa tệp lên Google Drive.
- Lưu vào bảng `media_assets` với `status = 'READY'`, `image_url`, `drive_file_id`.
- Trả về chi tiết media asset đã sẵn sàng sử dụng.

- [ ] **Step 3: Khai báo endpoint `POST /api/v1/cms/media/upload-drive` trong `cms.controller.ts`**
- Hỗ trợ nhận cả `multipart/form-data` hoặc JSON base64 payload `{ fileName, contentType, base64Data, alt, source }`.
- Validate định dạng ảnh và giới hạn kích thước tối đa 15MB.
- Trả về status HTTP 201 cùng dữ liệu đã lưu.

- [ ] **Step 4: Bổ sung ca kiểm thử cho `upload-drive` trong `integration-a01.mjs`**
Thêm bài kiểm thử gọi `POST /api/v1/cms/media/upload-drive` với staff token và CSRF hợp lệ, xác thực:
- Trả về status 201
- Có `mediaId`, `driveFileId`, `publicUrl`
- Kiểm tra `media_assets` trong DB chứa đúng `public_url` và `drive_file_id`.

- [ ] **Step 5: Chạy `integration-a01.mjs` xác nhận toàn bộ test PASS**
Chạy: `node Sources/apps/backend/integration-a01.mjs`
Expected: PASS 100% tất cả các bài kiểm thử.

- [ ] **Step 6: Commit**
```bash
git add Sources/apps/backend/src/modules/content/ Sources/apps/backend/src/modules/catalog/ Sources/apps/backend/integration-a01.mjs
git commit -m "feat(cms): add Google Drive direct upload endpoint and public URL mapping"
```

---

### Task 4: Nâng Cấp Giao Diện Backoffice (CMS Media Manager & Catalog Manager)

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/components/CmsMediaManager.tsx`
- Modify: `Sources/apps/storefront/app/backoffice/components/CatalogManager.tsx`

**Interfaces:**
- Consumes: Endpoint `POST /api/v1/cms/media/upload-drive`
- Produces: Giao diện tải ảnh trực tiếp lên Google Drive với thanh tiến trình, hiển thị URL Drive và gán ảnh vào sản phẩm/CMS.

- [ ] **Step 1: Cập nhật `CmsMediaManager.tsx`**
- Trong modal Tải Lên Media (`uploadModalOpen`):
  - Chuyển luồng `handleUploadSubmit`: thay vì gọi M01/M02 mô phỏng, gửi dữ liệu file trực tiếp tới `/api/v1/cms/media/upload-drive`.
  - Nhận về `publicUrl` từ Google Drive và thêm vào danh sách media hiển thị.
  - Hiển thị nhãn chỉ báo "Đã lưu trữ trên Google Drive" kèm link mở xem tệp trên Drive.

- [ ] **Step 2: Cập nhật `CatalogManager.tsx`**
- Trong modal Thêm / Sửa món đồ uống:
  - Bổ sung nút chọn tệp ảnh "Tải ảnh lên Google Drive" cạnh ô nhập `imageId`.
  - Khi người dùng chọn file, tự động tải lên `/api/v1/cms/media/upload-drive`, cập nhật `imageId` thành `mediaId` vừa tạo và hiển thị ảnh xem trước ngay lập tức.

- [ ] **Step 3: Kiểm tra biên dịch storefront**
Chạy: `pnpm --dir Sources/apps/storefront build` hoặc `pnpm --dir Sources/apps/storefront lint`
Expected: Build thành công không có lỗi cú pháp hay TypeScript.

- [ ] **Step 4: Commit**
```bash
git add Sources/apps/storefront/app/backoffice/components/CmsMediaManager.tsx Sources/apps/storefront/app/backoffice/components/CatalogManager.tsx
git commit -m "feat(storefront): integrate Google Drive image upload in CMS and Catalog managers"
```

---

### Task 5: Xác Minh Toàn Diện & Cập Nhật Tài Liệu Dự Án

**Files:**
- Modify: `Sources/PROJECT_MAP.md`
- Documentation: `Sources/deploy/google-drive-setup.md` (hướng dẫn cấu hình Service Account key và Folder ID)

- [ ] **Step 1: Tạo tài liệu hướng dẫn cấu hình `Sources/deploy/google-drive-setup.md`**
Ghi rõ 4 bước cụ thể để người dùng đưa credentials thật vào hệ thống:
1. Tạo Service Account trên Google Cloud Console và bật Google Drive API.
2. Tải file khóa JSON (Service Account Key).
3. Tạo thư mục trên Google Drive và chia sẻ (Share) quyền "Editor" cho email của Service Account.
4. Điền các biến môi trường vào file cấu hình.

- [ ] **Step 2: Cập nhật `Sources/PROJECT_MAP.md`**
Cập nhật phân hệ CMS & Đa phương tiện ghi nhận tính năng lưu trữ Google Drive.

- [ ] **Step 3: Chạy lại toàn bộ bộ kiểm thử tích hợp**
Chạy: `node Sources/apps/backend/integration-a01.mjs`
Expected: Tất cả assertions thành công, không có bất kỳ regression nào.

- [ ] **Step 4: Commit**
```bash
git add Sources/PROJECT_MAP.md Sources/deploy/google-drive-setup.md
git commit -m "docs: add Google Drive setup guide and update project map"
```
