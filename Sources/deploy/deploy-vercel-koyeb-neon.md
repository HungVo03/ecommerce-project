# Hướng dẫn Deploy Free 24/7 (Neon + Koyeb + Vercel)

## 1. Database — Neon.tech (PostgreSQL 16 Free)
1. Tạo project mới trên [neon.tech](https://neon.tech) (chọn region gần Việt Nam, ví dụ **Singapore**).
2. Copy `Connection string` (dạng `postgres://user:pass@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`).
3. Nạp dữ liệu mẫu hoặc chạy migration từ máy local (chọn 1 trong 2):
   * **Cách A — Khôi phục toàn bộ dữ liệu mẫu (`current-data.dump`):**
     ```powershell
     & 'C:\Program Files\PostgreSQL\18\bin\pg_restore.exe' --dbname="<NEON_DATABASE_URL>" --clean --if-exists --no-owner --no-acl --exit-on-error 'Sources/database/current-data.dump'
     ```
   * **Cách B — Chạy schema trắng từ đầu:** Chạy lần lượt các file `Sources/database/001-*.sql` đến `016-*.sql` trong Neon SQL Editor hoặc qua `psql "<NEON_DATABASE_URL>"`.

---

## 2. Backend (API + Worker) — Koyeb (Free 24/7, không sleep)
1. Tạo Web Service mới trên [koyeb.com](https://app.koyeb.com), chọn nguồn **GitHub** (repo này).
2. Cấu hình Build:
   * **Builder:** `Dockerfile`
   * **Work directory / Build context:** `Sources/apps/backend`
   * **Dockerfile location:** `Sources/deploy/Dockerfile.koyeb` (hoặc `../../deploy/Dockerfile.koyeb` nếu tính từ Work directory)
   * **Port:** `3001`
   * **Health check path:** `/` (HTTP)
3. Thêm **Environment Variables**:
   * `NODE_ENV` = `production`
   * `PORT` = `3001`
   * `STORE_ID` = `store_pasteur_01`
   * `DATABASE_URL` = `<NEON_DATABASE_URL>`
   * `PG_POOL_MAX` = `8`
   * `MFA_ENCRYPTION_KEY` = `<chuỗi hex 64 ký tự ngẫu nhiên>`
   * `STOREFRONT_URL` = `https://<ten-app-cua-ban>.vercel.app` (cập nhật sau khi xong bước 3)
   * *(Tuỳ chọn)* `GEMINI_API_KEY`, `GOOGLE_DRIVE_*` nếu dùng AI / upload ảnh Drive.
4. Deploy và copy URL backend (ví dụ `https://xxx.koyeb.app`).

---

## 3. Frontend — Vercel (Free 24/7)
1. Tạo Project mới trên [vercel.com](https://vercel.com), import repo GitHub.
2. Cấu hình Project:
   * **Root Directory:** `Sources/apps/storefront`
   * **Framework Preset:** `Next.js` (tự nhận diện)
3. Thêm **Environment Variables**:
   * `BACKEND_URL` = `https://<ten-app-cua-ban>.koyeb.app` *(không có dấu `/` ở cuối)*
4. Deploy. Sau khi có domain `.vercel.app`, quay lại **Koyeb** cập nhật `STOREFRONT_URL` và redeploy nhẹ 1 lần để CORS khớp domain.
