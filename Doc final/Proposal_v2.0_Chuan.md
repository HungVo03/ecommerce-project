# Đề xuất triển khai nền tảng kinh doanh trà và trà sữa

**Phiên bản 2.0 · 20/11/2026 · Đề xuất chờ phê duyệt**  
**Phạm vi P0** — Một thương hiệu, một cửa hàng, hai kênh bán là website và tại quầy.  
**Quyết định cần duyệt** — Phạm vi sản phẩm và UI/UX tại G01a, phương án kỹ thuật và nguồn lực tại G01b, điều kiện vận hành tại G02.

## 1. Mục tiêu và hiện trạng

Cho phép khách đặt đồ uống bằng tiếng Việt trên điện thoại hoặc máy tính. Nhân viên xử lý đơn online và tại quầy trên cùng hệ thống, từ chốt giá, thanh toán, giữ nguyên liệu đến pha chế và bàn giao. Chủ cửa hàng có thể xuất bản nội dung trang chủ, đối soát tiền và tồn kho, xem báo cáo và theo dõi yêu cầu hỗ trợ.

Hồ sơ hiện có gồm [proposal gốc v1.6](./Proposal-goc-v1.6.doc), [thiết kế UI/UX v2.0](./UIUX%20Design.md) và [thiết kế kiến trúc](./Ki%E1%BA%BFn%20tr%C3%BAc%20d%E1%BB%B1%20%C3%A1n.md). Hai tài liệu thiết kế là tệp Word có hậu tố `.md`. Dùng UI/UX v2.0 để đối chiếu màn hình và tương tác, dùng mục 34–46 của tài liệu kiến trúc để đối chiếu phương án kỹ thuật v3.0. Các khác biệt ảnh hưởng phạm vi, hành vi hoặc chi phí được chốt tại mục 6 và cập nhật vào tài liệu liên quan trước khi triển khai. Thư mục hiện chỉ có hồ sơ đề xuất, kiến trúc và UI/UX.

## 2. Phạm vi sản phẩm

| Hạng mục | Cam kết phạm vi P0 đề xuất | Tiêu chí nghiệm thu |
| --- | --- | --- |
| Website và đặt hàng | Trang chủ, thực đơn có tìm kiếm/lọc, cấu hình size/đường/đá/topping theo món, giỏ, coupon, báo giá, checkout không cần tài khoản, theo dõi đơn và gửi phản hồi. Nhận tại quầy hoặc giao thủ công. | AC-01, AC-02, AC-03, AC-09 |
| Admin và CMS | Cài đặt cửa hàng, nhân viên và quyền, quản lý catalog, tạm ngưng bán, lệnh xử lý đơn, dashboard và CMS trang chủ theo section. CMS có thư viện ảnh, bản nháp, xem trước, xuất bản ngay/lên lịch, lịch sử và khôi phục phiên bản. | AC-05, AC-08, AC-11, AC-12 |
| Đơn, thanh toán và giao nhận | COD, trả tại quầy, POS tiền mặt/online và một cổng online. Xử lý đơn 0 ₫, sửa đơn trong điều kiện cho phép, hủy toàn bộ/từng ly, hoàn tiền, đối soát, giao thất bại và khách không đến nhận. | AC-02 đến AC-07 |
| POS và pha chế | POS online có phiếu bán hàng, tiền thừa và ca tiền mặt. Hàng đợi hiển thị chi tiết từng ly, ETA, cảnh báo trễ, bắt đầu pha, sẵn sàng, pha lại và bàn giao. | AC-03, AC-05, AC-06, AC-07 |
| Kho và công thức | Nguyên liệu, đơn vị chuẩn, nhà cung cấp, công thức có phiên bản, kiểm kê, giữ/nhả/tiêu hao, điều chỉnh có lý do, sổ biến động và giá vốn ước tính. | AC-05, AC-11 |
| Khách hàng, quyền riêng tư và chăm sóc | Hồ sơ cơ bản, liên kết danh tính đã xác minh, gộp/tách có truy vết, sổ đồng ý, rút đồng ý và quy trình thực hiện quyền dữ liệu. Phản hồi theo đơn, phân công yêu cầu hỗ trợ và theo dõi SLA. | AC-09, AC-10, AC-12 |
| Báo cáo và phân tích | Doanh thu, tiền thực thu, hoàn tiền, tiền mặt, đơn hàng, tồn kho và giá vốn ước tính. Theo dõi sự kiện, phễu, khách quay lại, cohort/retention, RFM theo quy tắc và phân nhóm cơ bản, CSAT và SLA. | AC-10, AC-11 |
| Vận hành hệ thống | CI/CD, staging, giám sát, sao lưu, diễn tập phục hồi, tài liệu vận hành và đào tạo. Xác nhận quy trình pháp lý và hóa đơn áp dụng cho mô hình được chọn. | AC-12, AC-13, AC-14 |

**P1, duyệt riêng.** Đa chi nhánh, QR ordering, PWA/POS offline, in tem đồ uống, tích điểm, voucher nâng cao, tích hợp vận chuyển, quản lý lô/hạn dùng nâng cao, marketing automation và kênh Zalo OA/SMS/email marketing, phân tích dự báo/CLV, A/B testing, cá nhân hóa, CMS đa ngôn ngữ/nhiều landing page và mở rộng sang hàng đóng gói hoặc ngành khác. Năng lực nhận diện khách đủ điều kiện liên hệ trong P0 phục vụ kiểm soát quyền riêng tư. Gửi chiến dịch tiếp thị thuộc P1.

## 3. Quy tắc nghiệp vụ phải giữ

### Giá, báo giá và chốt đơn

- Backend xác nhận giá cuối bằng số nguyên VND. Tiền dòng bằng số lượng nhân với giá biến thể và phụ thu trên mỗi ly. Tổng bằng tiền hàng trừ giảm giá, cộng phí giao, phí khác và phần thuế chưa bao gồm theo chính sách được duyệt. Các bộ chọn món hiển thị ràng buộc, phụ thu và khả dụng, với topping có phí do người dùng chủ động chọn.
- Báo giá có mặt hàng, giá, giảm giá, phí, thuế, tổng, phiên bản và hạn dùng. TTL 5 phút là đề xuất. Báo giá chưa giữ kho. Khi hết hạn hoặc đổi tổng tiền, giữ dữ liệu khách đã nhập và yêu cầu xác nhận báo giá mới.
- Phân bổ giảm giá xuống từng dòng và từng ly theo phương pháp phần dư lớn nhất, với quy tắc phá hòa ổn định. Tổng các phần bằng đúng tổng giảm, mỗi phần nằm trong giá trị được giảm. Lưu snapshot để xử lý hủy và hoàn từng ly, kể cả khi giá hoặc công thức đã đổi.
- Khi nhận đơn, kiểm lại quote và khả dụng, giữ lượt coupon khi áp dụng, tạo snapshot đơn và nghĩa vụ thanh toán, giữ nguyên liệu, ghi idempotency và outbox trong cùng giao dịch PostgreSQL. Yêu cầu tạo đơn gửi lại với cùng khóa và cùng nội dung nhận kết quả của yêu cầu trước. Cùng khóa với nội dung khác trả lỗi xung đột.

### Thanh toán, hoàn tiền và giao nhận

- Theo dõi riêng đơn, nghĩa vụ và lần thanh toán, khoản thu, hoàn tiền, pha chế, giao nhận và hóa đơn. Đơn 0 ₫ bỏ qua bước thu tiền. POS lưu đủ thông tin để tra lại lệnh sau khi tải lại màn hình hoặc mất kết nối.
- Khi cổng trả timeout hoặc `UNKNOWN`, hiển thị “Đang xác minh thanh toán”, tra cứu và đối soát lần thu đang mở trước khi cho thử lại hay đổi phương thức. Webhook được xác thực, đối chiếu đơn/merchant/số tiền/loại tiền, chống trùng và xử lý sự kiện đến sai thứ tự. Hai lần thu thực sự thành công đều được ghi nhận trên một đơn, khoản thu dư được đưa vào quy trình đối soát.
- Hoàn một phần dựa trên số tiền gốc phân bổ cho các ly đủ điều kiện. Tổng đã hoàn và hạn mức đang giữ cho yêu cầu chưa ngã ngũ nằm trong khoản thu có thể hoàn theo đơn và phần giá trị đủ điều kiện của từng ly. Hoàn phí giao, xử lý thu muộn sau khi hết giữ kho và giải phóng lượt coupon theo quyết định D03–D05. Mọi thao tác tài chính sử dụng quyền phù hợp, khóa chống trùng và audit.
- Tách mốc chuẩn bị xong, bàn giao ở quầy/bàn giao cho người giao và giao thành công. Quy trình xác định ai thu COD, ai đối soát, thời điểm ghi nhận thu, cách xử lý giao thất bại và khách không đến nhận. Sổ ca ghi đầu ca, thu, hoàn, số tiền dự kiến, thực đếm và lý do chênh lệch.

### Kho, pha chế và khả dụng

- Tồn khả dụng bằng tồn thực trừ tồn giữ. Giữ kho khi nhận đơn, tiêu hao đúng một lần khi bắt đầu pha, nhả phần giữ của ly hủy trước pha. Ly đã pha giữ nguyên lịch sử tiêu hao. Pha lại tạo lần pha và biến động riêng, số ly đặt giữ nguyên. Chỉ bàn giao đủ số ly hợp lệ đã sẵn sàng theo quy tắc nghiệp vụ.
- Lưu BOM theo phiên bản, tùy chọn, đơn vị và định lượng. Quy định rõ cách quản lý bán thành phẩm và nguyên liệu cấu thành để tránh trừ hai lần. Quy đổi đơn vị theo dữ liệu đã duyệt. Tạm ngưng bán theo món, biến thể hoặc tùy chọn phải chặn đơn mới và cảnh báo đơn đã nhận bị ảnh hưởng.
- Ghi biến động và kiểm kê có lý do, người thực hiện và chứng từ tham chiếu. Khi kiểm kê làm giảm tồn dưới phần đang giữ, giữ reservation, chặn bán thêm phần thiếu và đưa đơn liên quan vào xử lý. Khi bắt đầu pha, kiểm điều kiện để tồn thực luôn từ 0 trở lên sau tiêu hao. Các lệnh tranh tồn, hủy và bắt đầu pha dùng cùng quy tắc khóa. Giữ kho có thời hạn và tác vụ xử lý hết hạn.

### Nội dung, khách hàng và dữ liệu

- CMS hỗ trợ banner, danh mục/món nổi bật, ưu đãi, câu chuyện, ảnh, thông tin cửa hàng, FAQ và chân trang theo preset. Biên tập viên có thể chỉnh nội dung, ảnh, liên kết, bố cục theo preset, thêm, ẩn, sắp xếp và xem trước desktop/mobile. Danh sách món lấy theo lựa chọn thủ công hoặc quy tắc mới nhất/bán chạy/danh mục. Trang công khai đọc đúng phiên bản đã xuất bản, giá và khả dụng đọc từ nguồn nghiệp vụ. Xuất bản/khôi phục cập nhật con trỏ phiên bản và ghi audit trong cùng giao dịch, làm mới cache có retry. Preview có quyền và thời hạn. Nội dung và media theo schema, preset và quy tắc kiểm tra tệp/liên kết.
- Truy cập đơn guest bằng thông tin xác thực riêng, giới hạn theo đơn, quyền và thời hạn. Quyền xem và quyền sửa/hủy được cấp riêng. Liên kết hồ sơ dựa trên thông tin xác minh. Gộp/tách hồ sơ có người thực hiện và lịch sử.
- Ghi đồng ý theo mục đích, kênh, phiên bản thông báo, nguồn và thời điểm. Mục đích tùy chọn mặc định tắt. Khách vẫn đặt hàng khi từ chối. Rút đồng ý có hiệu lực với dữ liệu và tác vụ theo chính sách áp dụng. Yêu cầu quyền dữ liệu có bước xác minh và xử lý ngoại lệ lưu giữ chứng từ.
- Doanh thu lấy từ sổ nghiệp vụ, có định nghĩa riêng cho giá trị đơn, tiền thực thu và hoàn. Dữ liệu phễu có schema, quy tắc khử trùng và kiểm soát consent, loại khỏi payload địa chỉ, số điện thoại, token và ghi chú khách. Chốt kỳ, mẫu số và tiêu chí đơn hợp lệ cho RFM/retention, bao gồm đơn hoàn một phần. Đóng yêu cầu hỗ trợ độc lập với lệnh hoàn tiền và biến động kho.

## 4. Thiết kế và kiến trúc đề xuất

| Lớp | Phương án triển khai |
| --- | --- |
| Trải nghiệm | Tiếng Việt `vi-VN` xuyên suốt UI, lỗi, thông báo, phiếu và tài liệu đào tạo. Hiển thị tiền VND, ngày/giờ theo Việt Nam và múi giờ cửa hàng `Asia/Ho_Chi_Minh`. So sánh Tea Editorial và Fresh Daily Tea trên cùng ba màn của proposal gốc tại G01a. Tea Editorial là hướng ưu tiên trong UI/UX v2.0. |
| Giao diện | Storefront Next.js. Backoffice dùng React cho Admin, CMS, POS, pha chế và báo cáo. Việc dùng Next.js cho Backoffice được chốt tại D09. Dùng design system và bộ trạng thái UI từ đặc tả UI/UX, kèm luồng tải, trống, lỗi, mất mạng, xung đột và thanh toán chưa xác minh. |
| Ứng dụng và dữ liệu | Modular monolith trong pnpm monorepo TypeScript, gồm storefront, backoffice, API NestJS và worker. PostgreSQL lưu dữ liệu giao dịch. Lưu media trên dịch vụ tương thích S3 theo phương án hạ tầng được duyệt. Tổ chức context theo quyền sở hữu dữ liệu, mỗi bảng một chủ ghi. Luồng xuyên context dùng API công khai và chung transaction context khi cần ghi nguyên tử. |
| Hợp đồng và bất đồng bộ | REST `/api/v1` và OpenAPI cho client/kịch bản kiểm thử. Định nghĩa HTTP status, `data`/`meta`/`error`, mã lỗi ổn định, `X-Request-Id`, `Idempotency-Key` và phân trang phù hợp. Dùng lệnh nghiệp vụ cho đổi trạng thái. Outbox cùng giao dịch, worker có dedup, retry và đối soát. SSE kiểm quyền và hỗ trợ nối lại, API snapshot/polling để phục hồi. Lệnh gọi cổng thanh toán ở ngoài giao dịch giữ khóa. |
| An toàn và phát hành | Kiểm quyền theo vai trò và đối tượng ở backend, bảo vệ phiên/CSRF, giới hạn tần suất, kiểm media và webhook, bảo vệ secrets và ẩn dữ liệu nhạy cảm khỏi log. CI kiểm lint, typecheck, unit, contract, migration, integration PostgreSQL và E2E trước staging. Docker và luồng deploy/rollback được diễn tập trước G02. |

G01b chốt layout repo và lệnh cài đặt/chạy/build/test/migration theo toolchain đã thử. Tạo thư mục và package theo nhu cầu của từng gói. Các chi tiết ERD, state machine, OpenAPI, event schema và threat model là đầu ra G01b.

## 5. Kế hoạch triển khai và bàn giao

| Gói | Phụ thuộc | Đầu ra kiểm tra được |
| --- | --- | --- |
| W01 · Phạm vi và nghiệp vụ | — | Bảng phạm vi, tình huống ngoại lệ, dữ liệu mẫu và người chịu trách nhiệm từng quyết định. |
| W02–W03 · Kiến trúc, dữ liệu và API | Các quyết định nghiệp vụ liên quan từ W01 | ADR, sơ đồ luồng dữ liệu, ERD, state machine cho tiền/đơn/kho, OpenAPI, event/metric/CMS schema, threat model, QA matrix, phương án hạ tầng và dự toán. |
| W04 · Thương hiệu và UI/UX | Hành trình và dữ liệu mẫu từ W01 | Brand brief, hai hướng trên ba màn so sánh, design system, danh mục màn/trạng thái P0, thiết kế responsive, CMS editor và prototype tương tác. Các video Remotion cho luồng đặt hàng và POS–pha chế được ước tính riêng theo phạm vi duyệt. |
| W05 · Nền tảng | G01a và G01b | Repo, môi trường, CI/staging, auth, RBAC, audit, cài đặt cửa hàng và nền tảng định danh/consent. |
| W06–W08 · Catalog, BOM, kho, giá | W05, catalog và BOM cho nghiệp vụ kho | Catalog và tạm ngưng bán, công thức có phiên bản, ledger/reservation, pricing/coupon/quote. Có integration test trên PostgreSQL cho tranh tồn và tranh lượt coupon. |
| W09 · Website và CMS | W05–W06 cho menu/CMS, W08 cho giỏ và quote, W10–W11 cho checkout hoàn chỉnh | Website đọc được trang đã xuất bản, menu, giỏ và quote. Hoàn tất checkout và theo dõi sau khi hợp đồng đơn/thanh toán chạy trên staging. |
| W10–W11 · Đơn và thanh toán | W06–W08, thông số và sandbox cổng thanh toán cho W11 | Lệnh tạo/sửa/hủy, giữ kho hết hạn, đơn giao/nhận, thanh toán online/tiền mặt, webhook, refund và reconciliation. Nghiệm thu một luồng web đặt và thanh toán xuyên hệ thống trên staging, gồm nhánh retry và lỗi. |
| W12 · Admin, POS và pha chế | W06–W08, W10–W11 | Bán tại quầy, phục hồi POS sau timeout, đối soát ca, hàng đợi pha chế, ETA, remake và bàn giao. Chạy thử cùng bộ dữ liệu với đơn website. |
| W13–W16 · Khách hàng, báo cáo và chăm sóc | W05 cho nền tảng privacy, W10–W12 cho dữ liệu giao dịch, W13 cho CRM | Hồ sơ và quyền dữ liệu, theo dõi sự kiện, báo cáo và RFM, case/feedback/SLA. Có dữ liệu kiểm chứng cho phễu, consent và các chỉ số. |
| W17–W18 · Nghiệm thu và chuẩn bị vận hành | Đầu ra P0 của W05–W16, hoàn tất nghĩa vụ liên quan trước G02 | Kết quả QA/UAT, bảo mật, tải, đối soát tiền/kho/hóa đơn, restore drill, runbook, đào tạo, kế hoạch phát hành/rollback. |
| W19–W20 · P1 | Phê duyệt riêng | Chốt gói mở rộng theo nhu cầu và số liệu sau P0. |

W04 có thể chạy song song với W02–W03 khi hành trình và dữ liệu mẫu đã thống nhất. Chuỗi quyết định tiền/kho → catalog/BOM/giá → đơn/thanh toán → POS/pha chế → nghiệm thu là phụ thuộc chính cho luồng bán hàng. Kiểm thử, chuẩn bị pháp lý và làm việc với nhà cung cấp tiến hành song song theo đầu ra từng gói. Mỗi gói cần người phụ trách, phụ thuộc, đầu ra, effort và mã AC tương ứng. Lập lịch sau khi có năng lực đội ngũ và thời gian phản hồi bên ngoài.

### Các mốc phê duyệt

| Mốc | Bằng chứng cần có | Người duyệt đề xuất |
| --- | --- | --- |
| **G01a · Sản phẩm và UI/UX** | Phạm vi P0/P1, quy tắc nghiệp vụ ảnh hưởng hành trình, brand/art direction, danh mục màn và trạng thái, thiết kế responsive và prototype cho checkout, CMS, POS và pha chế. | Chủ dự án và đại diện cửa hàng. |
| **G01b · Kỹ thuật và ngân sách** | ADR, ERD, state machine, API/event, bảo mật, quyền riêng tư, sizing và chỉ tiêu đo, ma trận kiểm thử, WBS, chi phí và người chịu trách nhiệm. Có phương án xử lý cho từng phụ thuộc cổng thanh toán và hóa đơn. | Chủ dự án, kỹ thuật, vận hành và người phụ trách pháp lý với các mục liên quan. |
| **G02 · Cho phép vận hành** | AC của P0 đạt trên môi trường phù hợp, UAT của cửa hàng, đối soát, phục hồi, đào tạo, kiểm tra pháp lý, quy trình hỗ trợ và rollback, biên bản duyệt phát hành. | Chủ dự án, vận hành cửa hàng, QA, kỹ thuật và pháp lý. |

Khởi tạo mã sản phẩm sau G01a và G01b. Phát hành công khai sau G02. Các thay đổi phạm vi, chi phí, mốc nghiệm thu hoặc quy tắc tiền/kho sau khi duyệt cần ghi quyết định và cập nhật các hồ sơ chịu ảnh hưởng.

## 6. Quyết định cần chốt

Tất cả mục dưới đây **đang chờ xác nhận**. Vai trò trong bảng là đề xuất phân công. Mỗi mục sau khi đóng cần có người duyệt, phương án được chọn, ngày duyệt và tài liệu cần cập nhật.

| Mã | Quyết định và dữ liệu cần có | Chủ trì đề xuất | Mốc |
| --- | --- | --- | --- |
| D01 | Thương hiệu, tệp ảnh/nhãn, menu đại diện, hướng thiết kế và hành trình khách/POS. | Chủ dự án, thiết kế | G01a |
| D02 | Khu vực, phí và giờ nhận giao đơn, ngưỡng quá tải, ETA, người giao/thu COD, xử lý giao thất bại và không đến nhận. | Vận hành | G01a |
| D03 | Thuế và phí, điều kiện coupon, giữ/trả lượt, cách làm tròn, tiền hoàn theo từng ly và phí giao. | Vận hành, kế toán | G01b |
| D04 | TTL quote và reservation theo phương thức, thời hạn nhận COD, lệnh sửa/hủy theo trạng thái, xử lý thu muộn và các trường hợp cần người duyệt. | Vận hành, kỹ thuật | G01b |
| D05 | Chọn một cổng online qua sandbox. Kiểm tra tra cứu, webhook, idempotency, hoàn một phần hoặc quy trình hoàn có đối soát tương đương, xử lý thu dư, phí và lịch đối soát. Chốt quy trình ca tiền mặt. | Kế toán, kỹ thuật | G01b |
| D06 | Menu/BOM và tồn đầu kỳ, đơn vị, phần thập phân, bán thành phẩm, xử lý hao hụt/remake và cách kiểm kê. | Quản lý kho, pha chế | G01b |
| D07 | Quyền biên tập/xuất bản, cách xử lý lịch trùng, thời gian hiệu lực cache, danh mục section và tiêu chí ảnh. | Sản phẩm, thiết kế, kỹ thuật | G01a cho scope editor, G01b cho lịch/cache |
| D08 | Vai trò/MFA, thiết bị POS và in phiếu, quyền truy cập guest, cách nhận diện khách và quy trình xác minh yêu cầu dữ liệu. | Vận hành, kỹ thuật, pháp lý | G01b |
| D09 | Framework Backoffice, cấu trúc context, phiên bản OpenAPI và generator, SQL/migration tool, PostgreSQL-backed jobs/outbox, hạ tầng và môi trường. | Kỹ thuật | G01b |
| D10 | Dữ liệu, thời hạn lưu, consent/đo lường, điều kiện thương mại điện tử, hóa đơn, quyền lợi người tiêu dùng, an toàn thực phẩm và nghĩa vụ nhà cung cấp theo mô hình thực tế. | Pháp lý, kế toán | G01b cho yêu cầu thiết kế, G02 cho bằng chứng |
| D11 | Định nghĩa doanh thu/thực thu/hoàn, giá vốn, RFM/cohort, đơn hoàn một phần, SLA hỗ trợ và ngưỡng tạo case từ phản hồi. | Sản phẩm, kế toán, chăm sóc | G01b |
| D12 | Tải mục tiêu, thiết bị/mạng, quy mô dữ liệu, ngưỡng nghiệm thu, năng lực đội ngũ và ngân sách. | Chủ dự án, kỹ thuật, QA | G01b |

## 7. Ma trận nghiệm thu P0

| Mã | Điều kiện đạt | Bằng chứng |
| --- | --- | --- |
| AC-01 | Khách trên mobile hoàn tất đơn guest nhận tại quầy hoặc giao thủ công. Giỏ và dữ liệu form còn sau lỗi có thể phục hồi. Tùy chọn hết hàng hoặc ngoài min/max bị chặn. Trạng thái pha chế, giao và thanh toán hiển thị riêng. | E2E website và UAT với nhân viên cửa hàng. |
| AC-02 | Tổng tiền khớp quote đã xác nhận. Trường hợp đổi giá/hết hạn yêu cầu xác nhận lại. Phân bổ giảm giá khớp đến 1 ₫. Hai đơn tranh lượt coupon cuối chỉ một đơn giữ thành công. Cùng khóa tạo đơn và cùng payload trả cùng đơn, payload khác nhận xung đột. | Unit giá, integration quote/coupon/idempotency trên PostgreSQL. |
| AC-03 | Web và POS phục hồi được sau timeout, cả sau tải lại. Webhook trùng/sai thứ tự, thanh toán đến cùng lúc với hết giữ kho, thu muộn và hai lần thu thành công được xử lý theo D04–D05. Đơn 0 ₫ không tạo lần thu. | Test sandbox, integration có kiểm soát cạnh tranh, biên bản đối soát. |
| AC-04 | Hủy từng ly áp dụng đúng trạng thái và snapshot. Hai yêu cầu hoàn song song giữ đúng hạn mức, gồm khoản PENDING/UNKNOWN. Hoàn tiền mặt/online có lịch sử và đối soát được. | Unit phân bổ và integration hủy/hoàn đồng thời. |
| AC-05 | Hai đơn tranh nguyên liệu cuối chỉ giữ trong mức khả dụng. Sửa/hủy và bắt đầu pha đồng thời giữ đúng số ly và lượng nguyên liệu. Bắt đầu pha tiêu hao một lần và giữ tồn thực từ 0 trở lên, ready giữ nguyên tồn, remake có bút toán riêng. Kiểm kê thiếu và tạm ngưng bán chặn đơn mới, hiện đúng đơn bị ảnh hưởng. | Integration/concurrency PostgreSQL, kiểm kho theo ledger. |
| AC-06 | POS in/xuất phiếu, tính tiền thừa, chốt ca và giải thích được chênh lệch. Hàng đợi hiển thị từng ly và ETA, giữ thứ tự khi nhân viên đang thao tác, khôi phục đúng trạng thái khi mất SSE. | E2E trên thiết bị quầy, kịch bản mất mạng và UAT ca bán. |
| AC-07 | Nhận tại quầy và giao tay có đủ dấu vết bàn giao. Giao thất bại hoặc khách không đến nhận đi đúng lệnh xử lý. COD thể hiện đúng người thu, khoản thực thu và đối soát. | E2E giao nhận/COD theo kịch bản D02. |
| AC-08 | CMS sửa/sắp xếp/xem trước, xuất bản ngay hoặc theo lịch và khôi phục. Hai người thay đổi cùng phiên bản được báo xung đột. Public đọc đúng bản đã xuất bản, preview yêu cầu quyền và nội dung/ảnh vi phạm bị từ chối. | E2E CMS, integration cạnh tranh/worker/cache và rà soát an toàn media. |
| AC-09 | Token guest hết hạn hoặc sai đơn bị từ chối. Khách có thể mua khi từ chối mục đích tùy chọn, rút đồng ý và gửi yêu cầu quyền dữ liệu. Gộp/tách hồ sơ chỉ chạy theo quyền và có audit. | Kiểm thử quyền ở API, E2E privacy và rà soát audit. |
| AC-10 | Phản hồi liên kết đúng đơn, tạo case tự động theo quy tắc đã duyệt và chống trùng. Có phân công, quá hạn và mở lại. Đóng case giữ nguyên trạng thái thanh toán và kho. | E2E case/feedback/SLA, so sánh dữ liệu trước và sau đóng case. |
| AC-11 | Báo cáo đơn, thu, hoàn, kho và giá vốn khớp bộ giao dịch mẫu. Phễu, RFM/cohort, CSAT và SLA áp dụng định nghĩa đã duyệt. Sự kiện phân tích được khử trùng, lọc payload và tuân theo consent. | Đối chiếu số liệu và test hợp đồng sự kiện/metric. |
| AC-12 | Vai trò giới hạn đúng quyền trên API. Màn P0 giữ tiếng Việt có dấu, đúng định dạng tiền/ngày/giờ, thao tác được bằng bàn phím, có nhãn và focus, tương thích reduced motion. Kiểm tại 320/360/390/768/1024/1440px. | Rà soát bảo mật và kiểm thử accessibility thủ công/tự động theo mục tiêu WCAG 2.2 AA. [W3C](https://www.w3.org/TR/WCAG22/) |
| AC-13 | Hiệu năng đạt điều kiện tải đã duyệt. Mục tiêu đề xuất gồm LCP p75 ≤ 2,5 giây, INP p75 ≤ 200 ms, CLS p75 ≤ 0,1, API menu p95 ≤ 500 ms, tạo đơn nội bộ p95 ≤ 1.000 ms, cập nhật SSE ≤ 5 giây ở tải chuẩn. | Chốt phân vị SSE, môi trường, thiết bị, mạng, tải và cách đo tại D12. Đo trên staging, phân biệt đo phòng thử nghiệm với số liệu người dùng thật sau phát hành. |
| AC-14 | Phục hồi trong mục tiêu đã duyệt, đối soát được tiền/refund, kho, outbox và consent trước khi mở lại tác vụ có tác động bên ngoài. Có quy trình phát hành/rollback, hóa đơn và bằng chứng pháp lý. | Restore drill có số đo, biên bản đối soát, runbook, đào tạo và ký duyệt G02. Mục tiêu ban đầu RPO ≤ 15 phút, RTO ≤ 4 giờ. |

Mỗi AC có kịch bản, dữ liệu đầu vào, kết quả kỳ vọng, bằng chứng và người xác nhận. Dùng môi trường staging và sandbox để chạy lỗi tích hợp. Người vận hành cửa hàng thực hiện UAT cho mua hàng, hủy/hoàn, đối soát ca, pha chế, giao nhận và CMS.

### Dữ liệu mẫu dùng chung

- Đơn gồm 2 ly L × 63.000 ₫ và 1 ly M × 35.000 ₫, tiền hàng 161.000 ₫. Coupon 10% giảm 16.100 ₫, tương ứng 6.300 ₫ cho mỗi ly L và 3.500 ₫ cho ly M. Phí giao mẫu 15.000 ₫, tổng giao 159.900 ₫ và tổng POS 144.900 ₫, với giả định mẫu không có khoản cộng khác.
- Ví dụ sữa, đơn vị ml. Bộ số (tồn thực, tồn giữ, tồn khả dụng) lần lượt là (1.000, 0, 1.000) ban đầu, (1.000, 320, 680) sau giữ, (880, 200, 680) sau khi pha một ly L dùng 120 ml và (880, 0, 880) sau khi hủy các ly chưa pha. Hoàn thiện BOM từng ly và modifier tại W06 để dùng lại trong prototype và kiểm thử. Dữ liệu demo được gắn nhãn và dùng riêng trên môi trường kiểm thử.

## 8. Pháp lý, ngân sách và rủi ro

**Pháp lý và hóa đơn.** Người phụ trách lập bảng nghĩa vụ, căn cứ, phạm vi áp dụng, đầu ra, bằng chứng và người duyệt. W01–W03 xác định yêu cầu tác động checkout, dữ liệu cá nhân, thuế, hóa đơn và nhà cung cấp. W17–W18 kiểm tra thông báo/chính sách, thủ tục TMĐT, quy trình lập và đối soát hóa đơn, điều kiện kinh doanh F&B và nhà cung cấp. Nếu dùng quy trình hóa đơn hiện có, cần xác nhận cách vận hành và thử đối soát trước G02. Bộ văn bản khởi điểm để thẩm định gồm [Luật 91/2025/QH15](https://vanban.chinhphu.vn/?docid=214590&pageid=27160), [Nghị định 356/2025/NĐ-CP](https://vanban.chinhphu.vn/?docid=216387&pageid=27160), [Luật 122/2025/QH15](https://vanban.chinhphu.vn/?docid=216503&pageid=27160) và [Nghị định 248/2026/NĐ-CP](https://vanban.chinhphu.vn/?docid=218747&pageid=27160).

**Dự toán G01b.** Lập effort theo vai trò và WBS, lịch theo năng lực thực tế và phụ thuộc nhà cung cấp. Tách chi phí xây dựng/kiểm thử/đào tạo, hạ tầng và sao lưu định kỳ, phí cổng thanh toán/hóa đơn, thiết bị POS và chi phí bảo trì. Ghi rõ giả định, đơn giá hoặc nguồn báo giá, khoản dự phòng và người duyệt. Ngày phát hành và ngân sách chờ số liệu đầu vào.

| Rủi ro | Tín hiệu cần xử lý và phương án | Chủ trì đề xuất |
| --- | --- | --- |
| Sai giá, tồn âm hoặc bút toán lặp | Quote lệch tổng, cùng nguyên liệu bị giữ quá mức hoặc ledger không khớp. Chặn phát hành luồng liên quan, kiểm giao dịch DB và tái chạy AC-02/AC-05. | Kỹ thuật, kho |
| Thu trùng, thu muộn, hoàn vượt | Có giao dịch chưa xác minh hoặc tiền thực thu lệch sổ. Tạm dừng thử lại theo chính sách, đối soát provider, ghi ngoại lệ và xử lý theo D04–D05. | Kế toán, kỹ thuật |
| Mất kết nối ở quầy | POS gửi lệnh nhưng chưa nhận kết quả hoặc màn pha chế bỏ lỡ cập nhật. Tra giao dịch cũ, lấy snapshot và áp dụng quy trình bán của cửa hàng đã duyệt. | Vận hành |
| Lộ dữ liệu hoặc nội dung sai | Kiểm quyền thất bại, payload vượt allowlist hoặc CMS phát hành nhầm. Cô lập truy cập, khôi phục revision khi phù hợp, xác minh cache và lưu bằng chứng xử lý. | Bảo mật, quản trị CMS |
| Phục hồi sai lệch | Sau restore, tiền/kho/outbox/consent lệch. Giữ tác vụ tác động bên ngoài ở trạng thái dừng cho đến khi đối soát và có người phê duyệt mở lại. | Vận hành kỹ thuật, kế toán |
| Tích hợp hoặc phạm vi trễ | Sandbox thiếu năng lực cần thiết, chưa có quy trình hóa đơn hoặc phát sinh yêu cầu P1. Đưa vào bảng quyết định, cập nhật chi phí và thời điểm theo tác động đã xác nhận. | Chủ dự án |

### Đầu vào để bắt đầu W01–W04

1. Chỉ định người duyệt sản phẩm, đại diện vận hành, kế toán, kỹ thuật, QA và người phụ trách pháp lý.
2. Thu thập menu/giá/modifier, một bộ BOM mẫu, số tồn đại diện, quy trình POS–pha chế–giao nhận, thông tin thương hiệu, thiết bị quầy và phương án hóa đơn hiện tại.
3. Chọn ứng viên cổng thanh toán để lấy tài liệu và sandbox. Thu thập lượng đơn cao điểm, chất lượng mạng tại quầy và năng lực đội ngũ để lập sizing, WBS và dự toán.
4. Chốt D01–D12 theo mốc tương ứng, ghi kết quả duyệt G01a/G01b và bàn giao các gói có tiêu chí nghiệm thu cho đội triển khai.
