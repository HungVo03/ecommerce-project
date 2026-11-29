# E-commerce

## Chạy trên máy cá nhân (Windows)

Yêu cầu Node.js 24 và pnpm 12. Từ thư mục repo, cài dependencies:

```powershell
pnpm --dir Sources/apps/backend install --frozen-lockfile
pnpm --dir Sources/apps/storefront install --frozen-lockfile
```

Mở hai terminal ở thư mục repo:

```powershell
pnpm --dir Sources/apps/backend dev
```

```powershell
pnpm --dir Sources/apps/storefront dev
```

Backend tự build và tạo PostgreSQL cục bộ cùng dữ liệu mẫu ở lần chạy đầu. Giữ cả hai terminal mở. Truy cập http://localhost:3000; trang quản trị ở http://localhost:3000/backoffice. Tài khoản demo: `admin` / `Admin@Verite2026!`.

Cần các cổng 3000, 3001 và 55432 còn trống. Dữ liệu phát triển nằm trong `Sources/apps/backend/.dev-pg-data/` và không được đưa lên Git. Đăng nhập demo và cấu hình mặc định chỉ dành cho máy phát triển. AI và Google Drive cần cấu hình dịch vụ riêng. Cấu hình Docker trong `Sources/deploy` chưa được xác minh cho quy trình này.
