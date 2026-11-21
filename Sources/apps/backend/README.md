# Backend A01

Yêu cầu Node.js, pnpm và PostgreSQL. Chạy migration `Sources/database/001-access.sql` trên cơ sở dữ liệu mới, sau đó cấu hình `DATABASE_URL`, `STORE_ID` (định danh cửa hàng duy nhất) và `MFA_ENCRYPTION_KEY` (64 ký tự hex ngẫu nhiên; lưu ngoài mã nguồn). Chạy `pnpm install`, `pnpm build`, `pnpm start`.

`POST /api/v1/staff/sessions` nhận `{ "username": "...", "password": "..." }`. Tài khoản có MFA nhận `data.state=MFA_REQUIRED` và `challengeId`; gửi tiếp `{ "mfaChallengeId": "...", "mfaCode": "123456" }`. Thành công trả `data.state=AUTHENTICATED`, thông tin nhân viên và cookie `staff_session` có `HttpOnly`, `Secure`, `SameSite=Strict`. Dùng HTTPS để trình duyệt gửi cookie.

Mật khẩu lưu dưới dạng Argon2. Bí mật TOTP lưu AES-256-GCM với `MFA_ENCRYPTION_KEY`, định dạng `base64(iv):base64(tag):base64(ciphertext)`, IV 12 byte ngẫu nhiên. Chưa có chức năng đăng ký MFA; cần bổ sung quy trình đăng ký MFA an toàn trước khi sử dụng. Các thông số thời hạn phiên, giới hạn và chính sách MFA là lựa chọn tạm, cần rà soát khi chốt D08.

`GET /api/v1/staff/me` trả danh tính và `csrfToken` khi phiên hợp lệ. Khi đăng xuất, gửi `DELETE /api/v1/staff/session` với cookie và header `X-CSRF-Token`; token cũng được trả sau khi đăng nhập thành công. API chỉ hỗ trợ một cửa hàng qua `STORE_ID`.

Áp dụng tiếp migration `Sources/database/002-staff-management.sql` sau 001. `POST /api/v1/staff/members` dùng cookie phiên, `X-CSRF-Token` và quyền `staff.manage`; tạo tài khoản yêu cầu `password` ít nhất 12 ký tự. Các vai trò phải được thiết lập trong `staff_roles` trước khi gán. Người quản trị chỉ gán được quyền mình có; thông tin mật khẩu không ghi vào audit. Khóa tài khoản hoặc đổi mật khẩu thu hồi phiên và MFA challenge.

Áp dụng `Sources/database/003-store-settings.sql` và tạo một dòng cấu hình với ID khớp `STORE_ID` trước khi dùng A05. `PUT /api/v1/settings/store` yêu cầu quyền `settings.write`, cookie và CSRF token. Phí giao cố định là VND nguyên, bán kính là km, ngưỡng là số đơn; giờ nhận theo giờ mở cửa. Các quy tắc này là lựa chọn tạm theo D02, chưa tự động áp dụng cho checkout.

Áp dụng `Sources/database/004-audit-ip.sql` sau 003. `GET /api/v1/audit-entries` yêu cầu cookie phiên và quyền `audit.read`; hỗ trợ lọc tài nguyên, người thực hiện, hành động, khoảng thời gian UTC và cursor. Dữ liệu trước/sau được lọc theo danh sách trường an toàn; IP của các sự kiện trước migration có thể rỗng.

Áp dụng `Sources/database/005-catalog.sql` sau 004. `GET /api/v1/catalog/admin/products` yêu cầu quyền `catalog.read` và hỗ trợ lọc, tìm kiếm, phân trang kể cả món ngưng bán.

Áp dụng `Sources/database/006-p0-core.sql` sau 005 để tạo schema nền các phân hệ P0. Schema chưa thay thế các service, workflow và ràng buộc giao dịch cần được kiểm thử theo từng task; các chính sách D02–D12 vẫn cần chốt trước khi đưa vào vận hành.

`POST /api/v1/catalog/admin/products` yêu cầu quyền `catalog.write`, cookie và CSRF; ảnh phải ở trạng thái READY. Cập nhật thay danh sách biến thể và lưu trữ biến thể đã bỏ thay vì xóa để giữ ID lịch sử; giá là VND nguyên.

Chạy `pnpm build`, `pnpm test` và `pnpm test:integration` để kiểm thử; integration tạo PostgreSQL tạm và dùng các cổng localhost 55439–55440, không cần Docker. Chưa triển khai production; cần hoàn tất quy trình cấp tài khoản/MFA và rà soát bảo mật trước khi dùng dữ liệu thật.
