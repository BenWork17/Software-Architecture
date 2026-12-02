# Kho Thiết Bị

Đồ án quản lý mượn và trả thiết bị của khoa. Xem [đặc tả bộ khung](SPEC.md), [phân công công việc](PHAN_CONG_CONG_VIEC.md), [tài liệu bàn giao, gia hạn và nhận trả](docs/BAO_BAN_GIAO_GIA_HAN_NHAN_TRA.md), [tài liệu design patterns và model architecture](docs/DESIGN_PATTERNS_AND_ARCHITECTURE.md), [tài liệu danh mục, tồn kho và bảo trì (CQRS)](docs/NAM_DANH_MUC_TON_KHO_BAO_TRI.md), [tài liệu tài khoản và phân quyền](docs/MINH_TAI_KHOAN_PHAN_QUYEN.md) và [tài liệu thông báo, báo cáo và UI dùng chung](docs/VU_THONG_BAO_BAO_CAO_UI.md).

## Chạy trên máy

Yêu cầu Node.js từ 22.13 trở lên và một kết nối MongoDB. Cài gói npm và tạo tệp cấu hình.

```powershell
npm.cmd ci
Copy-Item .env.example .env
```

Điền `MONGODB_URI` (và tùy chọn `MONGODB_DB`, mặc định `kho_thiet_bi`) trong `.env`, rồi khởi động máy chủ. Tệp `.env` được giữ cục bộ và đã nằm trong `.gitignore` để không lộ thông tin kết nối lên Git.

```powershell
npm.cmd start
```

Mở [Kho Thiết Bị](http://127.0.0.1:4173). Khi khởi động lần đầu trên cơ sở dữ liệu MongoDB trống, máy chủ tự tạo cả dữ liệu tài khoản mẫu lẫn danh mục thiết bị vật lý và phiếu mẫu (không ghi đè nếu dữ liệu đã có). Dùng `npm.cmd run dev` nếu muốn tự khởi động lại máy chủ khi sửa mã nguồn.

Có thể đặt biến môi trường `PORT`, `MONGODB_DB` và `SESSION_TTL_MINUTES` trong `.env` trước khi chạy.

## Demo trên giao diện

1. Đăng nhập `sv01` với mật khẩu `student123`. Mở **Phiếu mượn → Tạo phiếu mượn** hoặc bấm **Yêu cầu mượn** trên một thẻ thiết bị. Thêm các dòng cần mượn, chọn số lượng và gửi phiếu.
2. Đăng xuất từ mục tài khoản ở góc phải, rồi đăng nhập `thukho` với mật khẩu `staff123`.
3. Mở **Phiếu mượn** và tìm theo người mượn hoặc mã thiết bị. Duyệt phiếu, mở **Chi tiết** để xem các mã đã giữ, sau đó bàn giao và xác nhận nhận trả.
4. Bấm **Kiểm tra quá hạn** để xử lý phiếu quá hạn đã có trong dữ liệu mẫu.
5. Đăng xuất và đăng nhập lại bằng `sv01`. Mở **Thông báo** và đánh dấu đã đọc.

Tài khoản mẫu `admin` với mật khẩu `admin123` có thể mở mục **Tài khoản** để tạo, tìm, khóa, mở khóa và đổi vai trò tài khoản.

Chạy `npm.cmd test` để kiểm tra phân quyền, duyệt đồng thời, hoàn tác phiếu khi thiếu tồn, luồng State, Strategy, Observer, nâng cấp dữ liệu SQLite và toàn bộ luồng MongoDB (`MongoLoanRepository`). Các bài kiểm thử ngoại tuyến chạy không cần mạng; bài kiểm thử kết nối trực tiếp MongoDB Atlas trong `test/mongo-loan-repository.test.js` tự bỏ qua nếu IP máy chưa được thêm vào Network Access trên Atlas.

## Cấu trúc

| Vị trí | Trách nhiệm |
| --- | --- |
| `web/` | Giao diện HTML, CSS, JavaScript và tài nguyên |
| `src/presentation/` | Định tuyến HTTP, chuỗi xác thực, kiểm tra dữ liệu đầu vào, ánh xạ lỗi |
| `src/application/` | Điều phối nghiệp vụ mượn trả và tài khoản |
| `src/domain/` | State, Strategy, Factory Method, Adapter và Observer |
| `src/inventory/` | Phân hệ Danh mục, tồn kho và bảo trì theo kiến trúc CQRS (Nam) |
| `src/data/` | Kho dữ liệu MongoDB (`mongo-loan-repository.js`, `mongo-account-repository.js`) và kho SQLite tương thích cho kiểm thử |
| `docs/` | Tài liệu kỹ thuật từng phân hệ |
| `test/` | Kiểm thử đơn vị và tích hợp HTTP bằng `node:test` |

## Ảnh minh họa

Tạo bằng công cụ ImageGen tích hợp.

- [Ảnh mở đầu](web/assets/equipment-hero.png) — Photorealistic editorial banner for a university equipment lending web app, landscape 3:2. A professional charcoal mirrorless camera with its lens and olive strap, a tiny field recorder and a closed dark moss notebook on warm natural kraft paper. Overhead flat lay, objects grouped diagonally through center-right, full-bleed photo, angled soft afternoon window shadows. Palette muted ochre sage and espresso, sophisticated vintage film grain, strong composition. No people, text, logos, letters or borders.
- [Ảnh danh mục](web/assets/equipment-catalog.png) — Photorealistic ecommerce equipment contact sheet, wide landscape 3:2 with four exactly equal image cells in 2x2 grid, seamless tight division at exact middle horizontal and vertical, no border and no gutters. Upper left ONE black compact Sony-type mirrorless camera with 16–50 zoom on muted warm ochre paper. Upper right ONE DJI-type black camera stabilizer gimbal standing diagonally on muted olive-gray paper. Lower left ONE portable two-channel black Zoom-type audio recorder on caramel beige paper. Lower right ONE rugged compact portable SSD with a short cable on softly muted gray-olive paper. Each cell independently composed, centered with ample space around the equipment and each item fully inside its own cell. Analog studio catalogue photography, warm natural side light, earthy shades. No typography, markings, watermarks or collage overlap.
