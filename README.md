# QNU RoomFinder — Hệ thống Tìm kiếm & Đặt phòng học trống

**QNU RoomFinder** là ứng dụng web hỗ trợ sinh viên và giảng viên Trường Đại học Quy Nhơn tìm kiếm, đặt phòng học trống theo thời gian thực; đồng thời giúp quản trị viên quản lý tập trung toàn bộ phòng học, thời khóa biểu giảng đường, lượt đặt phòng, sự cố cơ sở vật chất và thống kê khai thác phòng trên một giao diện thống nhất.

---

## Mục lục

- [Tính năng chính](#tính-năng-chính)
- [Quy định nghiệp vụ & Trạng thái đặt phòng](#quy-định-nghiệp-vụ--trạng-thái-đặt-phòng)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Kiến trúc hệ thống](#kiến-trúc-hệ-thống)
- [Yêu cầu môi trường](#yêu-cầu-môi-trường)
- [Cài đặt và khởi chạy](#cài-đặt-và-khởi-chạy)
- [Cấu hình biến môi trường](#cấu-hình-biến-môi-trường)
- [Danh sách nhóm API](#danh-sách-nhóm-api)
- [Kiểm thử & Kiểm tra mã nguồn](#kiểm-thử--kiểm-tra-mã-nguồn)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Lưu ý triển khai](#lưu-ý-triển-khai)

---

## Tính năng chính

### 1. Xác thực, phân quyền & bảo mật
- Đăng ký tài khoản phân tách email trường theo vai trò:
  - **Sinh viên (`STUDENT`):** bắt buộc dùng email đuôi `@st.qnu.edu.vn`.
  - **Giảng viên (`LECTURER`):** bắt buộc dùng email đuôi `@qnu.edu.vn`.
  - Chặn hoàn toàn tự đăng ký quyền **Quản trị viên (`ADMIN`)** ở cổng công khai.
- Đăng nhập bằng Email hoặc Mã sinh viên/cán bộ kèm **Captcha dùng 1 lần** (vòng đếm ngược 60 giây, chống gửi lại mã cũ), tùy chọn ghi nhớ đăng nhập và hỗ trợ **Google OAuth**.
- Khôi phục mật khẩu qua email (gửi mã 6 ký tự kèm đường dẫn `/reset-password?token=...`, hiệu lực 15 phút) và đổi mật khẩu trong hồ sơ cá nhân.
- Bảo vệ route nội bộ (`/student` và `/admin/*`) theo JWT và vai trò (`ProtectedRoute` + `JwtAuthGuard` + `RolesGuard`).

### 2. Dành cho Sinh viên và Giảng viên (`/student`)
- **Tổng quan cá nhân:** Thanh KPI 4 cột thời gian thực (Lượt đăng ký học kỳ, Yêu cầu chờ duyệt, Lịch sắp diễn ra, Sự cố đã báo cáo), chuông thông báo trực tiếp trên topbar.
- **Gợi ý phòng thông minh:** Phân tích lịch sử đặt phòng thành công để tự động hiển thị popup đề xuất phòng quen còn trống (tự động chuyển sang phòng #2 khi phòng #1 bận, hỗ trợ *Đặt phòng ngay* hoặc *Bỏ qua*).
- **Tìm kiếm & Đặt phòng 3 bước:** Hỗ trợ đủ **8 ca học đến 22:00** (`Ca 1–5`: Tiết 1–10 `07:00–16:45`, `Ca 6–8`: Ban đêm `17:00–22:00`), lọc theo tòa nhà (A1–A8), loại phòng (Lý thuyết / Thực hành), sức chứa tối thiểu, mục đích sử dụng và phân trang.
- **Quản lý vòng đời lượt đặt (`Lịch đã đăng ký`):** Xem chi tiết, xem lý do từ chối, hủy lịch trước `>= 30 phút`, nhận phòng (Check-in) trong khung `15–5 phút` trước giờ học, gia hạn thời gian sử dụng và kết thúc sớm.
- **Báo cáo sự cố & Hồ sơ cá nhân:** Gửi báo cáo sự cố kèm ảnh minh họa (`JPG/PNG/WEBP/GIF`, tối đa 5 MB), theo dõi trạng thái xử lý và đọc **Ghi chú phản hồi của Admin**; cập nhật hồ sơ và tùy chọn nhận thông báo.
- **Trợ lý ảo Chatbot QNU:** Hoạt động sau khi đăng nhập, kết nối API thực để tra cứu phòng trống đủ Ca 1–Ca 8, xem lịch mượn phòng cá nhân, giải đáp quy định, hỗ trợ nhập giọng nói tiếng Việt (Micro) và đính kèm ảnh/tệp.
- **Giao diện Responsive:** Tối ưu hiển thị trên Máy tính, Tablet (`768px`) và Điện thoại (`375px`).

### 3. Dành cho Quản trị viên (`/admin/*`)
- **Tổng quan hệ thống (`/admin/stats`):** 4 KPI thời gian thực (Phòng đang trống kèm `%` sẵn sàng, Lượt đặt hôm nay, Lượt không đến, Sự cố mới) và biểu đồ tần suất sử dụng theo giờ đủ **16 khung giờ `7h`–`22h`**.
- **Thống kê & Phân tích (`/admin/analytics`):** Lọc theo `Hôm nay / 7 ngày / 30 ngày / 90 ngày / Tất cả`, biểu đồ đường, biểu đồ Donut tỷ lệ trạng thái, Top phòng đặt nhiều nhất và xuất báo cáo CSV (UTF-8 BOM).
- **Quản lý lượt đặt phòng (`/admin/bookings`):** Lọc theo ngày/tòa nhà/trạng thái, duyệt phòng, hủy duyệt kèm lý do bắt buộc và xuất file CSV (`luot-dat-phong.csv`, UTF-8 BOM).
- **Quản lý phòng học (`/admin/rooms`):** Thêm, sửa, xóa phòng (chống trùng tên), xem thiết bị từ CSDL và **Khóa / Mở khóa nhanh** (phòng bị khóa tự động ẩn khỏi tìm kiếm của sinh viên).
- **Quản lý thời khóa biểu (`/admin/schedules`):** Lưới lịch giảng đường theo tuần, thêm/sửa/xóa thủ công có kiểm tra trùng lịch và **Import hàng loạt từ Excel (`.xlsx`) / CSV (`<= 5 MB`)**.
- **Quản lý báo cáo sự cố (`/admin/incidents`):** Lọc đa tiêu chí, tạo mới báo cáo, cập nhật tiến độ 5 trạng thái (`Mới → Đã tiếp nhận → Đang xử lý → Đã khắc phục → Đã đóng`) kèm **Ghi chú phản hồi** đồng bộ sang người dùng.
- **Quản lý tài khoản (`/admin/users`):** Thêm tài khoản mới trực tiếp cho cả 3 vai trò, sửa thông tin/đổi vai trò/đặt lại mật khẩu, khóa/mở khóa tài khoản và theo dõi tài khoản đang bị tạm khóa quyền đặt phòng.
- **Cấu hình hệ thống (`/admin/settings`):** 6 tab thiết lập (Cấu hình chung, Quy định đặt phòng, 8 Ca học đến 22:00, Thông báo & Email, Phân quyền & Bảo mật, Sao lưu dữ liệu) lưu bền vững vào bảng `system_settings` trong MySQL.

---

## Quy định nghiệp vụ & Trạng thái đặt phòng

### Các quy định tự động hóa chính
- **Đặt phòng:** Đặt từ hôm nay đến tối đa **7 ngày tới**; thời lượng mỗi lượt **không quá 4 tiếng**; tối đa **3 lượt/ngày**; **chỉ đặt đến 22:00** (từ 22:00 trở đi không thể đặt cho ngày hôm nay); ưu tiên phòng có sức chứa nhỏ hơn phù hợp nhu cầu; dùng Transaction + khóa ghi (`FOR UPDATE`) chống đặt trùng đồng thời.
- **Hủy lịch:** Chỉ cho phép hủy trước giờ bắt đầu **ít nhất 30 phút**.
- **Nhận phòng (Check-in) & Cron Job (chạy mỗi phút):**
  - Gửi email nhắc nhận phòng trước **15 phút** (kèm link trực tiếp `/student?tab=history`).
  - Nút **Nhận phòng** chỉ mở trong khoảng **15 phút đến 5 phút** trước giờ bắt đầu.
  - Tự động hủy sang **`Tự hủy - No-show`** tại mốc trước giờ bắt đầu **5 phút** nếu chưa nhận phòng.
  - **Khóa quyền đặt phòng 1 tháng:** Nếu tài khoản có **quá 3 lần không nhận phòng (No-show) trong 1 tháng**, quyền đặt phòng sẽ bị tạm khóa **1 tháng** và tự động mở lại vào tháng sau (tài khoản vẫn đăng nhập và xem lịch bình thường nhưng không thể đăng ký phòng mới).
  - Gửi email nhắc sắp hết giờ trước **5 phút** và tự động chuyển **`Hoàn thành`** khi hết giờ.
- **Gia hạn & Kết thúc sớm:** Chỉ gia hạn khi đang sử dụng **quá 2/3 thời gian đăng ký**, tổng thời gian **không quá 4 tiếng**, **không quá 22:00** và không trùng lịch giảng dạy/lượt đặt khác. Kết thúc sớm sẽ cập nhật lại giờ kết thúc thực tế và giải phóng phòng ngay.

### 8 trạng thái đặt phòng

| Trạng thái | Ý nghĩa |
| :--- | :--- |
| `Chờ duyệt` | Yêu cầu mới gửi, đang chờ quản trị viên xác nhận |
| `Đã đặt` | Đã được quản trị viên duyệt, chờ đến cửa sổ nhận phòng |
| `Không được duyệt` | Bị quản trị viên từ chối / hủy duyệt (kèm lý do) |
| `Đang sử dụng` | Đã xác nhận nhận phòng (Check-in) và đang sử dụng |
| `Hoàn thành` | Đã sử dụng xong hết thời gian đăng ký (tự động cập nhật) |
| `Kết thúc sớm` | Người dùng trả phòng trước giờ, cập nhật giờ kết thúc thực tế |
| `Đã hủy` | Người dùng chủ động hủy lịch trước giờ học `>= 30 phút` |
| `Tự hủy - No-show` | Hệ thống tự hủy trước giờ học 5 phút do không nhận phòng |

---

## Công nghệ sử dụng

| Thành phần | Công nghệ |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router 7, Axios |
| **Backend** | NestJS 12, TypeScript, `@nestjs/schedule` |
| **ORM & CSDL** | TypeORM, MySQL (`utf8mb4_unicode_ci`) |
| **Xác thực & Bảo mật** | JWT, Passport, `bcryptjs`, Captcha HMAC dùng 1 lần, Google OAuth |
| **Email & Tệp tin** | Nodemailer (SMTP), Multer (ảnh sự cố `<= 5 MB`), `read-excel-file` (Import `.xlsx`/`.csv`) |
| **Kiểm thử & Lint** | Vitest, Supertest, Oxlint (Backend), ESLint (Frontend) |

---

## Kiến trúc hệ thống

Hệ thống gồm 3 lớp tách biệt:
- **Frontend (`frontend/`):** Ứng dụng React SPA (mặc định chạy tại `http://localhost:5173`), giao tiếp REST API qua Axios có gắn tự động `Bearer <JWT>` và bảo vệ route theo vai trò.
- **Backend (`backend/`):** REST API NestJS (mặc định tại `http://localhost:3000/api`), chuẩn hóa kiểm tra dữ liệu đầu vào bằng `ValidationPipe({ whitelist: true, transform: true })`, chạy Cron Job mỗi phút và phục vụ ảnh sự cố tĩnh tại `/uploads/` với header `X-Content-Type-Options: nosniff`.
- **MySQL:** Lưu trữ 6 bảng chính (`users`, `rooms`, `schedules`, `bookings`, `incidents`, `system_settings`) chuẩn `utf8mb4_unicode_ci` với đầy đủ khóa ngoại và composite index tối ưu truy vấn đặt phòng.

---

## Yêu cầu môi trường

- **Node.js** `>= 20` và **npm**.
- **MySQL Server** `>= 8.0`.
- **Git** (nếu clone dự án).

---

## Cài đặt và khởi chạy

### 1. Lấy mã nguồn
```bash
git clone https://github.com/huynhngockhuongk46e/RoomFinder.git
cd RoomFinder
```

### 2. Tạo cơ sở dữ liệu MySQL
Khởi động MySQL và tạo database:
```sql
CREATE DATABASE phonghoc_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 3. Cấu hình và chạy Backend
Tạo file `backend/.env` theo mẫu ở mục [Cấu hình biến môi trường](#cấu-hình-biến-môi-trường), sau đó chạy:
```bash
cd backend
npm install
npm run start:dev
```
Backend mặc định chạy tại `http://localhost:3000` (tiền tố API: `http://localhost:3000/api`).

### 4. Cài đặt và chạy Frontend
Mở terminal thứ hai tại thư mục gốc dự án:
```bash
cd frontend
npm install
npm run dev
```
Frontend mặc định chạy tại `http://localhost:5173`.

---

## Cấu hình biến môi trường

### Backend (`backend/.env`)
```env
PORT=3000

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=your_mysql_password
DB_NAME=phonghoc_db

JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:5173

# Cấu hình SMTP gửi email (quên mật khẩu, nhắc nhận phòng 15p, nhắc hết giờ 5p)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your_email@gmail.com
MAIL_PASS=your_app_password

# Tùy chọn: Google OAuth Client ID (tạo từ Google Cloud Console)
GOOGLE_CLIENT_ID=
```

### Frontend (`frontend/.env` — tùy chọn)
```env
VITE_API_URL=http://localhost:3000/api
```
*(Nếu không khai báo, Frontend mặc định gọi `http://localhost:3000/api`.)*

> **Lưu ý:** Không commit file `.env` chứa thông tin mật khẩu thật lên Git.

---

## Danh sách nhóm API

Tất cả endpoint đều nằm dưới tiền tố `/api`:

| Nhóm | Đường dẫn | Chức năng chính |
| :--- | :--- | :--- |
| **Xác thực** | `/api/auth` | Captcha 60s, đăng ký (SV/GV), đăng nhập, Google OAuth, quên/đặt lại/đổi mật khẩu, `/me` |
| **Phòng học** | `/api/rooms` | Danh sách phòng, thêm/sửa/xóa, khóa/mở khóa trạng thái phòng |
| **Đặt phòng** | `/api/bookings` | Tìm phòng trống, gợi ý phòng thông minh, tạo lượt đặt, kiểm tra trạng thái khóa (`my-restriction`), lịch sử, duyệt/hủy duyệt, check-in, gia hạn, kết thúc sớm |
| **Thời khóa biểu** | `/api/schedules` | Xem, thêm/sửa/xóa lịch giảng đường và Import Excel/CSV |
| **Người dùng** | `/api/users` | Hồ sơ cá nhân (`me`), quản lý tài khoản, tạo user bởi Admin, đổi vai trò, khóa/mở khóa |
| **Sự cố** | `/api/incidents` | Gửi báo cáo sự cố kèm ảnh, xem báo cáo của tôi, cập nhật trạng thái & ghi chú phản hồi Admin |
| **Thống kê** | `/api/statistics` | KPI tổng quan, tần suất sử dụng theo giờ (`7h`–`22h`), top phòng, lượt không đến |
| **Cấu hình** | `/api/settings` | Đọc và lưu cấu hình hệ thống (8 ca học, quy định đặt phòng, email, bảo mật) |

---

## Kiểm thử & Kiểm tra mã nguồn

### Backend
```bash
cd backend
npm test          # Chạy toàn bộ unit tests (Vitest)
npm run test:e2e  # Chạy kiểm thử end-to-end
npm run build     # Biên dịch TypeScript / NestJS
npm run lint      # Kiểm tra mã nguồn bằng Oxlint
```

### Frontend
```bash
cd frontend
npm run lint      # Kiểm tra mã nguồn bằng ESLint
npm run build     # Đóng gói production bằng Vite
```

---

## Cấu trúc thư mục

```text
RoomFinder/
├── backend/
│   ├── src/
│   │   ├── auth/            # Đăng ký, đăng nhập, Captcha 60s, JWT, Google OAuth, quên mật khẩu
│   │   ├── bookings/        # Tìm phòng, gợi ý thông minh, đặt phòng, khóa No-show 1 tháng, Cron Job
│   │   ├── common/          # Decorators, enums (Role), MailService (SMTP)
│   │   ├── incidents/       # Báo cáo sự cố, upload ảnh an toàn, phản hồi Admin
│   │   ├── rooms/           # Quản lý phòng học & trạng thái khóa/bảo trì
│   │   ├── schedules/       # Quản lý thời khóa biểu & Import Excel/CSV
│   │   ├── settings/        # Cấu hình hệ thống (system_settings)
│   │   ├── statistics/      # Thống kê tổng quan & tần suất sử dụng 7h–22h
│   │   └── users/           # Quản lý hồ sơ & tài khoản người dùng
│   ├── test/                # Kiểm thử end-to-end
│   └── uploads/             # Lưu trữ ảnh minh họa báo cáo sự cố
└── frontend/
    ├── public/              # Logo, ảnh nền, mascot Chatbot QNU
    └── src/
        ├── App.jsx          # Router, ProtectedRoute, ErrorBoundary, AdminRooms/Schedules/Bookings
        ├── api.js           # Cấu hình Axios & JWT interceptor
        ├── components/      # AuthPages, StudentDashboard, RoomRecommendationPopup, ChatboxWidget,
        │                    # FilterBar, AdminStats, AdminAnalytics, AdminIncidents, AdminUsers, AdminSettings
        └── styles/          # Stylesheets riêng cho từng phân hệ & Responsive (Desktop/Tablet/Mobile)
```

---

## Lưu ý triển khai

- Backend đang bật `synchronize: true` của TypeORM để tự đồng bộ bảng/cột trong quá trình phát triển; khi triển khai production nên chuyển sang **migration** và tắt `synchronize`.
- Thay `JWT_SECRET` bằng chuỗi ngẫu nhiên đủ mạnh và giới hạn `CORS origin` theo domain thật khi đưa lên môi trường triển khai.
- Cấu hình đầy đủ SMTP (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`) để email quên mật khẩu, nhắc nhận phòng trước 15 phút và nhắc hết giờ trước 5 phút hoạt động; điền `GOOGLE_CLIENT_ID` nếu bật đăng nhập bằng Google.
