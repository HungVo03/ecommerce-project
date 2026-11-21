# Hướng Dẫn Vận Hành & Khôi Phục Hệ Thống (Operations Runbook & Disaster Recovery)

**Mã tài liệu**: `OPS-P0-RUNBOOK`  
**Phiên bản**: `1.0.0 · P0 Baseline`  
**Tuân thủ tiêu chuẩn**: AC-12, AC-13, AC-14 ([Proposal v2.0](../../Doc%20final/Proposal_v2.0_Chuan.md))

---

## 1. Môi Trường & Cấu Hình

Hệ thống modular monolith TypeScript gồm 4 thành phần:
1. **PostgreSQL 16**: Lưu trữ quan hệ ACID, hỗ trợ JSONB, Transaction Outbox, Idempotency và Pessimistic locking (`FOR UPDATE`).
2. **Backend HTTP API** (`NestJS 11`): Chạy cổng `3001` (hoặc cấu hình qua biến `PORT`).
3. **Backend Worker** (`Node.js worker`): Chạy nền thực hiện Outbox dispatcher, giải phóng giữ kho hết hạn, xử lý xuất bản CMS hẹn giờ và đối soát thanh toán treo.
4. **Storefront & Backoffice** (`Next.js 16`): Chạy cổng `3000`, tự động proxy luồng `/api/v1/*` sang Backend API.

### Biến Môi Trường Bắt Buộc

| Tên biến | Mô tả | Giá trị mẫu |
| :--- | :--- | :--- |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL | `postgres://postgres:password@127.0.0.1:5432/ecommerce_p0` |
| `MFA_ENCRYPTION_KEY` | Khóa mã hóa đối xứng AES-256 (64 ký tự Hex) | `0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef` |
| `STORE_ID` | Định danh cửa hàng vật lý | `store_pasteur_01` |
| `PORT` | Cổng lắng nghe HTTP Backend | `3001` |
| `BACKEND_URL` | URL nội bộ Backend dùng cho Next.js rewrite | `http://127.0.0.1:3001` |

---

## 2. Khởi Động & Triển Khai (Docker Compose)

### Khởi động toàn bộ stack
```bash
cd Sources/deploy
docker compose up -d --build
```

### Kiểm tra tình trạng dịch vụ (Health Check)
```bash
docker compose ps
docker compose logs -f backend-api
docker compose logs -f backend-worker
```

### Chạy kiểm thử tự động tích hợp
```bash
cd Sources/apps/backend
npm run test:integration
```

---

## 3. Quy Trình Khôi Phục Sau Thảm Họa (Disaster Recovery Drill - AC-14)

Mục tiêu cam kết P0:
- **RPO** (Recovery Point Objective): $\le 15$ phút.
- **RTO** (Recovery Time Objective): $\le 4$ giờ.

### Kịch bản diễn tập phục hồi
1. **Cô lập luồng ghi ngoài**:
   Ngay khi phát hiện sự cố dữ liệu hoặc cần phục hồi từ bản sao lưu (backup dump), tạm thời đưa Next.js Storefront vào chế độ bảo trì hoặc ngắt lưu lượng cổng thanh toán ngoài.
2. **Khôi phục cơ sở dữ liệu từ bản sao lưu gần nhất**:
   ```bash
   pg_restore -U postgres -d ecommerce_p0 --clean --if-exists /backup/ecommerce_p0_latest.dump
   ```
3. **Chạy đối soát tính toàn vẹn 4 điểm chốt nghiệp vụ**:
   - **Tiền thu & Hoàn**: So khớp tổng `payment_receipts` và `refunds` với các nghĩa vụ `payment_obligations`.
   - **Kho nguyên liệu**: Kiểm tra `on_hand` và `reserved` trong bảng `ingredients` với tổng các bút toán trong `stock_ledger_entries`.
   - **Outbox sự kiện**: Kiểm tra các sự kiện trạng thái `PENDING` trong `outbox_events` chưa bị lặp (idempotent).
   - **Sổ đồng ý quyền riêng tư**: Kiểm tra `consent_ledger` đảm bảo giữ nguyên lựa chọn của khách hàng trước thời điểm thảm họa.
4. **Khởi động lại Worker & Mở lại luồng đặt đơn**:
   ```bash
   docker compose restart backend-worker
   docker compose restart backend-api
   ```
5. **Ký biên bản nghiệm thu kỹ thuật G02**.
