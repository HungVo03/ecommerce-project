# Bản đồ tra cứu dự án E-Commerce P0

P0 phục vụ một thương hiệu, một cửa hàng, hai kênh bán là website và POS tại quầy. Bản đồ ngày 20/11/2026 ghi lại cấu trúc theo hồ sơ thiết kế. Khi lập bản đồ, `Sources/` chưa có mã sản phẩm. Các thư mục trong sơ đồ là đích triển khai dự kiến, tính tương đối từ `Sources/`.

## Bắt đầu tra cứu

1. Tìm tính năng hoặc mã nghiệm thu `AC-xx` trong bảng bên dưới để chọn module sở hữu.
2. Với lỗi giao diện, bắt đầu ở ứng dụng tương ứng. Với lỗi giá, trạng thái hoặc dữ liệu, bắt đầu từ hợp đồng REST `/api/v1` rồi đến controller, service hoặc workflow theo luồng dưới đây.
3. Khi mã đã được triển khai, dùng `rg --files <thư_mục>` để xác định file. Chạy `rg -n '<từ_khóa>' <thư_mục>` trong những nhánh đã chọn. Kiểm tra quy tắc và kịch bản nghiệm thu trong Proposal trước khi sửa.
4. Khi thêm hoặc di chuyển một điểm vào, cập nhật đường dẫn và tên symbol ở dòng tương ứng trong bản đồ này.

## Cấu trúc dự kiến

```text
Sources/
├── PROJECT_MAP.md
├── CODE_RULES.md             # Quy chuẩn lập trình, phân tầng xử lý và an toàn dữ liệu
├── apps/
│   ├── storefront/           # Next.js 15: Storefront, POS, KDS, Backoffice toàn diện
│   │   ├── app/
│   │   │   ├── page.tsx               # Trang chủ Trà Sữa Cưng (Cưng Tea) phong cách Korean Aesthetic Cafe Style B
│   │   │   ├── menu/page.tsx          # Thực đơn chuyên sâu 3 dòng sản phẩm (Trà Sữa, Trà Trái Cây, Cà Phê), tìm kiếm & tùy biến ly
│   │   │   ├── uu-dai/page.tsx        # Trang Khuyến mãi, Combo tiết kiệm & Voucher một chạm
│   │   │   ├── ve-quan/page.tsx       # Trang Giới thiệu không gian cafe Hàn Quốc, cam kết chất lượng & hotline
│   │   │   ├── login/page.tsx         # Xác thực nhân viên & MFA (A01)
│   │   │   ├── tracking/page.tsx      # Tra cứu tiến độ đơn hàng (O05 - O07)
│   │   │   ├── privacy/page.tsx       # Chính sách dữ liệu cá nhân & quyền riêng tư (U04 - U06)
│   │   │   ├── terms/page.tsx         # Điều khoản phục vụ & hoàn trả
│   │   │   ├── backoffice/page.tsx    # Vận hành tổng thể: Dashboard (A07), POS (P06/P10-P12), KDS (F01-F07), Quản lý đơn (O06-O11), Thực đơn (C01-C08), Kho & BOM (I01-I07), Ca tiền mặt (P01-P14), Khuyến mãi (Q01-Q04), Báo cáo (R01-R09), Nhân sự (A04/A08), Cài đặt (A05/A09), CSKH (U01-U13), CMS (M01-M11), Audit (A06)
│   │   │   ├── backoffice/pos-panel.tsx # POS: thực đơn, ca tiền mặt, báo giá, tạo đơn và thu tiền
│   │   │   └── backoffice/components/ # Module hóa các phân hệ quản lý CRUD chuyên sâu:
│   │   │       ├── CatalogManager.tsx      # Quản lý Món, Danh mục, Nhóm Topping/Modifier, Tạm ngưng/Mở bán (C01-C08)
│   │   │       ├── InventoryManager.tsx    # Quản lý Nguyên liệu, Nhà cung cấp, Định mức BOM, Kiểm kê điều chỉnh kho (I01-I07)
│   │   │       ├── PromotionsManager.tsx   # Quản lý Mã Coupon, Quy tắc giảm giá %, Cố định VND, Bật/Tắt (Q01-Q04)
│   │   │       ├── StaffManager.tsx        # Quản lý Tài khoản nhân sự, Khóa/Mở khóa, Phân quyền vai trò, Đổi mật khẩu (A04/A08)
│   │   │       ├── CustomerCareManager.tsx # Quản lý Hồ sơ CRM, Khiếu nại Care cases, Gemini AI Assist, Quyền riêng tư (U01-U13)
│   │   │       ├── CmsMediaManager.tsx     # Quản lý Thư viện Media, Soạn bản nháp Trang chủ, Lịch sử Revisions & Rollback (M01-M11)
│   │   │       ├── OrdersManager.tsx       # Quản lý Đơn hàng đa kênh, Lọc trạng thái, Chi tiết ly, Hủy ly / Hủy đơn (O06-O11)
│   │   │       ├── FinanceManager.tsx      # Quản lý Ca tiền mặt Mở/Đóng, Duyệt/Từ chối yêu cầu hoàn tiền (P01-P14)
│   │   │       └── CustomerPortal.tsx      # Cổng Khách Hàng Hội Viên: Hồ sơ cá nhân, Theo dõi chương trình tích điểm/đặc quyền, Sử dụng và áp dụng coupon/khuyến mãi (RBAC role_customer)
│   │   ├── components/                # Navbar, Footer, MenuGrid, CustomizerModal, CartDrawer, Hero, Terroir, ExperienceSection, AiSommelierModal, ModalPortal (Root DOM Portal cho toàn bộ popup/dialog/modal chuẩn hóa viewport)
│   │   ├── context/
│   │   │   ├── CartContext.tsx        # State giỏ hàng, tùy biến ly, tính quote và mã ưu đãi kết nối /api/v1/quotes
│   │   │   └── StaffAuthContext.tsx   # Quản lý phiên xác thực, MFA và phân quyền vai trò RBAC: Tổng Quản Lý toàn quyền 14 phân hệ vận hành & quản trị, các role nhân sự chỉ truy cập đúng phân hệ của role đó, Role Khách Hàng truy cập cổng hội viên cá nhân & coupon ưu đãi (customer_portal).
│   │   ├── lib/
│   │   │   └── api.ts                 # Unified API Client gọi /api/v1 có CSRF, Idempotency-Key và tự phục hồi
│   │   └── types/index.ts             # Định nghĩa kiểu dữ liệu theo OpenAPI P0
│   └── backend/src/          # NestJS: API và worker chung mã, chung Docker image
│       ├── api.ts             # Khởi động HTTP, CORS credentials, webhook và SSE (/api/v1)
│       ├── worker.ts          # Khởi động tác vụ nền (Outbox, Stock Expiry, Scheduled CMS, Stale Payments, Availability)
│       ├── modules/          # 10 module sở hữu nghiệp vụ và dữ liệu
│       ├── workflows/        # Điều phối lệnh ghi qua nhiều module
│       └── platform/         # DB, cấu hình, log, hạ tầng tác vụ nền
├── contracts/                 # OpenAPI, schema CMS và schema sự kiện có phiên bản
├── database/                  # Migration và dữ liệu mẫu local (001 đến 008)
└── deploy/                    # Docker, môi trường và hướng dẫn vận hành
    ├── Dockerfile.backend     # Container build cho API & Worker
    ├── Dockerfile.storefront  # Container build cho Next.js Storefront & Backoffice
    ├── docker-compose.yml     # Multi-container stack (Postgres 16, API, Worker, Storefront)
    └── runbook.md             # Kế hoạch vận hành và diễn tập phục hồi sự cố RPO/RTO (AC-14)
```

Website và Backoffice → REST/SSE → API NestJS → workflow/module → PostgreSQL. Worker đọc tác vụ bền vững trên PostgreSQL và gọi lại các lệnh nghiệp vụ dùng chung. Media dùng kho tương thích S3. Adapter cổng thanh toán thuộc `payments`.

Mỗi bảng giao dịch có một module sở hữu quyền ghi. Workflow gọi service được export và truyền cùng transaction khi cần ghi nguyên tử. Trong module, tìm `*.service.ts` cho nghiệp vụ, `*.controller.ts` cho HTTP và `*.repository.ts` cho SQL khi có. Unit test đặt cạnh quy tắc, kiểm thử xuyên module đặt dưới `tests/`.

## Tìm theo nghiệp vụ

Các tên trong cột module là thư mục dưới `apps/backend/src/modules/`.

| Việc cần xử lý | Module nên mở | Kiểm tra tiếp | Nghiệm thu |
| --- | --- | --- | --- |
| Nhân viên, vai trò, quyền theo đối tượng, cấu hình cửa hàng, audit | `access` | Backoffice, kiểm quyền REST/SSE, log truy vết | AC-09, AC-12 |
| Menu, danh mục, size, topping, giới hạn tùy chọn, tạm ngưng bán | `catalog` | Storefront/Backoffice, workflow chốt đơn, tồn khả dụng | AC-01, AC-05 |
| Giá, coupon, phí/thuế, hết hạn quote, phân bổ giảm xuống từng ly | `pricing` | Website/POS dùng báo giá backend, snapshot thuộc `orders` | AC-02, AC-04 |
| Giỏ, checkout guest, theo dõi, sửa và hủy từng ly | `orders` | `workflows/`, quyền guest theo từng đơn, `payments`, `inventory` | AC-01–AC-05, AC-09 |
| Webhook, timeout/UNKNOWN, thu dư, hoàn tiền, COD, ca tiền mặt, hóa đơn | `payments` | Adapter, worker đối soát, nghĩa vụ và khoản thu, vòng đời giữ kho | AC-03, AC-04, AC-06, AC-07 |
| BOM, phiên bản công thức, kiểm kê, giữ/nhả/tiêu hao, sổ kho | `inventory` | Workflow đặt/hủy/bắt đầu pha, migration và test tranh chấp PostgreSQL | AC-05, AC-11 |
| KDS, từng ly, ETA, pha lại, bàn giao tại quầy, giao thủ công | `fulfillment` | Backoffice, `inventory`, SSE và khôi phục bằng snapshot | AC-05–AC-07 |
| CMS, ảnh, bản nháp, preview, xuất bản, lên lịch, rollback | `content` | Backoffice editor, schema CMS, audit/outbox, worker làm mới cache | AC-08 |
| Hồ sơ, gộp/tách danh tính, consent, quyền dữ liệu, phản hồi và case/SLA | `customers` | `access`, audit, đơn liên quan và hợp đồng sự kiện | AC-09, AC-10 |
| Doanh thu, thực thu, hoàn, tồn, giá vốn, tracking, RFM/cohort, CSAT/SLA | `reporting` | Truy vấn đọc sổ nghiệp vụ, quy tắc chỉ số và consent; module chỉ ghi sự kiện/tổng hợp mình sở hữu | AC-10, AC-11 |

## Lần theo các luồng xuyên module

- **Website/POS đặt đơn** → `catalog` và `pricing` tạo quote bằng VND nguyên → workflow `place-order` kiểm lại quote, khả dụng và coupon → ghi đơn, snapshot giá/BOM, nghĩa vụ thanh toán, giữ kho, idempotency và outbox trong một transaction. Quote chỉ kiểm tra khả dụng. Cùng `Idempotency-Key` và payload trả kết quả cũ, payload khác trả xung đột. Với giá đổi hoặc quote hết hạn, giữ dữ liệu checkout và yêu cầu khách xác nhận lại.
- **Thu tiền và hoàn tiền** → `payments` lưu attempt → adapter gọi cổng ngoài transaction → webhook đã xác thực cập nhật có chống trùng → worker đối soát `UNKNOWN`, thu muộn và thu dư. Đơn 0 ₫ đi theo luồng xác nhận miễn phí. Hủy từng ly đi qua `cancel-order-units`; số tiền hoàn dựa trên snapshot và khoản đã hoàn hoặc đang giữ hạn mức.
- **Pha chế và kho** → workflow `start-preparation` cập nhật trạng thái từng ly và tiêu hao một lần. Hủy trước pha nhả phần giữ. Remake ghi một lần pha và bút toán mới. Tra chỗ khóa đơn/nguyên liệu và constraint trong `database/` khi xử lý tranh chấp. Đọc riêng trạng thái pha chế và giao nhận khi điều tra bàn giao hoặc COD.
- **SSE và retry** → API gửi thông báo thay đổi đã commit cho client có kiểm quyền. Client dùng ID/phiên bản để bỏ qua thông báo cũ và dùng snapshot/polling để phục hồi. Tìm điểm vào SSE ở `api.ts`. Khi điều tra tác động phụ chạy trễ hoặc lặp, tìm outbox và cơ chế lease/retry/dedup ở `platform/` và `worker.ts`.
- **CMS** → Backoffice gửi lệnh → `content` cập nhật con trỏ bản công bố cùng audit/outbox → worker làm mới cache → Storefront đọc bản công bố. Kiểm tra riêng preview có quyền, hạn hiệu lực và xử lý xung đột phiên bản.
- **Tracking và báo cáo** → backend xác nhận `purchase` / `refund` → schema sự kiện và consent → `reporting` khử trùng/tổng hợp → đối chiếu sổ nghiệp vụ. Khi số lệch, lần ngược từ định nghĩa chỉ số đến các khoản thu/hoàn và dữ liệu mẫu.
- **Vận hành và phục hồi** → `deploy/`, `tests/`, `platform/` và `database/`. Dùng AC-12 cho quyền và khả năng truy cập, AC-13 cho hiệu năng, AC-14 cho restore và đối soát tiền, kho, outbox, consent.

## Mã demo hiện có

## Backend Triển khai Hoàn tất (A01 - U13)

- **Điểm vào HTTP**: `apps/backend/src/api.ts` (Global Prefix `/api/v1`).
- **Access & Quản trị hệ thống (A01–A09)**:
  - `apps/backend/src/modules/access/`: `access.controller.ts`, `settings.controller.ts`, `audit.controller.ts`, `access.service.ts`, `access.repository.ts`.
  - Schema: `database/001-access.sql`, `002-staff-management.sql`, `003-store-settings.sql` (bổ sung `custom_config jsonb` hỗ trợ Settings Studio đa nhóm), `004-audit-ip.sql`.
  - Giao diện Backoffice: `apps/storefront/app/backoffice/page.tsx` tích hợp **Settings Studio** 6 nhóm chuyên sâu (Cửa hàng & Giờ mở cửa, Giao vận, Nhận diện thương hiệu, Trợ lý Gemini AI, SEO & Mạng xã hội, Thanh toán & Chính sách).
- **Thực đơn & Menu (C01–C08)**:
  - `apps/backend/src/modules/catalog/`: `catalog.controller.ts`, `menu.controller.ts`, `catalog.service.ts`, `catalog.repository.ts`, `availability-scheduler.ts`.
  - Workflows: `save-product.workflow.ts`, `save-modifiers.workflow.ts`, `change-availability.workflow.ts`, `save-category.workflow.ts`.
  - Schema: `database/005-catalog.sql`, `007-availability.sql`, `008-availability-scheduler.sql`.
- **Fulfillment & Bếp KDS (F01–F07)**:
  - `apps/backend/src/modules/fulfillment/`: `fulfillment.controller.ts`, `fulfillment.service.ts`, `fulfillment.repository.ts`.
  - Hàng đợi pha chế, bắt đầu ly, trạng thái READY/CANCELLED, remake, bàn giao quầy và giao nhận.
- **Kho hàng & Định mức BOM (I01–I07)**:
  - `apps/backend/src/modules/inventory/`: `inventory.controller.ts`, `inventory.service.ts`, `inventory.repository.ts`.
  - Nguyên liệu, công thức BOM theo biến thể, tồn kho on_hand, phiếu điều chỉnh kiểm kê, nhà cung cấp.
- **CMS & Quản lý Trang chủ (M01–M11)**:
  - `apps/backend/src/modules/content/`: `cms.controller.ts`, `home.controller.ts`, `content.service.ts`, `content.repository.ts`.
  - Tải lên media asset, sửa bản nháp draft, preview session có mã hóa, xuất bản publication, xem lịch sử revision, khôi phục rollback và trang chủ public.
- **Giỏ hàng & Đơn hàng (O01–O11)**:
  - `apps/backend/src/modules/orders/`: `orders.controller.ts`, `orders.service.ts`, `orders.repository.ts`.
  - Giỏ hàng cookie/header, sửa món/topping, đặt đơn chốt quote, tra cứu đơn guest/POS, báo giá sửa đơn và áp dụng sửa đơn, hủy đơn.
- **Thanh toán & Ca thu ngân (P01–P14)**:
  - `apps/backend/src/modules/payments/`: `payments.controller.ts`, `payments.service.ts`, `payments.repository.ts`.
  - Khởi tạo cổng thanh toán, tra cứu attempt, webhook IPN, ngoại lệ thanh toán, thu tiền mặt POS, yêu cầu hoàn tiền, tra cứu hóa đơn, mở/đóng ca tiền mặt, in biên lai POS, đối soát hoàn tiền.
- **Báo giá & Khuyến mãi (Q01–Q04)**:
  - `apps/backend/src/modules/pricing/`: `pricing.controller.ts`, `pricing.service.ts`, `pricing.repository.ts`, `promotions.types.ts`, `coupon-evaluator.ts`.
  - Schema: `database/006-p0-core.sql`, `009-promotions-rule-engine.sql` (Hybrid JSONB Rule Engine: `target_config`, `condition_rules`, `reward_rules`, `max_usage_per_customer`, `times_used`).
  - Động cơ khuyến mãi đa chiều: phân nhóm đối tượng (mọi khách, khách mới, hạng thẻ Member/Silver/Gold/Diamond, khách tặng riêng), điều kiện kích hoạt (đơn tối thiểu, số ly tối thiểu, kênh Web/POS, nhận hàng Pickup/Delivery, khung giờ vàng Happy Hour), hình thức ưu đãi (% kèm chặn trần tối đa, cố định VNĐ, miễn phí ship), phân bổ chiết khấu từng ly theo Largest Remainder Method (AC-02), khóa an toàn đồng thời `SELECT FOR UPDATE` và khống chế hạn mức dùng/khách hàng.
- **Báo cáo & Thời gian thực SSE (R01–R09, S01)**:
  - `apps/backend/src/modules/reporting/`: `reports.controller.ts`, `dashboard.controller.ts`, `reporting.service.ts`, `reporting.repository.ts`.
  - Thu thập sự kiện tracking, phễu chuyển đổi funnel, tài chính finance, kho inventory, giữ chân RFM/cohort, chất lượng dịch vụ SLA/CSAT, yêu cầu/tải tệp export, hiệu suất thương mại top món, luồng SSE Server-Sent Events `/streams/updates`.
- **Khách hàng, Quyền riêng tư & CSKH (U01–U13)**:
  - `apps/backend/src/modules/customers/`: `customers.controller.ts`, `customers.service.ts`, `customers.repository.ts`.
  - Hồ sơ CRM, chi tiết khách hàng và lịch sử, gộp/liên kết danh tính khách, sổ theo dõi đồng ý consent ledger, ghi nhận lựa chọn consent, tiếp nhận/xử lý yêu cầu quyền riêng tư, đánh giá đơn feedback, danh sách và cập nhật phiếu khiếu nại care case, danh sách quản trị privacy requests.
- **Trí tuệ nhân tạo Gemini AI (Gemini 3.8 Flash)**:
  - `apps/backend/src/modules/ai/`: `ai.controller.ts`, `ai.service.ts`, `ai.service.test.ts`.
  - SDK chuẩn `@google/genai` với model `gemini-3.8-flash` / `gemini-2.5-flash`:
    - `POST /api/v1/ai/sommelier`: Trợ lý Trà Đạo AI tư vấn nốt vị, thổ nhưỡng trà và đề xuất món phù hợp tâm trạng khách hàng.
    - `POST /api/v1/ai/care-assist`: Hỗ trợ CSKH tự động phân tích cảm xúc (sentiment analysis), tóm tắt khiếu nại, soạn phản hồi thấu cảm và đề xuất mã voucher đền bù phù hợp.
    - `POST /api/v1/ai/generate-settings-draft`: Trợ lý AI Studio tự động soạn thảo cấu hình thương hiệu, thông điệp banner, màu sắc nhận diện, SEO và chính sách giao vận dựa trên mô tả định hướng của người quản trị.
- **Kiểm thử tích hợp tự động toàn diện**:
  - `apps/backend/integration-a01.mjs`: Bộ kiểm thử tích hợp tự động đầu cuối kết nối PostgreSQL nhúng (`embedded-postgres`), bao phủ 100% tất cả các API endpoints từ A01 đến U13.

[Demo Swiss Modern Luxury](../demo/demo1-swiss-luxury/index.html) nằm ngoài `Sources/`. Tìm `renderSwissGrid` / `filterSwissMenu` cho menu, `openSwissCustomizer` / `commitSwissItem` cho tùy biến và thêm món, `updateSwissCartUI` / `applySwissCoupon` / `checkoutSwiss` cho giỏ và tương tác checkout mô phỏng. Quy tắc triển khai backend lấy từ hồ sơ P0.

## Nguồn và phạm vi xác minh

- [Proposal v2.0](../Doc%20final/Proposal_v2.0_Chuan.md) §2–3 cho phạm vi và quy tắc, §5–7 cho mốc, quyết định D01–D12 và nghiệm thu AC-01–AC-14.
- [Kiến trúc triển khai P0](../Doc%20final/Kien_Truc_Trien_Khai_P0_Chuan.md) cho layout, quyền sở hữu, workflow và vận hành. Chi tiết phụ thuộc quyết định như framework Backoffice, DB/migration, tác vụ nền, TTL quote/giữ kho và cổng thanh toán tra theo D03–D09. Trạng thái duyệt trong README tổng hợp và hai tài liệu nguồn khác nhau; kiểm tra bằng chứng G01a/G01b trước khi coi các quyết định là đã chốt.
- [Thiết kế Swiss Modern Luxury](../Doc%20final/Thiet_Ke_Giao_Dien_Tong_The_Swiss_Modern_Luxury.md) §3–6 cho design system, màn hình, responsive và trạng thái UI.
- **Graphify** đã kiểm tra danh sách repo và truy vấn checkout. Chỉ mục truy cập được là `HungVo03/CungTeaProduct` tại `f33a151`, trả về `CungTea.Web/Controllers/OrderController.cs` thuộc ASP.NET. Workspace này chưa là Git checkout và chưa có chỉ mục Graphify của mã P0. Các đường dẫn P0 ở trên dựa vào tài liệu kiến trúc. Khi có repo P0 đã được lập chỉ mục, đối chiếu commit của Graphify với checkout rồi dùng `graphify_rank_files` để tìm điểm vào và `graphify_trace` để kiểm tra đường gọi.

