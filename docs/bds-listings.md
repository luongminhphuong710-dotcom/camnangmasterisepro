# BĐS: Tin ký gửi (Nguồn hàng) & Khách hàng

Luồng quản trị tin **Cho thuê / Chuyển nhượng** và khách quan tâm, dùng một file Google Sheet:
**Cẩm nang Masterise – BĐS (Nguồn hàng & Khách hàng)** (`1dRtItn7QIgxOuPgLsdkP5GjAdilwcslPPhaRv64XYYk`).

| Tab | Nội dung |
|---|---|
| Hướng dẫn | Cách dùng; B3 link trang đăng tin ký gửi; B4 thời điểm cài đồng bộ |
| Nguồn hàng | Mỗi căn một dòng `BDS-xxxx` (đăng trên web) hoặc `BDS-Nxxxx` (nhập tay). Cột Trạng thái điều khiển đăng / gỡ trên web |
| Khách hàng | Mỗi khách một dòng `KH-xxxx`, lấy tự động từ web mỗi 5 phút |

## Luồng

1. **Đăng tin trên web:** nút "Đăng tin ký gửi" trên tab Cho thuê / Chuyển nhượng → trang `/ky-gui-can-ho`
   (`?type=cho-thue|chuyen-nhuong&project=<slug>` chọn sẵn). Form gồm: hình thức, dự án, tòa/tầng, loại căn, diện tích,
   giá (xem trước "Hiển thị: 15 triệu/tháng"), nội thất, hướng, pháp lý, tiêu đề (không bắt buộc), mô tả, mã căn nội bộ,
   **1–5 ảnh**, họ tên, SĐT, email, vai trò, thời gian liên hệ, ô xác nhận.
2. **Ảnh:** trình duyệt thu nhỏ mỗi ảnh còn tối đa 1600px (JPEG), xin chữ ký ở `POST /api/listing-submissions?action=sign`
   rồi tải **thẳng lên Cloudinary** (gói miễn phí, thư mục `ky-gui`, tag `ky-gui-cho-duyet`). Ảnh không đi qua Vercel.
3. **Gửi tin:** `POST /api/listing-submissions` kiểm tra dữ liệu, chỉ nhận ảnh thuộc Cloudinary của web, lưu bảng
   `listing_submissions` (Neon). Tin **chưa lên web**; người đăng thấy mã `BDS-xxxx` và lời báo "chờ duyệt".
4. **Về Sheet + email:** mỗi 5 phút `syncFromWeb()` gọi `GET /api/store-submissions?action=submissions&after=<seq>`,
   thêm dòng "Nguồn hàng" trạng thái **Chờ duyệt** (Nguồn: Web) và gửi email cho admin kèm thông tin, giá, ảnh thu nhỏ,
   nút mở Sheet.
5. **Duyệt:** sửa tiêu đề / giá / mô tả nếu cần, đổi Trạng thái thành **OK** → script gọi
   `POST /api/store-submissions?action=publish` (danh mục Cho thuê / Chuyển nhượng, `phone` để trống, `listing:{…}`,
   ảnh Cloudinary dùng nguyên link). Xong thì **Đã đăng**, ghi ID và link trên web. Không đăng thì chọn **Từ chối**.
   - **Gỡ khỏi web** → gỡ, trạng thái **Đã gỡ**. **Đã giao dịch** → gỡ, giữ trạng thái Đã giao dịch.
   - Sửa dòng Đã đăng rồi đổi lại **OK** để cập nhật tin.
   - Có thể tự thêm dòng (để trống Mã, ghi Nguồn "Nhập tay"); ảnh dán link Cloudinary hoặc Google Drive.
6. **Khách quan tâm:** trên trang tin có nút "Nhận thông tin căn này"; trên danh sách có "Đăng ký tìm căn".
   Form web gửi `POST /api/listing-leads` → bảng `listing_leads`. `syncFromWeb()` thêm dòng "Khách hàng" trạng thái
   **Mới**, nối với mã căn qua cột "ID trên web", gợi ý tối đa 5 căn đang đăng phù hợp, cập nhật cột "Số khách quan tâm"
   bên Nguồn hàng, gửi email.

Số điện thoại chủ nhà và khách chỉ nằm trong Sheet / database, không hiện trên web.

## Chống spam

- Tin ký gửi: bắt buộc các trường chính, SĐT Việt Nam hợp lệ, 1–5 ảnh, ô xác nhận; honeypot `website`;
  tối đa 5 tin / IP / giờ, 15 lần xin chữ ký tải ảnh / IP / giờ (bảng `listing_upload_signatures`);
  bấm gửi 2 lần trong 2 phút cùng SĐT thì chỉ lưu 1 tin.
- Khách: bắt buộc tên, SĐT, ô đồng ý; honeypot; 8 lần / IP / 10 phút; bỏ bản trùng (cùng SĐT, cùng tin, 5 phút).
- IP chỉ lưu dạng băm.

## Cài đặt Apps Script (một lần)

Dự án Apps Script **riêng**, gắn với file Sheet BĐS (không dùng chung với script Gian hàng, vì mỗi script xóa và cài
lại trigger của chính nó).

1. Mở Sheet BĐS → **Tiện ích mở rộng → Apps Script**.
2. Dán `scripts/apps-script/bds-listings.gs` vào `Code.gs`. Bật "Hiển thị tệp kê khai appsscript.json" trong Cài đặt dự án,
   dán `scripts/apps-script/bds-appsscript.json` vào `appsscript.json`.
3. Thay `SYNC_SECRET: '__SECRET__'` bằng giá trị giống dòng `SYNC_SECRET` trong script Gian hàng
   (= biến môi trường `STORE_SYNC_SECRET` trên Vercel). Không đưa giá trị này vào repo hay chat.
4. Chọn hàm `setupBds` → **Chạy** → cấp đủ quyền. Hàm lấy danh sách dự án, cài trigger, ghi tab Hướng dẫn và kéo ngay
   các tin / khách đã có trên web về Sheet.

Trigger: `onBdsEdit` (sửa Sheet), `syncFromWeb` (5 phút), `processPendingRows` (10 phút), `refreshOptions`
(06:00 hằng ngày, cập nhật danh sách dự án). Menu **BĐS** trên Sheet có các lệnh chạy ngay.

## API liên quan

| Endpoint | Ai gọi | Việc |
|---|---|---|
| `GET /ky-gui-can-ho` | Trình duyệt | Trang đăng tin ký gửi |
| `POST /api/listing-submissions?action=sign` | Trình duyệt | Chữ ký tải ảnh lên Cloudinary |
| `POST /api/listing-submissions` | Trình duyệt | Lưu tin ký gửi chờ duyệt |
| `POST /api/listing-leads` | Trình duyệt | Ghi khách quan tâm |
| `GET /api/store-submissions?action=submissions&after=N` | Apps Script (secret) | Tin ký gửi mới sau `seq` N |
| `GET /api/store-submissions?action=leads&after=N` | Apps Script (secret) | Khách mới sau `seq` N |
| `POST /api/store-submissions?action=publish` / `unpublish` | Apps Script (secret) | Đăng / gỡ tin |
