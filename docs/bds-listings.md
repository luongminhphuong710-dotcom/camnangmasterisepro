# BĐS: Ký gửi căn hộ (Nguồn hàng) & Khách hàng

Luồng quản trị tin **Cho thuê / Chuyển nhượng** và khách quan tâm, dùng một file Google Sheet:
**Cẩm nang Masterise – BĐS (Nguồn hàng & Khách hàng)** (`1dRtItn7QIgxOuPgLsdkP5GjAdilwcslPPhaRv64XYYk`).

| Tab | Nội dung |
|---|---|
| Hướng dẫn | Cách dùng, link Form ký gửi (B3) và link sửa Form (B4) |
| Nguồn hàng | Mỗi căn ký gửi một dòng `BDS-xxxx`. Cột Trạng thái điều khiển việc đăng / gỡ trên web |
| Khách hàng | Mỗi khách một dòng `KH-xxxx`, lấy tự động từ web mỗi 5 phút |
| Dữ liệu Form ký gửi (gốc) | Câu trả lời thô của Google Form, không sửa |

## Luồng

1. **Ký gửi:** nút "Ký gửi căn hộ" trên tab Cho thuê / Chuyển nhượng → `/ky-gui-can-ho` → chuyển tới Google Form
   (link Form lưu trong `site_settings` khóa `bds-consign-form-url`; chưa có thì về `/contact`).
2. **Form gửi:** Apps Script thêm dòng vào "Nguồn hàng" với trạng thái **Chờ duyệt**, đổi giá chữ ("15 triệu", "5,2 tỷ")
   sang số đồng, gửi email báo.
3. **Duyệt:** sửa tiêu đề / giá / mô tả nếu cần, đổi Trạng thái thành **OK** → script tải ảnh lên Cloudinary và gọi
   `POST /api/store-submissions?action=publish` với danh mục Cho thuê / Chuyển nhượng, `phone` để trống, `listing:{…}`.
   Xong thì trạng thái **Đã đăng**, ghi ID và link trên web.
   - **Gỡ khỏi web** → gỡ, trạng thái **Đã gỡ**. **Đã giao dịch** → gỡ, giữ trạng thái Đã giao dịch.
   - Sửa dòng Đã đăng rồi đổi lại **OK** để cập nhật tin.
4. **Khách quan tâm:** trên trang tin có nút "Nhận thông tin căn này"; trên danh sách có "Đăng ký tìm căn".
   Form web gửi `POST /api/listing-leads` → bảng `listing_leads` (Neon).
5. **Về Sheet:** mỗi 5 phút `pullLeads()` gọi `GET /api/store-submissions?action=leads&after=<seq>`, thêm dòng
   "Khách hàng" trạng thái **Mới**, nối với mã căn qua cột "ID trên web", gợi ý tối đa 5 căn đang đăng phù hợp
   (đúng hình thức, dự án, loại căn), cập nhật cột "Số khách quan tâm" bên Nguồn hàng, gửi email.

Số điện thoại chủ nhà và khách chỉ nằm trong Sheet / database, không hiện trên web.

## Bảo vệ form khách trên web

- Bắt buộc tên, SĐT Việt Nam hợp lệ và ô đồng ý.
- Honeypot `website`; tối đa 8 lần gửi / IP / 10 phút (IP lưu dạng băm); bỏ qua bản trùng (cùng SĐT, cùng tin, 5 phút).
- Thông tin tin rao (tên, giá, dự án) lấy từ database, không tin dữ liệu trình duyệt gửi lên.

## Cài đặt Apps Script (một lần)

Dự án Apps Script **riêng**, gắn với file Sheet BĐS (không dùng chung với script Gian hàng, vì mỗi script xóa và cài
lại trigger của chính nó).

1. Mở Sheet BĐS → **Tiện ích mở rộng → Apps Script**.
2. Dán `scripts/apps-script/bds-listings.gs` vào `Code.gs`. Bật "Hiển thị tệp kê khai appsscript.json" trong Cài đặt dự án,
   dán `scripts/apps-script/appsscript.json`.
3. Thay `SYNC_SECRET: '__SECRET__'` bằng giá trị giống dòng `SYNC_SECRET` trong script Gian hàng
   (= biến môi trường `STORE_SYNC_SECRET` trên Vercel). Không đưa giá trị này vào repo hay chat.
4. Chọn hàm `setupBds` → **Chạy** → cấp đủ quyền. Hàm sẽ: tạo Form, gắn Form vào Sheet, chuyển Form vào thư mục chung,
   ghi link vào tab Hướng dẫn, báo link cho web (nút "Ký gửi căn hộ" bắt đầu trỏ tới Form), cài trigger.
5. Mở link sửa Form (Hướng dẫn!B4), thêm câu hỏi **Tải tệp lên** tên đúng `Ảnh căn hộ` (chỉ ảnh, tối đa 10 tệp, không bắt buộc).
   Apps Script không tạo được loại câu hỏi này.

Trigger: `onConsignFormSubmit` (gửi Form), `onBdsEdit` (sửa Sheet), `pullLeads` (5 phút), `processPendingRows` (10 phút),
`refreshOptions` (06:00 hằng ngày, cập nhật danh sách dự án). Menu **BĐS** trên Sheet có các lệnh chạy ngay.

## API liên quan

| Endpoint | Ai gọi | Việc |
|---|---|---|
| `POST /api/listing-leads` | Trình duyệt | Ghi khách quan tâm |
| `GET /api/store-submissions?action=leads&after=N` | Apps Script (secret) | Khách mới sau `seq` N |
| `POST /api/store-submissions?action=consign-form` | Apps Script (secret) | Lưu link Form ký gửi |
| `POST /api/store-submissions?action=publish` / `unpublish` | Apps Script (secret) | Đăng / gỡ tin |
| `GET /ky-gui-can-ho` | Trình duyệt | Chuyển tới Form ký gửi |
