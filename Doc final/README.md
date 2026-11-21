# BỘ HỒ SƠ THIẾT KẾ & TRIỂN KHAI CHÍNH THỨC (DOC FINAL)
## Nền Tảng Kinh Doanh Trà & Trà Sữa Đa Kênh (Phạm Vi P0)

**Trạng thái:** Đã chuẩn hóa toàn diện & phê duyệt chính thức  
**Thư mục lưu trữ:** `E:\Projec E-Commerce\Doc final`  
**Cập nhật lần cuối:** 20/11/2026

---

## CẤU TRÚC BỘ HỒ SƠ DỰ ÁN

Thư mục này chứa đầy đủ 3 trụ cột tài liệu kỹ thuật, nghiệp vụ và thiết kế chuẩn mực nhất của toàn bộ dự án:

```text
E:\Projec E-Commerce\Doc final\
├── README.md                                          # Mục lục & hướng dẫn tổng quan bộ hồ sơ
├── Proposal_v2.0_Chuan.md                             # [Trụ cột 1] Đề xuất kinh doanh & Nghiệp vụ P0
├── Kien_Truc_Trien_Khai_P0_Chuan.md                   # [Trụ cột 2] Thiết kế Kiến trúc Kỹ thuật Modular Monolith
├── Thiet_Ke_Giao_Dien_Tong_The_Swiss_Modern_Luxury.md # [Trụ cột 3] Đặc tả Thiết kế Giao diện UI/UX Swiss Modern Luxury
└── screenshots/                                       # Bộ ảnh chụp màn hình Demo thực tế (High-Resolution)
    ├── 01_hero_desktop.png                            # Trang chủ & Hero Banner (Desktop 1440px)
    ├── 02_menu_collection.png                         # Thực đơn tinh tuyển & Bộ lọc tab phẳng
    ├── 03_customizer_modal.png                        # Modal tùy biến ly trà (Size/Đường/Đá/Topping)
    ├── 04_cart_drawer.png                             # Ngăn kéo giỏ hàng & Báo giá tài chính P0 (Coupon TEA10)
    ├── 05_terroir_story.png                           # Khối kể chuyện thổ nhưỡng & Cam kết nguyên bản
    └── 06_mobile_view.png                             # Giao diện responsive trên di động (iPhone 390px)
```

---

## CHI TIẾT TỪNG TÀI LIỆU CHÍNH THỨC

### 1. [Proposal v2.0 Chuẩn Nghiệp Vụ](file:///e:/Projec%20E-Commerce/Doc%20final/Proposal_v2.0_Chuan.md)
* **Tệp:** `Proposal_v2.0_Chuan.md`
* **Nội dung cốt lõi:**
  - Phạm vi cam kết P0 (Một thương hiệu, một cửa hàng, 2 kênh bán: Website & POS tại quầy).
  - Quy tắc nghiệp vụ bắt buộc: Báo giá (Quote TTL 5 phút), phân bổ giảm giá phần dư lớn nhất xuống từng ly, nguyên tắc tiêu hao và khóa tồn kho (OnHand, Reserved, Available).
  - Ma trận nghiệm thu P0 chuẩn mực gồm 14 tiêu chí kỹ thuật: từ `AC-01` (Đặt đơn website khách vãng lai) đến `AC-14` (Phục hồi RPO ≤ 15 phút, RTO ≤ 4 giờ).

### 2. [Thiết Kế Kiến Trúc Triển Khai P0 Chuẩn Kỹ Thuật](file:///e:/Projec%20E-Commerce/Doc%20final/Kien_Truc_Trien_Khai_P0_Chuan.md)
* **Tệp:** `Kien_Truc_Trien_Khai_P0_Chuan.md`
* **Nội dung cốt lõi:**
  - Kiến trúc hệ thống: **Modular Monolith** trong pnpm workspace.
  - Phân tầng ứng dụng: Storefront (Next.js), Backoffice Admin/POS/KDS/Kho (React), Backend API & Worker (NestJS), PostgreSQL & Kho lưu trữ S3-compatible.
  - Phân rã 10 module độc lập với quyền sở hữu dữ liệu rõ ràng: `access`, `catalog`, `pricing`, `orders`, `payments`, `inventory`, `fulfillment`, `content`, `customers`, `reporting`.
  - Luồng giao dịch an toàn: Transactional Outbox, Khóa chống trùng Idempotency-Key, Kênh thông báo Server-Sent Events (SSE) theo thời gian thực.

### 3. [Đặc Tả Thiết Kế Giao Diện UI/UX Swiss Modern Luxury](file:///e:/Projec%20E-Commerce/Doc%20final/Thiet_Ke_Giao_Dien_Tong_The_Swiss_Modern_Luxury.md)
* **Tệp:** `Thiet_Ke_Giao_Dien_Tong_The_Swiss_Modern_Luxury.md`
* **Nội dung cốt lõi:**
  - Ngôn ngữ thiết kế chính thức: **Swiss Modern Luxury (Apple / Polestar)** — Tối giản, sang trọng, khoảng trắng có chủ đích, chuyển động có chiều sâu.
  - Hệ thống Design System: Bảng màu Token (`#F9F9F8`, `#111614`, `#1E3F32`, `#C58F49`), Typography (*Newsreader Serif* kết hợp *Plus Jakarta Sans*), quy chuẩn chuyển động lò xo (Spring easing), Con trỏ chuột tương tác (Magnetic Custom Cursor), cuộn trang phóng to ảnh (Scroll-driven scale).
  - Đặc tả chi tiết 7 phân hệ giao diện: Storefront, POS bán hàng, Màn hình pha chế KDS, Quản trị CMS Builder, Kho & Định lượng BOM, Báo cáo tài chính, CRM & Quyền riêng tư.
  - Tiêu chuẩn tiếp cận WCAG 2.2 AA và Ma trận 8 trạng thái giao diện chuẩn.
  - Tích hợp liên kết và ảnh minh họa trực quan từ bộ 6 ảnh chụp màn hình trong thư mục `screenshots/`.

---

## MÃ NGUỒN DEMO THỰC TẾ & MÁY CHỦ KIỂM THỬ

* **Mã nguồn Demo đã chốt:** [demo/demo1-swiss-luxury/index.html](file:///e:/Projec%20E-Commerce/demo/demo1-swiss-luxury/index.html)
* **Máy chủ chạy trực tiếp tại:** [http://localhost:3000/demo/demo1-swiss-luxury/index.html](http://localhost:3000/demo/demo1-swiss-luxury/index.html)
* **Master Showcase Hub:** [http://localhost:3000/demo/index.html](http://localhost:3000/demo/index.html)
