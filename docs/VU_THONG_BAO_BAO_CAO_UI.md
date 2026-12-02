# Tài liệu phân hệ thông báo, báo cáo và giao diện dùng chung (Vũ)

Phân hệ này mở rộng bộ khung [SPEC.md](../SPEC.md) cho phần công việc của **Vũ** trong [PHAN_CONG_CONG_VIEC.md](../PHAN_CONG_CONG_VIEC.md): mở rộng hệ thống thông báo hướng sự kiện, tự động nhắc trước hạn 24 giờ và quá hạn (chống trùng theo từng phiếu và từng hạn trả), hoàn thiện hộp thông báo, xây dựng dashboard theo vai trò, thống kê báo cáo + xuất tệp CSV đồng nhất số liệu, và chuẩn hóa bộ thành phần giao diện dùng chung theo design system hiện tại.

## 1. Kiến trúc và Design Pattern áp dụng

- **Model Architecture:** **Event-Driven Architecture (EDA)** chạy in-process trên nền kiến trúc phân lớp của nhóm (`presentation` → `application` → `domain` → `data`).
- **Design Patterns:** **Observer** và **Strategy**.

```mermaid
flowchart LR
    subgraph EDA["Event-Driven Architecture (EDA) + Observer"]
        LOAN["Thao tác phiếu mượn<br/>(duyệt, từ chối, bàn giao, gia hạn, trả)"] -->|publish| BUS["LoanEvents (Event Bus)"]
        REM["ReminderService<br/>(Tự động nhắc trước 24h & quá hạn)"] -->|publish| BUS
        BUS -->|subscribe| OBS["NotificationObserver"]
        OBS --> DB[("SQLite")]
        REM -->|lưu dấu chống trùng| DB
    end

    subgraph STRAT["Strategy Pattern"]
        REP["ReportService<br/>(Lọc & tính số liệu 1 lần)"] --> JSON["JsonReportStrategy<br/>(Màn hình web)"]
        REP --> CSV["CsvReportStrategy<br/>(Tệp CSV UTF-8 BOM)"]
        DASH["Dashboard theo vai trò"] --> S1["StudentDashboardStrategy"]
        DASH --> S2["StaffDashboardStrategy"]
        DASH --> S3["AdminDashboardStrategy"]
    end

    DB --> REP
    DB --> DASH
```

### Giải thích ngắn gọn phục vụ báo cáo & thuyết trình

1. **Event-Driven Architecture (EDA) + Observer** (`src/domain/loan-events.js`, `src/application/reminder-service.js`):
   - Mọi biến động phiếu mượn (`approved`, `rejected`, `borrowed`, `item_returned`, `returned`, `extension_requested`, `extension_approved`, `extension_rejected`) và bộ tự động nhắc hạn (`due_soon`, `overdue`) chỉ phát sự kiện (`publish`) lên Event Bus `LoanEvents`.
   - `NotificationObserver` đăng ký lắng nghe (`subscribe`) và ghi thông báo độc lập, giúp phần thông báo **tách lỏng (loose coupling)** khỏi logic mượn trả của Chương và Bảo.
   - Dấu nhắc hạn được lưu vào bảng `loan_reminders` với ràng buộc `UNIQUE (loan_id, reminder_type, due_at)` kết hợp `notifications.event_key = '<type>:<dueAt>'`: chạy kiểm tra nhiều lần cho cùng phiếu và cùng hạn trả chỉ tạo **1 thông báo**, nhưng nếu phiếu được **gia hạn sang hạn mới** thì hệ thống vẫn tự nhắc lại đúng hạn mới.
2. **Strategy cho Báo cáo & Xuất CSV** (`src/domain/report-strategies.js`, `src/application/report-service.js`):
   - `ReportService.buildReportData(filter)` chuẩn hóa bộ lọc (khoảng thời gian `from/to`, nhóm thiết bị `category`) và tính toàn bộ số liệu **một lần duy nhất**.
   - Hai chiến lược `JsonReportStrategy` (hiển thị web) và `CsvReportStrategy` (tải tệp CSV có UTF-8 BOM mở đúng tiếng Việt trên Excel) nhận **cùng một đối tượng dữ liệu**, đảm bảo tuyệt đối tiêu chí nghiệm thu: *màn hình và tệp CSV áp dụng cùng bộ lọc và cho cùng số liệu*.
3. **Strategy cho Dashboard theo vai trò** (`src/domain/dashboard-strategies.js`):
   - Tách rõ dữ liệu tóm tắt cho từng vai trò (`StudentDashboardStrategy`, `StaffDashboardStrategy`, `AdminDashboardStrategy`), tránh dồn logic `if/else` vào controller/UI và sẵn sàng khi Minh bổ sung vai trò `admin`.

---

## 2. Phạm vi và ánh xạ tệp nguồn

| Tầng | Tệp | Trách nhiệm chính |
| --- | --- | --- |
| Dữ liệu | `src/data/schema.sql`, `src/data/migrations.js` | Thêm bảng `loan_reminders(loan_id, reminder_type, due_at, sent_at)` có khóa chống trùng `UNIQUE (loan_id, reminder_type, due_at)` và tự động backfill từ dữ liệu thông báo cũ khi nâng cấp DB. |
| Dữ liệu | `src/data/sqlite-repository.js` | Truy vấn phiếu sắp đến hạn 24h / quá hạn chưa gửi nhắc, ghi nhận `loan_reminders`, đếm/lọc/đọc từng thông báo, lấy toàn bộ phiếu cho báo cáo. |
| Nghiệp vụ miền | `src/domain/loan-events.js` | Event Bus `LoanEvents` (`subscribe`, `on`, `publish`), mở rộng sự kiện `due_soon`, khóa `reminderEventKey(type, dueAt)` gắn hạn trả và hỗ trợ lý do từ chối. |
| Nghiệp vụ miền | `src/domain/dashboard-strategies.js` | Pattern Strategy dựng dashboard riêng cho `student`, `staff`, `admin`. |
| Nghiệp vụ miền | `src/domain/report-strategies.js` | Pattern Strategy xuất báo cáo `JsonReportStrategy` và `CsvReportStrategy` (UTF-8 BOM + chống CSV formula injection). |
| Ứng dụng | `src/application/reminder-service.js` | Tự động kiểm tra nhắc trước hạn 24h & quá hạn (chạy nền định kỳ ở `src/server.js` và chạy chủ động qua API). |
| Ứng dụng | `src/application/report-service.js` | Chuẩn hóa bộ lọc ngày/nhóm, tổng hợp lượt mượn, top thiết bị, số phiếu quá hạn và gọi Strategy xuất JSON/CSV. |
| Ứng dụng & HTTP | `src/application/loan-service.js`, `src/presentation/http.js`, `src/server.js` | Tích hợp `roleDashboard`, API hộp thông báo, API kiểm tra nhắc hạn, API báo cáo + CSV và bộ lập lịch nhắc hạn tự động. |
| Giao diện | `web/ui-kit.js`, `web/styles.css`, `web/index.html`, `web/app.js` | Bộ UI dùng chung, dashboard theo vai trò, hộp thông báo hoàn chỉnh (số chưa đọc, lọc chưa đọc, đọc từng mục, bấm mở phiếu), màn hình Báo cáo + nút Xuất CSV và tối ưu bố cục mobile. |
| Kiểm thử | `test/vu-workflows.test.js` | Kiểm thử đơn vị và tích hợp HTTP bằng `node:test` cho toàn bộ phân hệ của Vũ. |

---

## 3. Hợp đồng HTTP API mới & mở rộng

| Phương thức và đường dẫn | Quyền | Tham số | Kết quả |
| --- | --- | --- | --- |
| `GET /api/dashboard` | `student`, `staff`, `admin` | Không có | Bổ sung `unreadNotifications` và `roleDashboard` (theo Strategy vai trò). |
| `GET /api/notifications` | Tài khoản hiện tại | `?unreadOnly=true\|false` | `{ items, unreadCount }` danh sách thông báo và số chưa đọc. |
| `POST /api/notifications/:id/read` | Chủ sở hữu thông báo | Không có | Đánh dấu 1 thông báo là đã đọc, trả `{ notification, unreadCount }` (`404` nếu không thuộc người dùng). |
| `POST /api/notifications/read` | Tài khoản hiện tại | Không có | Đánh dấu tất cả thông báo là đã đọc (giữ nguyên tương thích). |
| `POST /api/loans/reminders/check` | `staff`, `admin` | Không có | Quét đồng thời nhắc trước hạn 24h (`due_soon`) và quá hạn (`overdue`), trả `{ dueSoonCount, overdueCount, totalCount }`. |
| `POST /api/loans/overdue-check` | `staff`, `admin` | Không có | Kiểm tra quá hạn idempotent (giữ tương thích ngược `{ count }`). |
| `GET /api/reports` | `staff`, `admin` | `?from=YYYY-MM-DD&to=YYYY-MM-DD&category=...` | JSON số liệu tổng hợp (`summary`, `topEquipment`, `loans`). Trả `403` với `student`, `400` nếu ngày/nhóm không hợp lệ. |
| `GET /api/reports/export.csv` | `staff`, `admin` | Cùng bộ lọc với `GET /api/reports` | Tệp `text/csv; charset=utf-8` (UTF-8 BOM) có cùng bộ lọc và cùng số liệu với màn hình. |

---

## 4. Hướng dẫn dùng chung UI Kit (`web/ui-kit.js`) cho các thành viên

Các thành viên (**Minh**, **Nam**, **Chương**) có thể import trực tiếp từ `/ui-kit.js` để giữ đồng nhất màu sắc, khoảng cách và bố cục mobile:

```js
import {
  uiButton,
  uiBadge,
  uiStatusBadge,
  uiFilterBar,
  uiTable,
  uiAlert,
  uiEmptyState,
  uiStatCard,
} from '/ui-kit.js';
```

- **Nút (`uiButton`):** hỗ trợ biến thể `primary`, `secondary`, `danger`, kích thước `small`, biểu tượng và `disabled`.
- **Badge trạng thái (`uiStatusBadge`, `uiBadge`):** ánh xạ sẵn nhãn tiếng Việt và màu (`good`, `attention`, `soft`, `neutral`) cho trạng thái phiếu (`loan`), mức độ hạn trả (`urgency`), từng chiếc thiết bị (`unit`) và bảo trì (`maintenance`).
- **Bộ lọc (`uiFilterBar`):** tạo hàng nút pill có trạng thái `aria-pressed` và số đếm.
- **Bảng responsive (`uiTable`):** hiển thị bảng đầy đủ trên desktop và tự chuyển thành thẻ gọn có nhãn `data-label` dưới `640px` không tràn ngang.
- **Thông báo lỗi (`uiAlert`):** hộp báo lỗi/cảnh báo/thông tin inline theo chuẩn `role="alert"`.

---

## 5. Kiểm thử và kịch bản demo nghiệm thu

Chạy toàn bộ kiểm thử tự động (gồm cả 11 test của Bảo và bộ test mới của Vũ):

```powershell
npm.cmd test
```

### Kịch bản trình diễn nhanh (2 phút)
1. **Ở vai trò Sinh viên:** Xem Dashboard hiển thị danh sách **Thiết bị bạn đang mượn** (`CAM-001`, `CAM-002`, `AUD-001`) và **Hạn trả sắp tới**.
2. **Chuyển sang Thủ kho:** Xem Dashboard có rõ **Phiếu cần duyệt**, **Phiếu quá hạn**, **Thiết bị đang bảo trì**. Vào **Phiếu mượn**, bấm **Kiểm tra nhắc hạn** **2 lần liên tiếp** → lần 2 báo `0` thông báo mới (đạt tiêu chí nghiệm thu chống trùng).
3. **Chuyển về Sinh viên:** Nhìn badge số chưa đọc trên chuông, mở **Thông báo**, lọc **Chưa đọc**, bấm **Đánh dấu đã đọc** 1 mục và bấm **Mở phiếu `#...`** để nhảy thẳng tới phiếu tương ứng được làm nổi bật.
4. **Chuyển sang Thủ kho → Báo cáo:** Chọn khoảng thời gian và nhóm thiết bị → bấm **Áp dụng** rồi bấm **Xuất CSV** → mở tệp CSV đối chiếu số liệu trùng khớp 100% với màn hình.
