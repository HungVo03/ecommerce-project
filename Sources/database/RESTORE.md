# Khôi phục dữ liệu phát triển

`current-data.dump` là bản sao dữ liệu PostgreSQL local được tạo ngày 29/11/2026. File chứa dữ liệu tài khoản và khách hàng, chỉ chia sẻ trong repo riêng tư với người được phép truy cập. File là ảnh chụp tại thời điểm xuất, không tự đồng bộ các thay đổi sau đó.

Các bước dưới đây dành cho Windows và database phát triển mới. Lệnh khôi phục thay thế các đối tượng có cùng tên trong database đích. Không chạy với database đang sử dụng hoặc có dữ liệu cần giữ.

1. Clone đầy đủ mã nguồn, cài Node.js và pnpm, sau đó cài dependencies và build backend:

   ```powershell
   cd Sources/apps/backend
   pnpm install
   pnpm build
   pnpm start
   ```

2. Để cửa sổ backend tiếp tục chạy, không sử dụng ứng dụng trong lúc khôi phục. Backend tạo PostgreSQL local tại `.dev-pg-data/db`, cổng 55432.
3. Cài công cụ dòng lệnh PostgreSQL 18 hoặc tải bộ binaries PostgreSQL 18 từ trang PostgreSQL. Trong cửa sổ PowerShell thứ hai, tại thư mục gốc của repo, chạy lệnh sau. Thay đường dẫn `pg_restore.exe` nếu cài ở vị trí khác.

   ```powershell
   $env:PGPASSWORD = 'test-local-only'
   & 'C:\Program Files\PostgreSQL\18\bin\pg_restore.exe' -h 127.0.0.1 -p 55432 -U postgres -d postgres --clean --if-exists --no-owner --no-acl --exit-on-error 'Sources/database/current-data.dump'
   Remove-Item Env:PGPASSWORD
   ```

4. Kiểm tra mã thoát của `pg_restore` và khởi động lại backend sau khi khôi phục thành công. Database phát triển lúc này sử dụng dữ liệu trong bản sao lưu.

Thư mục `.dev-pg-data` là dữ liệu đang chạy trên từng máy và đã được đưa vào `.gitignore`. Frontend nằm trong `Sources/apps/storefront` cùng repo với backend và migration.
