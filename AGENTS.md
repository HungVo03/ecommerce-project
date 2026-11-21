# Cách làm việc

- Trả lời ngắn gọn, đi thẳng vào trọng tâm và kết quả cần thiết.
- Không làm lan man hoặc thiết kế quá mức; chỉ sửa đúng phần cần thiết.
- Giải thích ngắn gọn những gì cần để hiểu kết quả.

## Tra cứu mã nguồn

- Đọc [Sources/PROJECT_MAP.md](Sources/PROJECT_MAP.md) trước khi tìm mã nguồn. Dựa vào tính năng hoặc mã nghiệm thu để xác định module và luồng xử lý.
- Chỉ mở các file liên quan trực tiếp đến yêu cầu. Nếu bản đồ thiếu thông tin hoặc đường dẫn đã đổi, dùng `rg` trong các thư mục liên quan để xác định vị trí hiện tại.
- Khi thêm, đổi tên, di chuyển hoặc xóa module, thư mục hay điểm vào của luồng xử lý, cập nhật các mục tương ứng trong `Sources/PROJECT_MAP.md` cùng với thay đổi đó.

## Xây dựng dự án theo kế hoạch

Quy trình tự động thực hiện khi người dùng nhập: **"xây dựng dự án theo kế hoạch"** (kèm link Google Sheet hoặc yêu cầu cung cấp link Sheet nếu chưa có):

1. **Đọc danh sách công việc từ Google Sheet**:
   - Sử dụng công cụ Google Sheets (`gsheets`) đọc toàn bộ các cột và dòng trong sheet chứa kế hoạch nhiệm vụ dự án (`Task`).
   - Sheet gồm 2 cột trạng thái độc lập: **Trạng thái FE** và **Trạng thái BE**.
   - **Chỉ lọc và thực hiện phần việc (FE hoặc BE) có trạng thái "Chưa bắt đầu"** (hoặc `Chưa thực hiện` / `Chờ thực hiện`). Bỏ qua các phần việc đã hoàn thành hoặc không thuộc phạm vi đảm nhiệm. Sắp xếp và chọn task tiếp theo theo thứ tự ưu tiên trong sheet.

2. **Quy trình thực hiện tuần tự từng task**:
 - link yêu cầu : https://docs.google.com/spreadsheets/d/1zkSqrZKjhemSrpSTC7BkCj3e_t3Vb23DQ8lW0Obyvxs/edit?gid=458079254#gid=458079254
   - **Quy tắc cập nhật trạng thái (FE / BE riêng biệt)**:
     - Làm phần nào thì **chỉ cập nhật trạng thái của đúng phần đó** (cột **`Trạng thái FE`** nếu làm Frontend, hoặc cột **`Trạng thái BE`** nếu làm Backend). Không tự ý thay đổi cột trạng thái của phần còn lại.
     - Khi bắt đầu: Cập nhật cột phụ trách sang **"Đang làm"** (hoặc `In Progress`).
     - Sau khi lập trình và kiểm tra xác minh thành công: Cập nhật cột phụ trách sang **"Hoàn tất"** (hoặc `Hoàn thành` / `Done`).
   - **Đọc kỹ nội dung từng cột của task**: Đọc toàn bộ các cột thông tin của dòng task đó (Mã task, Tên task, Mô tả yêu cầu, Hướng dẫn thực hiện, Tiêu chí nghiệm thu/AC, Phân hệ/Module...) để nắm vững toàn bộ yêu cầu và hướng dẫn kỹ thuật trước khi bắt đầu lập trình.
   - **Tra cứu tài liệu liên quan theo tính chất công việc**:
     - *Kiến trúc kỹ thuật, Backend, Database, API, Worker, Transaction*: Đọc [Doc final/Kien_Truc_Trien_Khai_P0_Chuan.md](Doc%20final/Kien_Truc_Trien_Khai_P0_Chuan.md), [Sources/PROJECT_MAP.md](Sources/PROJECT_MAP.md) và [Sources/CODE_RULES.md](Sources/CODE_RULES.md).
     - *Giao diện, UI/UX, Component, Styling, Trạng thái màn hình*: Đọc [Doc final/Thiet_Ke_Giao_Dien_Tong_The_Swiss_Modern_Luxury.md](Doc%20final/Thiet_Ke_Giao_Dien_Tong_The_Swiss_Modern_Luxury.md) và tham chiếu bộ ảnh chụp mẫu tại [Doc final/screenshots/](Doc%20final/screenshots/).
     - *Nghiệp vụ bán hàng, Báo giá, Kho hàng BOM, Tiêu chí nghiệm thu*: Đọc [Doc final/Proposal_v2.0_Chuan.md](Doc%20final/Proposal_v2.0_Chuan.md).
   - **Tiến hành lập trình**: Triển khai mã nguồn đúng phạm vi yêu cầu của task (FE hoặc BE), tuân thủ các quy tắc trong `CODE_RULES.md` và kiến trúc trong `PROJECT_MAP.md`.
   - **Kiểm tra và cập nhật hoàn thành**: Xác minh chất lượng công việc hoàn thành, sau đó cập nhật đúng cột trạng thái tương ứng (`Trạng thái FE` hoặc `Trạng thái BE`).
   - **Tiếp tục lặp lại**: Tự động chuyển sang task kế tiếp theo danh sách cho đến khi hoàn tất toàn bộ kế hoạch.
