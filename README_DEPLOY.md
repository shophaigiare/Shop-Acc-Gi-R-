# Tạp Hóa Shop Hải — Bản Full-Stack Đồng Bộ Thật Đa Thiết Bị

Dự án này gồm **Backend Node.js + Express + Database thật (`data/db.json`) + Đồng bộ thời gian thực (SSE)** để:
- Mọi thao tác của **Admin** (thêm/sửa/xóa acc, đổi giá, duyệt đánh giá, tạo mã giảm giá, chỉnh số dư, đổi giao diện/chủ đề mùa) **tất cả người dùng trên điện thoại/máy tính khác thấy ngay lập tức**.
- Mọi **link trang cá nhân `#/@ten_cua_ban`** đều lấy dữ liệu thật từ máy chủ — gửi link cho người khác mở trên thiết bị khác sẽ thấy đúng Avatar 3D xoay 360°, khung động, ảnh bìa, chữ ký và hiệu ứng VIP.
- Mật khẩu được băm bằng `scrypt` + salt ngẫu nhiên ở phía máy chủ, quyền Admin được kiểm tra nghiêm ngặt bằng token.

---

## 1. Cấu trúc thư mục
- `server.js` — Máy chủ API REST + Server-Sent Events (SSE) đồng bộ thời gian thực.
- `db.js` — Lớp lưu trữ dữ liệu bền vững vào `data/db.json` (tự tạo dữ liệu mẫu khi chạy lần đầu).
- `public/index.html` — Giao diện Tạp Hóa Shop Hải hoàn chỉnh kèm cầu nối tự động đồng bộ máy chủ.
- `package.json` — Cấu hình dự án Node.js (chỉ cần `express` và `cors`).

---

## 2. Chạy thử trên máy tính (Local)
Yêu cầu: cài **Node.js 18+** tại https://nodejs.org.

Mở Terminal / CMD trong thư mục dự án và chạy:
```bash
npm install
npm start
```
Mở trình duyệt vào: `http://localhost:3000`
- Trên thanh trạng thái đầu trang sẽ hiện chấm xanh **`● Live Sync`** báo hiệu đã kết nối máy chủ thật.

> **Đổi mật khẩu Admin trước khi đưa lên mạng:**
> ```bash
> # Linux / macOS
> ADMIN_PASSWORD="MatKhauManhCuaBan@2026" npm start
>
> # Windows PowerShell
> $env:ADMIN_PASSWORD="MatKhauManhCuaBan@2026"; npm start
> ```

---

## 3. Đưa lên mạng lấy link HTTPS thật miễn phí (Render.com — khuyến nghị)
1. Tạo 1 repository mới trên GitHub và tải toàn bộ thư mục này lên (gồm `server.js`, `db.js`, `package.json`, `public/index.html`).
2. Vào **https://render.com** → đăng nhập bằng GitHub → chọn **New +** → **Web Service**.
3. Chọn repo vừa tạo và điền:
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Vào mục **Environment Variables**, thêm:
   - `ADMIN_PASSWORD` = mật khẩu admin riêng của bạn (nếu không đặt, mặc định là `1`).
5. Nhấn **Deploy Web Service**. Chờ ~2 phút bạn sẽ có link công khai dạng `https://taphoa-shop-hai.onrender.com` — gửi link này cho bất kỳ ai trên bất kỳ thiết bị nào đều thấy dữ liệu thật đồng bộ tức thì!

---

## 4. Lưu ý quan trọng khi chạy production
- Nếu dùng Render gói miễn phí, ổ cứng có thể reset khi khởi động lại sau một thời gian dài; để lưu trữ vĩnh viễn hàng năm, gắn thêm **Persistent Disk** (Render/Railway) hoặc nâng cấp `db.js` sang **PostgreSQL / Supabase / MongoDB**.
- Kiểm tra tình trạng máy chủ bất kỳ lúc nào tại: `https://<ten-mien>/api/health`.
- API trang cá nhân công khai: `https://<ten-mien>/api/public/@<slug>`.
