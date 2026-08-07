BOOKING ERP - HỆ THỐNG ĐẶT CHỖ ĐA LĨNH VỰC
Hệ thống quản lý đặt chỗ linh hoạt (Booking ERP) được thiết kế để mở rộng theo từng
module (Khách sạn, Rạp chiếu phim, Phòng khám, Sân bóng) dựa trên kiến trúc JSONB
linh hoạt, áp dụng mạnh mẽ 11 Design Patterns để tăng tính bảo trì và khả năng
mở rộng của dự án.

HƯỚNG DẪN CHẠY DỰ ÁN NHANH (WINDOWS)

Để tiết kiệm thời gian, dự án đã được tích hợp bộ mã tự động khởi chạy và thiết
lập môi trường. Lưu ý cần cài đặt đủ các công cụ sau trên máy:

Docker / Docker Desktop (Dùng để chạy Database PostgreSQL)

Java 21 & Maven (Backend)

Node.js LTS & npm (Frontend React)

[ Tài Khoản Mặc Định (Seed Data) ]

Admin: Username: admin | Password: 123456

Staff: Username: staff | Password: 123456

--- CÁCH 1: CHẠY TỰ ĐỘNG BẰNG FILE BAT (KHUYÊN DÙNG) ---

Mở Terminal hoặc Command Prompt với quyền Admin.

Di chuyển vào thư mục source:
cd ./source

Khởi chạy script:
start.bat

Chú thích: Script tự động tạo file .env, khởi chạy Container PostgreSQL
(docker-compose), tải package frontend npm, build Maven backend và mở cổng
cho cả Front/Back.

--- CÁCH 2: KHỞI CHẠY THỦ CÔNG (MANUAL) ---

Nếu file bat xảy ra lỗi do môi trường, có thể chạy tay tuần tự 3 bước sau tại
thư mục "source":

Bước 1: Chạy Database (PostgreSQL)
docker-compose up -d

Bước 2: Chạy Backend (Spring Boot)
mvn clean compile spring-boot:run
(Backend sẽ lắng nghe tại cổng http://localhost:8081)

Bước 3: Chạy Frontend (React)
Mở Terminal mới, trỏ vào source/frontend:
cd frontend
npm install
npm start
(Frontend sẽ chạy tại cổng http://localhost:3000)

TỔ CHỨC MÃ NGUỒN (/source)

source/
├── frontend/               # React 18 / Ant Design
├── src/main/java/          # Spring Boot Backend Code
│   ├── controller/         # API Endpoints
│   ├── entity/             # Đối tượng Database (Booking, Resource...)
│   ├── service/            # Core logic tích hợp Design Patterns
│   ├── event/              # Event system (Sự kiện bất đồng bộ)
│   └── security/           # Hệ thống JWT Token
├── src/main/resources/     # Cấu hình & Migrate DB (Flyway)
├── docker-compose.yml      # Scripts cấu hình PostgreSQL
└── start.bat               # File khởi chạy tự động
