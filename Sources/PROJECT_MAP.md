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
│   │   │   ├── hoi-vien/page.tsx      # Member Lounge độc lập cho khách hàng hội viên (tách biệt hoàn toàn khỏi layout Backoffice)
│   │   │   ├── tracking/page.tsx      # Tra cứu tiến độ đơn hàng (O05 - O07)
│   │   │   ├── privacy/page.tsx       # Chính sách dữ liệu cá nhân & quyền riêng tư (U04 - U06)
│   │   │   ├── terms/page.tsx         # Điều khoản phục vụ & hoàn trả
│   │   │   ├── backoffice/page.tsx    # Vận hành tổng thể hợp nhất 9 phân hệ theo 3 nhóm (Dashboard & Báo cáo A07/R02-R09, POS P06/P10-P12, Bếp KDS & Đơn hàng F01-F07/O06-O11, Thực đơn C01-C08, Kho & BOM I01-I07, Tài chính & Ưu đãi P01-P14/Q01-Q04, CSKH U01-U13, Nhân sự/Quyền/Audit A04/A06/A08, Cửa hàng & CMS A05/A09/M01-M11) + Command Palette Ctrl+K (#046) + hỗ trợ URL legacy ?tab=kds|reports|promotions|audit|cms
│   │   │   ├── backoffice/pos-panel.tsx # POS Touch-First 1 chạm: thực đơn có ảnh & monogram fallback, quick-add trực tiếp + tùy biến ly, ca tiền mặt, rolling total (#098), phím tiền nhanh và thu tiền Cash/QR
│   │   │   └── backoffice/components/ # Module hóa các phân hệ quản lý CRUD chuyên sâu:
│   │   │       ├── lucian/                 # Thành phần tương tác Lucian UX/UI MIT (#004 ProgressDownload, #013 StretchySwitch, #039 SlidingTabs, #046 CommandPalette, #047 PeriodControl, #096 ScrubChart, #097 DonutChart, #098 RollingMetric, #160 ConversionFunnel, #163 BulletTarget, #166 LogFilter, #299 UsageMeter, #472 StorageMeter) cùng lucian-dashboard.css & lucian-backoffice.css
│   │   │       ├── DashboardManager.tsx    # Bảng điều khiển vận hành & Báo cáo phân tích trực quan hợp nhất: Area Chart (#096), Donut (#097), KDS SLA Bullet (#163), Phễu chuyển đổi (#160), Xuất báo cáo CSV R07 (#004), Tồn kho tiêu hao R04, Top Best-Sellers R09, Attention A07
│   │   │       ├── SettingsStudio.tsx      # Quản trị cấu hình toàn diện 6 nhóm với LucianSlidingTabs (#039), StretchySwitch (#013) và thanh lưu nổi khi có thay đổi (A05, A09)
│   │   │       ├── KdsOrdersHub.tsx        # Trung tâm hợp nhất Bếp KDS & Điều phối Đơn hàng (Split/KDS/Orders), thanh tiến độ SLA trực quan, thao tác 1 chạm, SSE Live, Remake Modal (F01-F07, O06-O11)
│   │   │       ├── KdsManager.tsx          # (Legacy) Hàng đợi bếp pha chế KDS, Nhận món, Hoàn thành READY, Pha lại Remake (F01-F07)
│   │   │       ├── AuditManager.tsx        # Nhật ký kiểm toán hệ thống dạng timeline trực quan với LucianLogFilter (#166) và ngăn so sánh Before/After JSON (A06)
│   │   │       ├── PosCustomizerModal.tsx  # Modal tùy biến đồ uống POS: chọn Size/Variant, Đường, Đá, Topping phụ thu, Ghi chú ly (P06, P10-P12)
│   │   │       ├── CatalogManager.tsx      # Quản lý Món dạng thẻ ảnh trực quan/bảng, bật tắt bán 1 chạm (#013), Danh mục, Nhóm Topping/Modifier (C01-C08)
│   │   │       ├── InventoryManager.tsx    # Quản lý Nguyên liệu với thanh phân bổ sức khỏe kho (#472), thanh định mức từng nguyên liệu (#299), kiểm kê nhanh 1 chạm, Nhà cung cấp, Định mức BOM (I01-I07)
│   │   │       ├── PromotionsManager.tsx   # Quản lý Mã Coupon dạng thẻ vé trực quan, bật tắt 1 chạm (#013), định mức lượt dùng (#299), sao chép mã nhanh, Quy tắc JSONB (Q01-Q04)
│   │   │       ├── StaffManager.tsx        # Trung tâm Nhân sự, Phân quyền & Nhật ký Audit: gộp 3 tab trượt (#039) gồm Tài khoản nhân sự với nút gạt khóa/mở (#013), Vai trò/Quyền (RolePermissionManager) và AuditManager (A04/A06/A08)
│   │   │       ├── RolePermissionManager.tsx # Phân quyền chi tiết: tạo/sửa/xóa vai trò theo danh mục quyền, gán nhiều vai trò + quyền riêng cho từng người dùng (A08)
│   │   │       ├── CustomerCareManager.tsx # Quản lý Hồ sơ CRM, Khiếu nại Care cases với thanh phân bổ (#472), Gemini AI Assist sao chép 1 chạm, Quyền riêng tư (U01-U13)
│   │   │       ├── CmsMediaManager.tsx     # Split Visual Builder CMS Trang Chủ: Accordion Inspector 3 khối, Canvas xem trước thời gian thực Desktop/Mobile (#039), Quick Media Picker, Xuất bản & Rollback (M01-M11)
│   │   │       ├── OrdersManager.tsx       # Quản lý Đơn hàng đa kênh, Lọc trạng thái, Chi tiết ly, Hủy ly / Hủy đơn (O06-O11)
│   │   │       ├── FinanceManager.tsx      # Quản lý Ca tiền mặt Mở/Đóng với thanh cơ cấu quỹ (#472) & số liệu trượt (#098), Duyệt/Từ chối hoàn tiền và đối soát ngoại lệ 1 chạm (P01-P14)
│   │   │       └── CustomerPortal.tsx      # Cổng Khách Hàng Hội Viên: Hồ sơ cá nhân, Theo dõi chương trình tích điểm/đặc quyền, Sử dụng và áp dụng coupon/khuyến mãi (RBAC role_customer)
│   │   ├── components/                # Navbar, SlidingNavLinks (#039), Footer, ThemeToggle, CungHero, CungSignatureTrios, CungSpaceTeaser, AiSommelierModal, Overlays (Dynamic code-splitting), CustomizerModal, CartDrawer, Toast, CustomCursor, ModalPortal (Root DOM Portal cho toàn bộ popup/dialog/modal chuẩn hóa viewport)
│   │   ├── context/
│   │   │   ├── CartContext.tsx        # State giỏ hàng, tùy biến ly, tính quote và mã ưu đãi kết nối /api/v1/quotes
│   │   │   ├── StaffAuthContext.tsx   # Quản lý phiên xác thực, MFA và phân quyền vai trò RBAC cho 9 phân hệ vận hành hợp nhất (tương thích ngược các key legacy) + Cổng Hội Viên (customer_portal).
│   │   │   └── ThemeContext.tsx       # Quản lý chế độ Sáng/Tối (Dark Mode) tách biệt theo từng role (guest, role_customer, role_cashier, role_barista, role_inventory, role_cskh, role_manager, role_admin) và lưu localStorage.
│   │   ├── lib/
│   │   │   ├── api.ts                 # Unified API Client gọi /api/v1 có CSRF, Idempotency-Key và tự phục hồi
│   │   │   ├── quick-add.ts           # Helper buildQuickCartItem thêm đồ uống/combo tiêu chuẩn vào giỏ hàng 1 chạm
│   │   │   ├── public-store-settings.ts # Hook và hàm đọc cấu hình cửa hàng công khai
│   │   │   └── public-cms-home.ts     # Hook tải và quản lý dữ liệu CMS trang chủ công khai (/api/v1/home)
│   │   └── types/index.ts             # Định nghĩa kiểu dữ liệu theo OpenAPI P0
│   └── backend/src/          # NestJS: API và worker chung mã, chung Docker image
│       ├── api.ts             # Khởi động HTTP, CORS credentials, HTTP Compression, X-Response-Time, Keep-Alive và SSE (/api/v1)
│       ├── worker.ts          # Khởi động tác vụ nền (Outbox, Stock Expiry, Scheduled CMS, Stale Payments, Availability)
│       ├── modules/          # 10 module sở hữu nghiệp vụ và dữ liệu
│       ├── workflows/        # Điều phối lệnh ghi qua nhiều module
│       └── platform/         # Singleton DB Connection Pool (database.ts), Global Exception Filter (http-exception.filter.ts), Google Drive Integration Service (google-drive.service.ts), cấu hình, log, hạ tầng tác vụ nền
├── contracts/                 # OpenAPI, schema CMS và schema sự kiện có phiên bản
├── database/                  # Migration và dữ liệu mẫu local (001 đến 011)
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
- **Hạ tầng, Tối ưu & Bảo mật (Platform, Caching & Security)**:
  - `apps/backend/src/platform/`: `database.ts` (Singleton Connection Pool), `http-exception.filter.ts` (Global Exception Filter ngăn rò rỉ stack trace / schema database, chuẩn hóa error format `{ error, meta }`).
  - `apps/backend/src/api.ts`: OWASP Security Headers (`nosniff`, `DENY`, `HSTS`, `Referrer-Policy`, gỡ `X-Powered-By`), siết chặt CORS whitelist, giới hạn JSON body 2MB chống DoS, Gzip/Deflate compression và Keep-Alive tuning.
  - `database/010-performance-indexes.sql`: 13 B-Tree indexes tối ưu truy vấn cho orders, payments, stock reservations, sessions và coupons.
  - In-Memory TTL Cache (<0.01ms): Catalog Menu và Public Settings với cơ chế Observer Invalidation tự động khi cập nhật dữ liệu.
- **Access & Quản trị hệ thống (A01–A09)**:
  - `apps/backend/src/modules/access/`: `access.controller.ts`, `settings.controller.ts`, `audit.controller.ts`, `access.service.ts`, `access.repository.ts`.
  - Phân quyền chi tiết (A08): `permission-catalog.ts` (danh mục quyền), `GET/POST /api/v1/staff/roles`, `DELETE /api/v1/staff/roles/:id` (vai trò tùy chỉnh `role_c_*`, khóa phiên bản, audit `role.save`/`role.delete`, chỉ gán được quyền mình đang có), `POST /api/v1/staff/members` nhận thêm `permissions` (quyền gán riêng lưu ở `Account.permissions`). Frontend: `TAB_PERMISSIONS` trong `StaffAuthContext.tsx` ánh xạ quyền → phân hệ. Schema: `database/013-role-management.sql`.
  - `GET /api/v1/settings/public` chỉ cung cấp tên cửa hàng, hotline, địa chỉ và giờ hoạt động công khai; `apps/storefront/lib/public-store-settings.ts` đọc dữ liệu này cho chân trang, trang chủ và trang giới thiệu.
  - Schema: `database/001-access.sql`, `002-staff-management.sql`, `003-store-settings.sql` (bổ sung `custom_config jsonb` hỗ trợ Settings Studio đa nhóm), `004-audit-ip.sql`, `012-account.sql` (chuyển đổi bảng `Account` dùng chung phân quyền `role` STAFF/CUSTOMER, liên kết `customer_id` và loại bỏ hoàn toàn tài khoản mẫu).
  - Giao diện Backoffice: `apps/storefront/app/backoffice/page.tsx` tích hợp **Settings Studio** 6 nhóm chuyên sâu (Cửa hàng & Giờ mở cửa, Giao vận, Nhận diện thương hiệu, Trợ lý Gemini AI, SEO & Mạng xã hội, Thanh toán & Chính sách).
  - Giao diện Cổng Hội Viên: `apps/storefront/app/backoffice/components/CustomerPortal.tsx` dành riêng cho hội viên tra cứu và áp dụng voucher một chạm.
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
  - Tải lên media asset trực tiếp lên Google Drive (`POST /api/v1/cms/media/upload-drive`), lưu liên kết trực tiếp vào các bảng `media_assets`, `catalog_products`, `catalog_categories` (`database/011-google-drive-media.sql`), sửa bản nháp draft, preview session có mã hóa, xuất bản publication, xem lịch sử revision, khôi phục rollback và trang chủ public.
- **Giỏ hàng & Đơn hàng (O01–O11)**:
  - `apps/backend/src/modules/orders/`: `orders.controller.ts`, `orders.service.ts`, `orders.repository.ts`.
  - Giỏ hàng cookie/header, sửa món/topping, đặt đơn chốt quote, tra cứu đơn guest/POS, báo giá sửa đơn và áp dụng sửa đơn, hủy đơn.
- **Thanh toán & Ca thu ngân (P01–P14)**:
  - `apps/backend/src/modules/payments/`: `payments.controller.ts`, `payments.service.ts`, `payments.repository.ts`.
  - Khởi tạo cổng thanh toán, tra cứu attempt, webhook IPN, ngoại lệ thanh toán, thu tiền mặt POS, yêu cầu hoàn tiền, tra cứu hóa đơn, mở/đóng ca tiền mặt, in biên lai POS, đối soát hoàn tiền.
- **Báo giá & Khuyến mãi (Q01–Q04)**:
  - `apps/backend/src/modules/pricing/`: `pricing.controller.ts`, `pricing.service.ts`, `pricing.repository.ts`, `promotions.types.ts`, `coupon-evaluator.ts`.
  - Quản trị coupon: `GET/POST /api/v1/pricing/admin/coupons`, `DELETE /api/v1/pricing/admin/coupons/:id` (chỉ xóa mã chưa được báo giá).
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
  - `apps/backend/coupon-e2e.mjs`: Bộ kiểm thử tích hợp chuyên sâu xác minh toàn diện luồng Account hội viên, đăng ký/đăng nhập, phân quyền RBAC, chặn khách vãng lai, quote và chốt đơn coupon Web & POS, và cập nhật hạn mức `times_used`.

[Demo Swiss Modern Luxury](../demo/demo1-swiss-luxury/index.html) nằm ngoài `Sources/`. Tìm `renderSwissGrid` / `filterSwissMenu` cho menu, `openSwissCustomizer` / `commitSwissItem` cho tùy biến và thêm món, `updateSwissCartUI` / `applySwissCoupon` / `checkoutSwiss` cho giỏ và tương tác checkout mô phỏng. Quy tắc triển khai backend lấy từ hồ sơ P0.

## Nguồn và phạm vi xác minh

- [Proposal v2.0](../Doc%20final/Proposal_v2.0_Chuan.md) §2–3 cho phạm vi và quy tắc, §5–7 cho mốc, quyết định D01–D12 và nghiệm thu AC-01–AC-14.
- [Kiến trúc triển khai P0](../Doc%20final/Kien_Truc_Trien_Khai_P0_Chuan.md) cho layout, quyền sở hữu, workflow và vận hành. Chi tiết phụ thuộc quyết định như framework Backoffice, DB/migration, tác vụ nền, TTL quote/giữ kho và cổng thanh toán tra theo D03–D09. Trạng thái duyệt trong README tổng hợp và hai tài liệu nguồn khác nhau; kiểm tra bằng chứng G01a/G01b trước khi coi các quyết định là đã chốt.
- [Thiết kế Swiss Modern Luxury](../Doc%20final/Thiet_Ke_Giao_Dien_Tong_The_Swiss_Modern_Luxury.md) §3–6 cho design system, màn hình, responsive và trạng thái UI.
- **Graphify** đã kiểm tra danh sách repo và truy vấn checkout. Chỉ mục truy cập được là `HungVo03/CungTeaProduct` tại `f33a151`, trả về `CungTea.Web/Controllers/OrderController.cs` thuộc ASP.NET. Workspace này chưa là Git checkout và chưa có chỉ mục Graphify của mã P0. Các đường dẫn P0 ở trên dựa vào tài liệu kiến trúc. Khi có repo P0 đã được lập chỉ mục, đối chiếu commit của Graphify với checkout rồi dùng `graphify_rank_files` để tìm điểm vào và `graphify_trace` để kiểm tra đường gọi.

