# E-Commerce

Repo chứa frontend Next.js, backend và các migration PostgreSQL. Sau khi clone, làm theo [hướng dẫn khôi phục dữ liệu](Sources/database/RESTORE.md) để sử dụng bản sao database đi kèm.

Trên Windows, cài Node.js và pnpm, sau đó chạy backend trong một cửa sổ terminal:

```powershell
cd Sources/apps/backend
pnpm install
pnpm build
pnpm start
```

Chạy frontend trong cửa sổ terminal khác:

```powershell
cd Sources/apps/storefront
npm ci
npm run dev
```

Frontend chạy tại `http://localhost:3000` và mặc định chuyển tiếp API đến backend tại `http://127.0.0.1:3001`.
