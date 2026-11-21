# Quy tắc viết mã E-Commerce P0

Áp dụng cho `Sources/`. Tra module ở [PROJECT_MAP.md](PROJECT_MAP.md), tra nghiệp vụ và mã nghiệm thu trong [Proposal P0](../Doc%20final/Proposal_v2.0_Chuan.md).

## Viết mã

- Sửa đúng phạm vi, giữ mã dễ đọc, dùng lại logic sẵn có. Chỉ tách hàm hoặc tầng khi có trách nhiệm rõ. Comment lý do của quyết định khó hiểu.
- Bật TypeScript `strict`. Dùng `unknown` và thu hẹp kiểu thay cho `any`. Kiểm tra dữ liệu đầu vào tại điểm tiếp nhận.
- Đặt tên file/thư mục `kebab-case`, kiểu và class `PascalCase`, hàm và biến `camelCase`, hằng số `UPPER_SNAKE_CASE`. Tên bảng và cột dùng `snake_case`, tên bảng dùng số nhiều.

## Backend và dữ liệu

- Luồng xử lý đi từ điểm vào → workflow nếu qua nhiều module → service → repository. Điểm vào kiểm tra quyền và đầu vào. Service giữ nghiệp vụ. Repository quản lý SQL và khóa. Mỗi bảng có một module sở hữu quyền ghi.
- Workflow gọi service được export và truyền cùng transaction cho các thay đổi phải commit cùng nhau. Khi có tranh chấp, khóa theo thứ tự nhất quán và dùng constraint để giữ toàn vẹn dữ liệu.
- Backend chốt giá, phí và giảm giá từ dữ liệu tin cậy. Tính tiền bằng VND nguyên và lưu snapshot khi chốt đơn.
- Đặt OpenAPI cho REST `/api/v1` và schema sự kiện/CMS có phiên bản trong `contracts/`. Theo hợp đồng về HTTP status, `data/meta/error`, mã lỗi và `X-Request-Id`. Log lỗi nội bộ theo request ID và trả thông báo chung cho lỗi 5xx bất ngờ.
- Với lệnh cho phép gửi lại, dùng `Idempotency-Key` theo tác nhân/kênh và loại lệnh. Cùng khóa và payload trả kết quả đã lưu. Đổi payload với cùng khóa trả `409`. Webhook xác minh chữ ký và chống trùng theo định danh sự kiện của cổng.
- Ghi outbox cùng transaction khi cần xử lý tác động phụ. Gọi cổng ngoài transaction. Worker có retry và chống xử lý trùng. SSE kiểm quyền và hỗ trợ phục hồi qua snapshot hoặc polling.

## Giao diện và bảo mật

- Next.js ưu tiên Server Components, dùng Client Components khi cần tương tác. Đặt logic gọi API và cache theo tính năng. Tách UI dùng chung khỏi nghiệp vụ.
- Theo thiết kế Swiss Modern Luxury và mục tiêu WCAG 2.2 AA của AC-12. Kiểm bàn phím, nhãn, focus, tương phản và reduced motion.
- Kiểm quyền ở backend theo vai trò và đối tượng. Token guest chỉ có quyền trên đúng đơn và thao tác được cấp. Bảo vệ phiên/CSRF, giới hạn tần suất và kiểm tra tệp tải lên.
- Giữ secrets ngoài mã nguồn. Loại mật khẩu, token, OTP khỏi log và che dữ liệu cá nhân. Tracking theo consent.

## Kiểm thử

- Đặt unit test cạnh quy tắc tiền, kho và trạng thái. Dùng PostgreSQL thật để kiểm transaction, tranh chấp và outbox. Kiểm contract theo OpenAPI và E2E theo luồng đặt món → thanh toán → pha chế → hoàn tất.
- Trước staging, CI phải đạt lint, typecheck, unit, contract, migration, integration và E2E theo Proposal P0.

Tham chiếu [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html) · [OpenAPI](https://spec.openapis.org/oas/v3.1) · [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
