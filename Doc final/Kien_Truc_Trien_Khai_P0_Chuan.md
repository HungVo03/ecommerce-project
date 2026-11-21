# Kiến trúc triển khai P0 nền tảng trà và trà sữa

**Trạng thái:** Đề xuất tinh gọn để duyệt G01b. Phạm vi P0 là một thương hiệu, một cửa hàng, hai kênh bán là website và tại quầy, giao diện tiếng Việt. Tài liệu này đề xuất thay thế phần tổ chức mã nguồn và triển khai của bản kiến trúc hiện tại. Phạm vi chức năng lấy theo Proposal v2.0, mục 2.

## Cấu trúc hệ thống

Dùng **modular monolith** trong một pnpm workspace. Website bán hàng dùng Next.js. Ứng dụng nội bộ dùng React và chia màn hình theo nhiệm vụ. Một backend NestJS phục vụ cả hai qua REST `/api/v1`. API và worker dùng chung mã, build thành một Docker image và chạy bằng hai lệnh khởi động. PostgreSQL lưu dữ liệu nghiệp vụ và tác vụ nền. Kho S3-compatible lưu ảnh.

```text
Website khách ──────────┐
                       ├── REST / SSE ── API NestJS ─┬── PostgreSQL
Admin / POS / Pha chế ──┘                            └── Kho ảnh
                                             Worker ──── PostgreSQL
API / Worker ─────────────────────────────────────────── Cổng thanh toán
```

```text
apps/
  storefront/        # Trang chủ, menu, giỏ hàng, checkout, theo dõi đơn
  backoffice/        # Admin, CMS, POS, pha chế, kho, CRM, chăm sóc, báo cáo
  backend/src/
    api.ts           # Khởi động HTTP, webhook và SSE
    worker.ts        # Khởi động xử lý tác vụ nền
    modules/         # Mỗi thư mục là một nhóm nghiệp vụ trong bảng bên dưới
    workflows/       # Các luồng ghi dữ liệu qua nhiều module
    platform/        # Kết nối DB, cấu hình, log, hạ tầng tác vụ nền
contracts/           # OpenAPI, schema CMS và sự kiện có phiên bản
database/            # Migration và dữ liệu mẫu an toàn cho local
tests/               # Kiểm thử xuyên module, đầu cuối và khôi phục
deploy/              # Docker, cấu hình môi trường và hướng dẫn vận hành
```

Mỗi module bắt đầu với `*.module.ts`, `*.service.ts`, cùng `*.controller.ts` và `*.repository.ts` nếu cần HTTP hoặc SQL. Đặt quy tắc giá, chuyển trạng thái và các bài test đơn vị cạnh mã nghiệp vụ. Tạo thư mục con khi số lượng file trong module thực sự cần chia. Tái sử dụng thành phần UI bên trong từng ứng dụng trước. Tạo package dùng chung khi cả hai ứng dụng cùng cần duy trì một hợp đồng hoặc thành phần.

## Nhóm nghiệp vụ và quyền sở hữu

| Module | Công việc và dữ liệu chịu trách nhiệm |
| --- | --- |
| `access` | Tài khoản nhân viên, vai trò, quyền, thiết lập cửa hàng và audit. |
| `catalog` | Danh mục, món, phiên bản, topping và tạm ngưng bán theo món, phiên bản hoặc tùy chọn. |
| `pricing` | Giá, khuyến mãi, lượt coupon và báo giá. Dùng chung cho website và POS. |
| `orders` | Giỏ hàng, đơn, từng ly, dữ liệu chốt khi đặt, sửa/hủy một phần và quyền theo dõi đơn khách vãng lai. |
| `payments` | Lần thu tiền, webhook, hoàn tiền, ca tiền mặt, COD, đối soát và trạng thái hóa đơn. Adapter cổng thanh toán nằm tại đây. |
| `inventory` | Nguyên liệu, phiên bản công thức, tồn, giữ kho và sổ biến động. Quy tắc công thức và thao tác tồn nằm ở các file riêng trong cùng module. |
| `fulfillment` | Hàng đợi pha chế, ETA, pha lại, nhận tại quầy và giao thủ công. Trạng thái pha chế và giao nhận được quản lý riêng. |
| `content` | Thư viện ảnh, thành phần trang chủ, bản nháp, xem trước, xuất bản, lên lịch và khôi phục. |
| `customers` | Hồ sơ, danh tính, consent theo mục đích, yêu cầu dữ liệu, phân nhóm RFM cơ bản, phản hồi và chăm sóc theo SLA. |
| `reporting` | Doanh thu, thực thu, hoàn tiền, tồn, giá vốn ước tính, đối soát, phễu, tỷ lệ quay lại theo cohort, CSAT và SLA. Đọc dữ liệu qua truy vấn báo cáo và chỉ ghi sự kiện hoặc dữ liệu tổng hợp của mình. |

- Mỗi bảng giao dịch có một module sở hữu quyền ghi. Module gọi nhau qua service được export rõ ràng. Truy vấn báo cáo được đọc qua SQL có danh sách nguồn và định nghĩa chỉ số. `workflows/` điều phối các lệnh như `place-order`, `start-preparation` và `cancel-order-units`, truyền cùng transaction cho các module tham gia. API và worker gọi chung các lệnh đó. Giữ chiều phụ thuộc từ workflow xuống module. [NestJS Modules](https://docs.nestjs.com/modules)
- Dùng OpenAPI làm hợp đồng HTTP với `data`/`meta`/`error`, mã lỗi nghiệp vụ ổn định và `X-Request-Id` để truy vết. Lệnh có thể gửi lại dùng `Idempotency-Key` theo phạm vi tác nhân/kênh và loại lệnh. Cùng khóa, cùng dữ liệu trả lại kết quả đã lưu. Cùng khóa, khác dữ liệu trả lỗi xung đột.
- Website và POS gửi lựa chọn của khách và hiển thị kết quả backend. Nhân viên được kiểm quyền ở API theo thao tác và đối tượng. Khách vãng lai dùng phiên hoặc token có hạn, phạm vi một đơn và quyền được cấp riêng cho xem hoặc sửa/hủy. REST và SSE cùng áp dụng kiểm tra quyền. Dùng HTTPS, bảo vệ phiên và CSRF, giới hạn tần suất ở các điểm truy cập nhạy cảm.

## Luồng phải giữ đúng

- **Đặt đơn.** Quote lưu giá, coupon, phí, phần thuế áp dụng và hạn hiệu lực. Tiền dùng số nguyên VND, với giảm giá phân bổ theo phương pháp phần dư lớn nhất. Quote chỉ kiểm tra khả dụng. Khi xác nhận, workflow kiểm tra lại quote, tạm ngưng bán, coupon và tồn, rồi ghi đơn, snapshot giá/công thức, nghĩa vụ thanh toán, lượt coupon, giữ nguyên liệu, idempotency và outbox trong một transaction. Khi quote hết hạn hoặc giá đổi, giữ thông tin khách đã nhập để khách xác nhận lại.
- **Thanh toán và hoàn tiền.** Ghi nhận attempt trước khi gọi cổng thanh toán bên ngoài transaction. Xác minh chữ ký webhook, mã giao dịch, tài khoản nhận tiền, số tiền và tiền tệ trước khi cập nhật trạng thái có chống trùng. Timeout giữ trạng thái `UNKNOWN` để đối soát trước khi cho phép thu lại. Khi giữ kho hết hạn, giải phóng theo chính sách và đưa ca thu muộn vào đối soát. Refund đang chờ hoặc `UNKNOWN` giữ hạn mức cùng các khoản đã hoàn. Đơn 0 đồng đi theo luồng xác nhận đơn miễn phí.
- **Pha chế và kho.** Giữ khi tạo đơn, tiêu hao đúng một lần khi bắt đầu pha, giải phóng phần chưa pha khi hủy. Pha lại ghi một lần tiêu hao riêng. Khóa bản ghi đơn và nguyên liệu theo thứ tự cố định để xử lý tranh chấp hủy, bắt đầu pha và thanh toán đến muộn. Dùng constraint cho tồn thực và số lượng giữ từ 0 trở lên, khóa duy nhất cho mỗi lần tiêu hao. Khi kiểm kê thiếu so với phần đang giữ, giữ reservation, chặn bán thêm phần thiếu và cảnh báo đơn bị ảnh hưởng. Bàn giao dựa trên số ly hợp lệ đã sẵn sàng. [PostgreSQL Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- **Trang chủ.** Admin chỉnh sửa các thành phần có schema. Preview có kiểm quyền và hạn hiệu lực. Publish đổi con trỏ sang một phiên bản hợp lệ trong cùng transaction với audit và outbox, có kiểm phiên bản khi hai người cùng thao tác. Website đọc phiên bản đã công bố. Worker xử lý lịch xuất bản và làm mới cache, với TTL làm giới hạn cho dữ liệu cũ.
- **Báo cáo và khách hàng.** Doanh thu, thực thu và hoàn tiền lấy từ giao dịch nghiệp vụ. `purchase` và `refund` lấy sự kiện đã xác nhận từ backend. Tracking áp dụng consent theo mục đích, lọc dữ liệu cá nhân và chống đếm trùng. RFM cơ bản đọc giao dịch hợp lệ theo quy tắc được duyệt. Phản hồi có thể mở yêu cầu chăm sóc theo khóa chống trùng và quyền xử lý riêng.

## Tác vụ nền và vận hành

- Dùng một cơ chế tác vụ bền vững trên PostgreSQL cho hết hạn giữ kho, đối soát, xuất bản theo lịch và gửi tác động phụ. Ghi outbox cùng giao dịch nghiệp vụ. Worker nhận việc bằng lease, giới hạn retry, lưu lỗi và cho phép chạy lại theo quyền. Handler dùng khóa chống xử lý trùng vì hệ thống có thể giao lại cùng tác vụ. [AWS Transactional Outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- SSE thông báo đơn hoặc hàng đợi có thay đổi, kèm ID và phiên bản. Client đọc snapshot khi mở màn hình hoặc kết nối lại, bỏ qua sự kiện cũ và chuyển sang polling khi stream gián đoạn. Quyết định nghiệp vụ luôn dựa trên dữ liệu đã commit.
- Dựng local bằng Docker, dùng staging riêng với PostgreSQL và cổng thanh toán sandbox. Pipeline chạy kiểm tra kiểu, lint, test nghiệp vụ, contract, tích hợp PostgreSQL, migration và smoke test đầu cuối. Build một lần, dùng đúng bản build đã kiểm tra để phát hành. Chạy migration tương thích trước khi nâng cấp API và worker.
- Theo dõi health check, lỗi API, tuổi job tồn, thanh toán chưa rõ và các lần đối soát lệch. Dùng log có mã truy vết và che dữ liệu nhạy cảm. Kiểm chứng mục tiêu **RPO ≤ 15 phút, RTO ≤ 4 giờ** qua diễn tập restore. Sau restore đối soát thu/hoàn tiền và khôi phục trạng thái rút consent trước khi bật lại job có tác động ra ngoài.
- Mục tiêu staging theo Proposal là menu p95 ≤ 500 ms, tạo đơn nội bộ p95 ≤ 1 giây và cập nhật SSE ≤ 5 giây trong điều kiện bình thường. Chốt kịch bản tải trước khi đo. Kiểm tra website trên thiết bị di động theo ngưỡng Core Web Vitals của Proposal.

## Thứ tự triển khai và cách chia việc

| Đợt | Phần việc | Kết quả cần kiểm tra |
| --- | --- | --- |
| 1 · Nền tảng | W05 · Workspace, API, DB, quyền, audit, tích hợp CI và nền consent. | Local/staging khởi động được, migration chạy trên DB mới, yêu cầu thiếu quyền bị chặn. |
| 2 · Bán hàng và kho | W06–W08, phần lõi W09–W11 · Catalog, công thức, tồn, báo giá, checkout khách vãng lai, chọn nhận và trả tiền tại quầy, theo dõi đơn. | Đặt được đơn qua website. Hai khách tranh phần tồn cuối chỉ một đơn giữ thành công. Gửi lại yêu cầu nhận đúng đơn cũ. Kiểm các nhánh tương ứng của AC-01, AC-02, AC-05. |
| 3 · Thanh toán và vận hành quầy | Phần còn lại W10–W11, W12 · Thu tại quầy, COD, thanh toán online, hoàn tiền, POS, ca tiền mặt, pha chế, giao nhận và hóa đơn theo phạm vi được duyệt. | Webhook trùng/sai thứ tự, `UNKNOWN`/thu muộn, hoàn đồng thời, hủy tranh với bắt đầu pha và POS mất mạng đều có kết quả nhất quán. Hoàn tất AC-01 đến AC-07. |
| 4 · Nội dung và khách hàng | Phần CMS của W09, W13–W16 · CMS, media, privacy, báo cáo, tracking, RFM và chăm sóc. CMS có thể làm song song từ đợt 2 khi đã có quyền và catalog. | Preview/publish/lên lịch/rollback, đối chiếu số liệu, rút consent, chống đếm trùng và xử lý yêu cầu chăm sóc theo AC-08 đến AC-11. |
| 5 · Nghiệm thu | W17–W18 · Tích hợp, bảo mật, tiếng Việt, khả năng truy cập, tải, khôi phục, UAT và vận hành. | Xác nhận AC-01 đến AC-14, kết quả đo, đối soát, restore, runbook, đào tạo và phê duyệt vận hành tại G02. |

Trong mỗi đợt, **frontend** làm màn hình và trạng thái tương tác, **backend** sở hữu API và quy tắc, **dữ liệu** làm migration, constraint và truy vấn, **QA** kiểm thử từ nghiệp vụ đến đầu cuối, **vận hành** phụ trách môi trường, giám sát và khôi phục. Mỗi hạng mục có một người chịu trách nhiệm nghiệm thu và ghi phụ thuộc API/schema ngay trong ticket.

## Quyết định cần chốt tại G01b

- Nghiệp vụ chốt hạn quote và giữ kho, điều kiện bắt đầu pha, cách xử lý thanh toán đến muộn/thu dư, hoàn một phần và số liệu RFM theo D03–D06 và D11.
- Kỹ thuật kiểm chứng cổng thanh toán sandbox và luồng xác thực theo D05/D08. D09 chốt cấu trúc một workspace backend với hai lệnh chạy, framework cho Backoffice, công cụ PostgreSQL/migration, thư viện tác vụ nền và OpenAPI. Dùng một phương án cho mỗi mục sau khi thử trên luồng P0.
- Sản phẩm và vận hành xác nhận yêu cầu hóa đơn, lưu giữ dữ liệu, tải đỉnh và ngân sách theo D10/D12. Dùng thiết kế này làm đầu vào cho ERD/constraint, state machine, OpenAPI/event schema và threat model trong W02–W03. Bắt đầu mã nguồn sản phẩm sau khi G01a và G01b được duyệt. Mở production sau G02.

Tài liệu dự án đối chiếu gồm [Proposal v2.0](Proposal.md), [Kiến trúc dự án](Ki%E1%BA%BFn%20tr%C3%BAc%20d%E1%BB%B1%20%C3%A1n.md) và [UIUX Design](UIUX%20Design.md).
