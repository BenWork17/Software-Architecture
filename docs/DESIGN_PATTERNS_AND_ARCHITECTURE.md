# Design patterns và model architecture của phân hệ bàn giao, gia hạn và nhận trả

Tài liệu này phân tích chi tiết kiến trúc phân lớp, mô hình dữ liệu và 7 nhóm design pattern được áp dụng để triển khai phân hệ của Bảo (bàn giao theo mã thiết bị vật lý, tính hạn trả đa nhóm, gia hạn, nhận trả từng chiếc, chuyển bảo trì và theo dõi hạn trả). Tài liệu tập trung vào ba câu hỏi cho từng thiết kế: giải quyết vấn đề gì, hoạt động như thế nào và nằm chính xác ở đoạn mã nào trong repository. Để xem hợp đồng HTTP API và dữ liệu mẫu, xem [BAO_BAN_GIAO_GIA_HAN_NHAN_TRA.md](BAO_BAN_GIAO_GIA_HAN_NHAN_TRA.md).

## 1. Model architecture (kiến trúc tổng thể và mô hình dữ liệu)

### 1.1. Kiến trúc phân lớp 4 tầng và Composition Root

#### Giải quyết vấn đề gì

Nếu trộn mã xử lý HTTP, câu lệnh SQL, quy tắc tính hạn trả và gửi thông báo vào cùng một tệp controller, mọi thay đổi nhỏ (chẳng hạn đổi số ngày mượn hoặc thêm quy tắc kiểm tra phụ kiện) đều kéo theo rủi ro làm hỏng truy vấn cơ sở dữ liệu và khiến việc viết unit test không thể chạy độc lập.

#### Sử dụng như thế nào

Hệ thống tổ chức theo kiến trúc phân lớp 4 tầng có chiều phụ thuộc một chiều từ ngoài vào trong, ghép nối tại một điểm duy nhất là **Composition Root** (`src/server.js`):

```mermaid
flowchart LR
    WEB["web/ (Client UI)"] --> PRES["src/presentation/http.js (HTTP Controller)"]
    PRES --> APP["src/application/loan-service.js (Use-Case Orchestrator)"]
    APP --> DOM["src/domain/* (Pure Business Rules)"]
    APP --> DATA["src/data/* (SQLite Repository & Migration)"]
    ROOT["src/server.js (Composition Root)"] -. "khởi tạo & tiêm phụ thuộc" .-> PRES
    ROOT -. "khởi tạo & tiêm phụ thuộc" .-> APP
    ROOT -. "khởi tạo & tiêm phụ thuộc" .-> DATA
```

Nguyên tắc bất biến của kiến trúc:
- Tầng `src/domain/` hoàn toàn thuần logic nghiệp vụ, không import `node:sqlite`, không import `node:http` và không đọc biến môi trường.
- Tầng `src/data/` chỉ thực thi SQL và giao dịch, không chứa quy tắc phân quyền hay ném lỗi HTTP `AppError`.
- Tầng `src/application/` điều phối vòng đời giao dịch (gọi validation ở `domain`, gọi ghi dữ liệu ở `data`, phát sự kiện tới `LoanEvents`).
- Tầng `src/presentation/` chỉ phân tích HTTP request, đọc vai trò, gọi `LoanService` và ánh xạ kết quả/lỗi sang JSON.

#### Vị trí trong mã nguồn

| Tầng | Tệp và phạm vi dòng | Vai trò cụ thể |
| --- | --- | --- |
| Composition Root | `src/server.js:15-19` | Khởi tạo `SqliteRepository`, `LoanEvents`, đăng ký `notificationObserver`, tiêm vào `LoanService` và `createHttpHandler`. |
| Presentation | `src/presentation/http.js:41-125` | Định tuyến 10 endpoint REST, đọc JSON giới hạn 32 KB và ánh xạ `AppError` tập trung. |
| Application | `src/application/loan-service.js:20-275` | Điều phối 9 use case (`dashboard`, `listMaintenance`, `requestLoan`, `changeLoan`, `handoverLoan`, `returnLoanItems`, `requestExtension`, `reviewExtension`, `checkOverdue`). |
| Domain | `src/domain/due-date-strategy.js:1-65`, `src/domain/loans.js:1-376`, `src/domain/loan-events.js:1-138`, `src/domain/errors.js:1-6` | Chứa Strategy, State/validation, Observer và `AppError`. |
| Data Access | `src/data/sqlite-repository.js:1-450`, `src/data/migrations.js:1-172`, `src/data/schema.sql:1-126` | Thực thi lược đồ `STRICT`, nâng cấp DB cũ và giao dịch `BEGIN IMMEDIATE`. |

### 1.2. Mô hình dữ liệu quan hệ và cụm Aggregate `Loan`

#### Giải quyết vấn đề gì

Bộ khung ban đầu chỉ lưu 1 cột `loans.equipment_id` và tính tồn kho bằng phép trừ `equipment.quantity - COUNT(loans)`. Mô hình này không thể trả lời ba bài toán của Bảo:
1. Phiếu mượn nhiều chiếc (ví dụ 2 máy ảnh `CAM-001` và `CAM-002`) hoặc kết hợp nhiều nhóm thiết bị (`CAM-003` và `GMB-001`).
2. Trả trước 1 chiếc tốt làm tồn khả dụng tăng 1, trong khi chiếc còn lại hỏng phải chuyển sang bảo trì mà không làm tăng tồn.
3. Gắn biên bản kiểm tra phụ kiện và tình trạng riêng cho từng chiếc ở cả hai thời điểm bàn giao và nhận trả.

#### Sử dụng như thế nào

Mô hình dữ liệu được chuẩn hóa thành hai cụm thực thể rõ ranh giới: **Kho thiết bị vật lý** (`equipment` -> `equipment_units`) và **Aggregate `Loan`** (`loans` là gốc, gồm `loan_lines`, `loan_items`, `loan_extensions`), nối sang phân hệ của Nam qua `maintenance_records`:

```mermaid
erDiagram
    users ||--o{ loans : "borrows"
    equipment ||--o{ equipment_units : "owns physical units"
    equipment ||--o{ loan_lines : "requested in"
    loans ||--o{ loan_lines : "contains requested lines"
    loans ||--o{ loan_items : "allocates physical units"
    equipment_units ||--o{ loan_items : "tracked in"
    loans ||--o{ loan_extensions : "has extensions"
    loan_items ||--o| maintenance_records : "reports defect"
    equipment_units ||--o{ maintenance_records : "enters maintenance"
    loans ||--o{ notifications : "emits"
```

Ba quyết định mô hình hóa then chốt:
1. **Single Source of Truth cho tồn khả dụng (`src/data/sqlite-repository.js:6-13`):** Cột `available` không bao giờ bị tăng/giảm thủ công mà luôn được truy vấn trực tiếp từ `equipment_units WHERE status = 'available'`. Khi một chiếc trả hỏng chuyển sang `maintenance`, tồn khả dụng tự động giữ nguyên; khi Nam đưa chiếc đó về `available`, tồn khả dụng tự động tăng 1.
2. **Tách `loan_lines` khỏi `loan_items` (`src/data/schema.sql:47-75`):** Ở trạng thái `pending`, phiếu chưa giữ chỗ nên chỉ có `loan_lines` (loại thiết bị và số lượng). Chỉ khi thủ kho `approve`, hệ thống mới gán các `unit_id` cụ thể vào `loan_items`. Cách tách này giữ nguyên quy tắc nghiệp vụ của `SPEC.md` đồng thời hỗ trợ mượn nhiều chiếc.
3. **Điểm giao tiếp bảo trì bất biến (`src/data/schema.sql:98-113`):** `maintenance_records` có ràng buộc `loan_item_id INTEGER NOT NULL UNIQUE`, bảo đảm một lượt trả thiết bị hỏng chỉ sinh tối đa một bản ghi chờ bảo trì cho Nam.

#### Vị trí trong mã nguồn

- Định nghĩa toàn bộ bảng và ràng buộc `CHECK` / `UNIQUE`: `src/data/schema.sql:16-126`.
- Truy vấn tồn khả dụng từ `equipment_units`: `src/data/sqlite-repository.js:6-13`.

### 1.3. Read-Model / Derived DTO (`summarizeLoan`)

#### Giải quyết vấn đề gì

Giao diện cần hiển thị nhiều trạng thái suy dẫn trên mỗi phiếu: số chiếc đã trả / chưa trả (`returnedUnits`, `unreturnedUnits`), hạn mượn theo chính sách (`policyDays`), cờ quá hạn chỉ tính khi còn thiết bị chưa trả (`isOverdue`), và cờ cho phép sinh viên bấm nút xin gia hạn (`canRequestExtension`). Nếu viết lại các điều kiện này trong `web/app.js`, quy tắc nghiệp vụ sẽ bị nhân bản giữa frontend và backend.

#### Sử dụng như thế nào

Mọi phương thức trả về phiếu trong `LoanService` đều đi qua `#enrichLoan(loan)` (`src/application/loan-service.js:31-36`), gọi hàm thuần `summarizeLoan(loan, now)` (`src/domain/loans.js:338-376`) để gắn đối tượng `summary` vào DTO JSON trả về client. Nhờ đó frontend chỉ đọc trực tiếp `loan.summary.canRequestExtension` hoặc `loan.summary.isOverdue` để render giao diện.

#### Vị trí trong mã nguồn

- Hàm tính Read-Model: `src/domain/loans.js:338-376`.
- Điểm gắn DTO trong Application layer: `src/application/loan-service.js:31-36` và `src/application/loan-service.js:46`.

---

## 2. Chi tiết 7 nhóm design patterns đã áp dụng

### 2.1. Strategy pattern (chính sách hạn trả và ngày gia hạn đa nhóm)

#### Giải quyết vấn đề gì

Chính sách hạn trả phụ thuộc nhóm thiết bị: nhóm ghi hình (`imaging`) và âm thanh (`audio`) có hạn 3 ngày; nhóm phụ kiện (`accessories`) và lưu trữ (`storage`) có hạn 7 ngày. Khi một phiếu mượn đồng thời nhiều nhóm (ví dụ 1 máy ảnh `imaging` và 1 gimbal `accessories`), hệ thống phải chọn hạn ngắn nhất (3 ngày), và quy tắc này phải áp dụng nhất quán ở cả ba nơi: bàn giao, tính ngày cộng thêm khi gia hạn và hiển thị xem trước chính sách trên UI. Nếu dùng `if/else` rải rác, việc thêm nhóm thiết bị mới hoặc đổi số ngày sẽ dễ gây lệch giữa bàn giao và gia hạn.

#### Sử dụng như thế nào

Mỗi chính sách thời hạn được đóng gói thành một đối tượng `FixedDaysDueDateStrategy` cài đặt hai phương thức thống nhất `getDays()` và `calculate(fromDate)`. Bảng ánh xạ `categoryDueDateStrategies` ghép từng nhóm thiết bị với chiến lược tương ứng, còn bộ chọn `resolveLoanDueDateStrategy(categories)` duyệt qua tất cả nhóm thiết bị có trên phiếu và trả về chiến lược có `getDays()` nhỏ nhất.

```mermaid
classDiagram
    class FixedDaysDueDateStrategy {
        +number days
        +string label
        +getDays() number
        +calculate(fromDate) Date
    }
    class DueDateSelector {
        <<module>>
        +categoryDueDateStrategies
        +resolveLoanDueDateStrategy(categories) FixedDaysDueDateStrategy
        +calculateLoanDurationDays(categories) number
        +calculateDueDate(categories, fromDate) string
    }
    class LoanService {
        +handoverLoan(user, id, payload)
    }
    class LoanDomain {
        +validateExtensionRequest(loan, reason, user, now)
        +summarizeLoan(loan, now)
    }
    DueDateSelector --> FixedDaysDueDateStrategy : "selects shortest"
    LoanService --> DueDateSelector : "computes dueAt at handover"
    LoanDomain --> DueDateSelector : "computes extraDays & policyDays"
```

#### Vị trí trong mã nguồn

- Định nghĩa Strategy và bộ chọn hạn ngắn nhất: `src/domain/due-date-strategy.js:5-65`.
- Gọi khi bàn giao: `src/application/loan-service.js:149`.
- Gọi khi tính số ngày gia hạn đề xuất: `src/domain/loans.js:289-291`.
- Gọi khi tính `policyDays` cho Read-Model: `src/domain/loans.js:339-340`.

```js
// src/domain/due-date-strategy.js:5-28, 40-57
export class FixedDaysDueDateStrategy {
  constructor(days, label) {
    this.days = days;
    this.label = label;
  }

  getDays() {
    return this.days;
  }

  calculate(fromDate) {
    return new Date(fromDate.getTime() + this.days * MS_PER_DAY);
  }
}

export const shortLoanStrategy = new FixedDaysDueDateStrategy(3, 'Ghi hình / Âm thanh (3 ngày)');
export const standardLoanStrategy = new FixedDaysDueDateStrategy(7, 'Phụ kiện / Lưu trữ (7 ngày)');

export function resolveLoanDueDateStrategy(categoriesOrCategory) {
  const categories = Array.isArray(categoriesOrCategory) ? categoriesOrCategory : [categoriesOrCategory];
  let shortest = null;
  for (const category of categories) {
    const strategy = categoryDueDateStrategies[category];
    if (!strategy) throw new AppError(400, `Nhóm thiết bị không hợp lệ: ${category}`);
    if (!shortest || strategy.getDays() < shortest.getDays()) shortest = strategy;
  }
  return shortest;
}
```

---

### 2.2. State pattern / Finite State Machine đa tầng

#### Giải quyết vấn đề gì

Vòng đời mượn trả có nhiều lớp trạng thái đan xen: trạng thái của cả phiếu (`loans.status`), trạng thái của từng chiếc trên phiếu (`loan_items.status`), trạng thái trong kho (`equipment_units.status`) và trạng thái yêu cầu gia hạn (`loan_extensions.status`). Nếu thiếu máy trạng thái chặt chẽ, hệ thống dễ gặp các lỗi nghiêm trọng: bàn giao phiếu chưa duyệt, trả trùng 1 chiếc 2 lần làm tồn khả dụng tăng sai, duyệt gia hạn cho phiếu đã quá hạn hoặc sinh viên tự gọi thao tác của thủ kho.

#### Sử dụng như thế nào

Hệ thống triển khai máy trạng thái ở hai lớp phòng thủ đồng bộ (Defense in Depth):

1. **Máy trạng thái cấp phiếu (`src/domain/loans.js:17-50`):** Bảng chuyển `states` định nghĩa các thao tác hợp lệ tại mỗi trạng thái, kết hợp bảng `actionRoles` kiểm tra vai trò và quyền sở hữu trước khi cho phép chuyển trạng thái.
2. **Máy trạng thái cấp từng chiếc và trả từng phần (`src/domain/loans.js:105-261` và `src/data/sqlite-repository.js:256-344`):**
   - Bàn giao chỉ chấp nhận các `loan_items` đang `reserved` và chuyển toàn bộ sang `borrowed`.
   - Nhận trả chỉ chấp nhận các `loan_items` đang `borrowed` (nếu chiếc đã trả trước đó, `validateReturnInput` chặn ngay với `409 Conflict`).
   - Dựa trên tổ hợp `(condition, accessoriesStatus)`, domain quyết định đích chuyển là `(returned_good, available)` hoặc `(returned_maintenance, maintenance)`.
   - Chỉ khi `remaining === 0` (`src/data/sqlite-repository.js:318-329`), phiếu mới tự chuyển từ `borrowed` sang `returned`, đồng thời tự đóng các yêu cầu gia hạn còn `pending` (`src/data/sqlite-repository.js:331-338`).
3. **Bảo vệ ở tầng SQL (`src/data/schema.sql:20-21, 62-63` và `src/data/sqlite-repository.js:192, 220, 265, 378`):** Mọi câu lệnh `UPDATE` đều đính kèm điều kiện trạng thái nguồn (`WHERE ... AND status = 'reserved'` hoặc `status = 'borrowed'`) và kiểm tra `changes === 1` để bảo đảm tính idempotent.

```mermaid
stateDiagram-v2
    [*] --> available : "Khởi tạo thiết bị vật lý"
    available --> reserved : "Duyệt phiếu (approve)"
    reserved --> borrowed : "Xác nhận bàn giao (handover)"
    borrowed --> available : "Nhận trả tốt + đủ phụ kiện"
    borrowed --> maintenance : "Nhận trả hỏng hoặc thiếu phụ kiện"
    maintenance --> available : "Nam hoàn tất bảo trì"
```

#### Vị trí trong mã nguồn

- Bảng chuyển trạng thái phiếu và phân quyền: `src/domain/loans.js:17-50`.
- Kiểm tra chuyển trạng thái bàn giao từng chiếc: `src/domain/loans.js:105-171`.
- Kiểm tra chuyển trạng thái nhận trả từng chiếc và phân nhánh `available` / `maintenance`: `src/domain/loans.js:173-261`.
- Máy trạng thái yêu cầu gia hạn (tối đa 1 lần `approved`, cho gửi lại sau `rejected`): `src/domain/loans.js:263-336`.
- Điều kiện chuyển trạng thái ở tầng SQL và tự động hoàn tất phiếu khi `remaining === 0`: `src/data/sqlite-repository.js:211-344`.

```js
// src/domain/loans.js:17-24, 233-257
const states = {
  pending: { approve: 'approved', reject: 'rejected', cancel: 'cancelled' },
  approved: { handover: 'borrowed' },
  borrowed: { return: 'returned' },
  returned: {},
  rejected: {},
  cancelled: {},
};

const needsMaintenance = condition === 'damaged' || accessoriesStatus === 'missing';
// ...
entries.push({
  // ...
  itemNextStatus: needsMaintenance ? 'returned_maintenance' : 'returned_good',
  unitNextStatus: needsMaintenance ? 'maintenance' : 'available',
  issueType,
});
```

---

### 2.3. Observer pattern (Transactional Domain Events)

#### Giải quyết vấn đề gì

Mỗi thao tác nghiệp vụ (duyệt, bàn giao, trả một phần, hoàn tất phiếu, gửi gia hạn, duyệt/từ chối gia hạn, quá hạn) đều cần sinh thông báo với nội dung và người nhận khác nhau (sinh viên hoặc thủ kho). Nếu viết trực tiếp lệnh `INSERT INTO notifications` rải khắp `LoanService`, lớp ứng dụng sẽ phình to và phá vỡ nguyên lý trách nhiệm đơn lẻ khi Vũ mở rộng thêm loại thông báo mới hoặc kênh nhắc hạn 24 giờ.

#### Sử dụng như thế nào

`LoanEvents` đóng vai trò **Subject** quản lý danh sách subscriber bằng `Set` (`subscribe`/`publish`). `notificationObserver(repository)` là một **Concrete Observer** được đăng ký tại Composition Root (`src/server.js:16-17`). Khi một nghiệp vụ hoàn tất cập nhật DB trong `LoanService`, dịch vụ chỉ phát sự kiện miền (`this.#events.publish({ type, loan, ... })`) **ngay bên trong cùng giao dịch SQLite**.

Hai điểm thiết kế nổi bật:
1. **Tính nguyên tử (Transactional consistency):** Vì `publish()` chạy đồng bộ bên trong `repository.transaction(...)`, nếu thao tác nghiệp vụ lỗi và rollback, thông báo cũng tự rollback theo; không bao giờ có thông báo "ma".
2. **Chống trùng thông báo bằng khóa `event_key` (`src/data/schema.sql:125`, `src/data/sqlite-repository.js:432-437`):** Thay vì ràng buộc cứng `UNIQUE(loan_id, type)` làm mất thông báo khi một phiếu có nhiều lượt trả một phần hoặc nhiều lần từ chối gia hạn, hệ thống dùng `UNIQUE(loan_id, event_key)` kèm `ON CONFLICT DO NOTHING`. Sự kiện `overdue` giữ `event_key = 'overdue'` để chạy lặp idempotent, trong khi `item_returned` dùng `item_returned:<loanItemIds>` và sự kiện gia hạn dùng `<type>:<extensionId>`.

#### Vị trí trong mã nguồn

- Subject `LoanEvents` và Observer `notificationObserver`: `src/domain/loan-events.js:18-138`.
- Đăng ký Observer tại Composition Root: `src/server.js:16-17`.
- Các điểm phát sự kiện trong `LoanService`: `src/application/loan-service.js:130` (`approved`/`rejected`), `153` (`borrowed`), `174-179` (`item_returned`/`returned`), `208-213` (`extension_requested`), `251-256` (`extension_approved`/`extension_rejected`), `267` (`overdue`).
- Lưu thông báo chống trùng `ON CONFLICT (loan_id, event_key) DO NOTHING`: `src/data/sqlite-repository.js:432-437`.

```js
// src/domain/loan-events.js:111-138
export class LoanEvents {
  #observers = new Set();

  subscribe(observer) {
    this.#observers.add(observer);
    return () => this.#observers.delete(observer);
  }

  publish(event) {
    for (const observer of this.#observers) observer(event);
  }
}

export function notificationObserver(repository) {
  return (event) => {
    const notice = buildNotification(event, repository);
    if (!notice) return false;
    return repository.addNotification({
      userId: notice.userId,
      loanId: event.loan.id,
      type: event.type,
      eventKey: notice.eventKey,
      title: notice.title,
      message: notice.message,
      createdAt: event.occurredAt,
    });
  };
}
```

---

### 2.4. Repository, Unit of Work (`BEGIN IMMEDIATE`) và Batch Hydration

#### Giải quyết vấn đề gì

Ba vấn đề thường gặp ở tầng lưu trữ dữ liệu:
1. **Race condition (tranh chấp tồn kho):** Hai thủ kho cùng duyệt hai phiếu tranh chiếc thiết bị cuối cùng (`GMB-003`) có thể cùng đọc `available = 1` rồi cùng cấp phát cùng một chiếc nếu không khóa giao dịch ghi.
2. **Lỗi N+1 query:** Khi tải danh sách `N` phiếu trên `/api/dashboard`, nếu mỗi phiếu chạy riêng 3 truy vấn lấy `loan_lines`, `loan_items` và `loan_extensions` sẽ phát sinh `3N + 1` câu SQL.
3. **Cập nhật nửa chừng (partial write):** Thao tác nhận trả một chiếc hỏng phải cập nhật đồng thời 4 bảng (`loan_items`, `equipment_units`, `maintenance_records`, `loans`/`loan_extensions`). Nếu lỗi ở giữa mà không có transaction, tồn kho sẽ lệch vĩnh viễn.

#### Sử dụng như thế nào

- **Repository (`SqliteRepository`):** Toàn bộ câu lệnh SQL được đóng gói trong `src/data/sqlite-repository.js`; `LoanService` chỉ gọi các phương thức ngữ nghĩa như `reserveLoanUnits`, `recordHandover`, `recordItemReturns`, `reviewExtension`.
- **Unit of Work (`transaction(work)`):** Dùng `BEGIN IMMEDIATE` (`src/data/sqlite-repository.js:40-50`) kết hợp `PRAGMA journal_mode = WAL` và `PRAGMA busy_timeout = 5000` (`src/data/sqlite-repository.js:30`). `BEGIN IMMEDIATE` lấy khóa ghi ngay đầu giao dịch, buộc giao dịch tranh chấp thứ hai phải chờ giao dịch thứ nhất `COMMIT` rồi mới kiểm tra lại tồn kho khả dụng.
- **Batch Hydration (`#hydrateLoans`):** Gom tất cả `loanIds` thành một danh sách và chạy đúng 3 truy vấn `WHERE loan_id IN (...)` rồi nhóm bằng `Map` trong bộ nhớ (`src/data/sqlite-repository.js:74-154`), giữ độ phức tạp truy vấn ở mức hằng số O(1) số câu lệnh SQL bất kể số lượng phiếu.

#### Vị trí trong mã nguồn

- Cấu hình PRAGMA và `transaction(work)` (`BEGIN IMMEDIATE`): `src/data/sqlite-repository.js:28-50`.
- Batch Hydration chống N+1 query: `src/data/sqlite-repository.js:74-154`.
- Ghi nguyên tử nhiều bảng cho bàn giao, nhận trả + bảo trì và duyệt gia hạn: `src/data/sqlite-repository.js:211-396`.

```js
// src/data/sqlite-repository.js:40-50
transaction(work) {
  this.#database.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    this.#database.exec('COMMIT');
    return result;
  } catch (error) {
    this.#database.exec('ROLLBACK');
    throw error;
  }
}
```

---

### 2.5. Dependency Injection và Composition Root

#### Giải quyết vấn đề gì

Các quy tắc nghiệp vụ của Bảo phụ thuộc trực tiếp vào thời gian thực: bàn giao cộng đúng 3 hoặc 7 ngày, chỉ cho gia hạn khi `now < dueAt`, và đánh dấu quá hạn khi `now > dueAt`. Nếu `LoanService` tự gọi `new Date()` cứng bên trong hoặc tự khởi tạo `new SqliteRepository(...)`, việc kiểm thử tự động các kịch bản quá hạn và gia hạn sẽ phải chờ thời gian trôi thật hoặc sửa dữ liệu DB thủ công đầy rủi ro.

#### Sử dụng như thế nào

`LoanService` nhận toàn bộ phụ thuộc qua constructor (`repository`, `events`, `clock = () => new Date()`). Ở môi trường chạy thật, `src/server.js:15-19` tiêm `SqliteRepository` thật, `LoanEvents` và mặc định dùng đồng hồ hệ thống. Trong bộ kiểm thử `test/bao-workflows.test.js:17-45`, hàm `createTempContext` tiêm đồng hồ giả (`() => new Date(now)`) kèm hàm `setNow()` để tua thời gian tức thì qua mốc hạn trả mà vẫn giữ kiểm thử chạy trong dưới 1 giây.

#### Vị trí trong mã nguồn

- Constructor DI của `LoanService`: `src/application/loan-service.js:25-29`.
- Factory tiêm `service` cho HTTP handler: `src/presentation/http.js:41`.
- Composition Root chạy thực tế: `src/server.js:15-19`.
- Tiêm đồng hồ giả lập và SQLite tạm trong test: `test/bao-workflows.test.js:17-45` và `test/bao-workflows.test.js:350-366`.

```js
// src/application/loan-service.js:20-29
export class LoanService {
  #repository;
  #events;
  #clock;

  constructor(repository, events, clock = () => new Date()) {
    this.#repository = repository;
    this.#events = events;
    this.#clock = clock;
  }
}
```

---

### 2.6. Backward-Compatible Facade / Adapter và Idempotent Migration

#### Giải quyết vấn đề gì

Do làm việc song song trên nhánh riêng trước khi ghép mã của các thành viên khác, hai rủi ro lớn khi tích hợp là:
1. Các kịch bản demo hoặc test cũ gọi `POST /api/loans` với `{ equipmentId, purpose }` hoặc `POST /api/loans/:id/actions` với `{ action: 'handover' }` bị gãy hợp đồng API.
2. Khởi động mã mới trên tệp `data/equipment.sqlite` đã tạo sẵn từ bộ khung `main` cũ bị lỗi thiếu bảng `equipment_units`, thiếu cột `loans.original_due_at` hoặc lỗi `UNIQUE(loan_id, type)`.

#### Sử dụng như thế nào

- **Facade / Adapter tương thích ngược:**
  - `LoanService.changeLoan` (`src/application/loan-service.js:90-93`) chuyển tiếp `handover` sang `handoverLoan` và `return` sang `returnLoanItems`.
  - `normalizeLoanRequestInput` (`src/domain/loans.js:52-91`) chấp nhận cả payload đơn (`equipmentId`) lẫn payload nhiều thiết bị (`items: [{ equipmentId, quantity }]`) và chuẩn hóa về cùng cấu trúc `lines`.
  - `validateHandoverInput` và `validateReturnInput` (`src/domain/loans.js:111-120, 179-192`) có nhánh fallback khi caller không gửi `payload.items`.
- **Idempotent Schema Migration (`src/data/migrations.js:164-172`):** Tự kiểm tra siêu dữ liệu cột bằng `PRAGMA table_info(...)`, bổ sung cột thiếu cho `loans`, nâng cấp `notifications` sang `event_key` bảo toàn dữ liệu cũ, tự sinh mã vật lý tương ứng `equipment.quantity` và backfill `loan_lines`/`loan_items`. Gọi lặp nhiều lần trên cùng DB vẫn an toàn tuyệt đối.

#### Vị trí trong mã nguồn

- Facade điều phối trong `LoanService`: `src/application/loan-service.js:90-93`.
- Adapter chuẩn hóa payload cũ/mới: `src/domain/loans.js:52-91, 111-120, 179-192`.
- Bộ migration tự động: `src/data/migrations.js:23-172`, gọi tại `src/data/sqlite-repository.js:32`.

---

### 2.7. Centralized Domain Error Mapping và mẫu thiết kế phía Client

#### Giải quyết vấn đề gì

- **Ở backend:** Nếu mỗi endpoint HTTP tự bắt lỗi hoặc tầng domain tự ghi `response.writeHead(409)`, mã kiểm tra lỗi sẽ bị phân mảnh và tầng domain mất tính độc lập.
- **Ở frontend:** Người dùng bấm nhanh 2 lần vào nút **Xác nhận bàn giao** hoặc **Xác nhận nhận trả** có thể gửi 2 request trùng nhau; đồng thời việc gắn từng `addEventListener` cho mỗi nút trong danh sách phiếu tạo rò rỉ hoặc phức tạp mỗi khi `renderLoans()` vẽ lại DOM.

#### Sử dụng như thế nào

- **Centralized Domain Error Mapping:** Lớp `AppError(status, message)` (`src/domain/errors.js:1-6`) mang mã trạng thái ngữ nghĩa (`400`, `403`, `404`, `409`, `413`). Toàn bộ tầng `domain` và `application` chỉ cần `throw new AppError(...)`, và một khối `catch` duy nhất ở `src/presentation/http.js:118-123` chuyển thành phản hồi JSON thống nhất `{ message }`.
- **Single-Flight Concurrency Lock (`perform` + `syncBusyButtons`):** Mọi thao tác bất đồng bộ trên UI đều đi qua hàm `perform(work, onError)` (`web/app.js:469-481`), khóa cờ `busy = true` và vô hiệu hóa đồng loạt các nút thao tác (`web/app.js:457-467`) cho tới khi request hoàn tất.
- **Event Delegation:** Thay vì gắn listener lên từng thẻ phiếu, một listener duy nhất trên `#loans-list` (`web/app.js:853-890`) dùng `event.target.closest('[data-open-handover]')`, `[data-open-return]`, `[data-open-extension]`, `[data-open-review]`, `[data-action]` để định tuyến thao tác mở modal hoặc gọi API.

#### Vị trí trong mã nguồn

- `AppError` và bộ bắt lỗi tập trung: `src/domain/errors.js:1-6`, `src/presentation/http.js:118-123`.
- Single-Flight lock trên UI: `web/app.js:457-481`.
- Event Delegation cho danh sách phiếu: `web/app.js:853-890`.

---

## 3. Truy vết luồng End-to-End qua các tầng kiến trúc

Sơ đồ dưới đây truy vết kịch bản nghiệm thu cốt lõi (**Bàn giao phiếu đa nhóm -> Gia hạn -> Nhận trả 1 chiếc tốt & 1 chiếc hỏng sang bảo trì**) qua toàn bộ 4 tầng và các design pattern đã phân tích:

```mermaid
sequenceDiagram
    actor Staff as "Thủ kho / Sinh viên (web/app.js)"
    participant HTTP as "Presentation (http.js)"
    participant SVC as "Application (LoanService)"
    participant DOM as "Domain (State & Strategy)"
    participant REPO as "Data (SqliteRepository)"
    participant OBS as "Observer (LoanEvents)"

    Note over Staff,OBS: 1. Bàn giao phiếu đa nhóm (CAM-003 imaging + GMB-001 accessories)
    Staff->>HTTP: "POST /api/loans/3/handover"
    HTTP->>SVC: "handoverLoan(staff, 3, payload)"
    SVC->>REPO: "transaction(BEGIN IMMEDIATE)"
    SVC->>DOM: "nextLoanStatus + validateHandoverInput"
    SVC->>DOM: "calculateDueDate(['imaging','accessories'], now) -> +3 ngày"
    SVC->>REPO: "recordHandover(3, inspections, dueAt)"
    SVC->>OBS: "publish({ type: 'borrowed', loan })"
    OBS->>REPO: "addNotification(eventKey='borrowed')"
    REPO-->>SVC: "COMMIT"
    SVC-->>HTTP: "#enrichLoan(loan) với summary"
    HTTP-->>Staff: "200 JSON"

    Note over Staff,OBS: 2. Nhận trả chiếc 1 tốt (CAM-001) rồi chiếc 2 hỏng (CAM-002)
    Staff->>HTTP: "POST /api/loans/1/returns (CAM-001 good)"
    HTTP->>SVC: "returnLoanItems(staff, 1, payload)"
    SVC->>DOM: "validateReturnInput -> unitNextStatus='available'"
    SVC->>REPO: "recordItemReturns -> remaining=1 (phiếu giữ borrowed, tồn +1)"
    SVC->>OBS: "publish({ type: 'item_returned' })"
    HTTP-->>Staff: "200 JSON (status='borrowed', unreturnedUnits=1)"

    Staff->>HTTP: "POST /api/loans/1/returns (CAM-002 damaged)"
    HTTP->>SVC: "returnLoanItems(staff, 1, payload)"
    SVC->>DOM: "validateReturnInput -> unitNextStatus='maintenance', issueType='damaged'"
    SVC->>REPO: "recordItemReturns -> insert maintenance_records, remaining=0 -> loan='returned'"
    SVC->>OBS: "publish({ type: 'returned' })"
    HTTP-->>Staff: "200 JSON (status='returned', maintenanceQueue +1)"
```

### Bảng tra cứu nhanh yêu cầu nghiệp vụ -> pattern -> vị trí mã nguồn

| Yêu cầu nghiệp vụ của Bảo | Pattern / kiến trúc giải quyết | Điểm tham chiếu chính |
| --- | --- | --- |
| Xác nhận bàn giao theo mã thiết bị vật lý & phụ kiện | State validation + Repository atomic update | `src/domain/loans.js:105-171`, `src/data/sqlite-repository.js:211-254` |
| Tính hạn trả 3/7 ngày, nhiều nhóm lấy hạn ngắn nhất | Strategy pattern (`FixedDaysDueDateStrategy`) | `src/domain/due-date-strategy.js:5-65`, `src/application/loan-service.js:149` |
| Gia hạn trước hạn, tối đa 1 lần duyệt, test tất định | State guard + Strategy reuse + Dependency Injection (`clock`) | `src/domain/loans.js:263-336`, `src/application/loan-service.js:184-259`, `test/bao-workflows.test.js:17-45` |
| Nhận trả từng chiếc, không cho trả trùng | Sub-entity FSM + Unit of Work (`BEGIN IMMEDIATE`) | `src/domain/loans.js:173-261`, `src/data/sqlite-repository.js:256-344` |
| Chuyển chiếc hỏng / thiếu phụ kiện sang bảo trì cho Nam | Single Source of Truth (`equipment_units`) + bảng chuyển giao `maintenance_records` | `src/data/schema.sql:16-24, 98-113`, `src/data/sqlite-repository.js:6-13, 305-315` |
| Thông báo sự kiện gia hạn, trả từng phần, quá hạn không trùng | Transactional Observer + `UNIQUE(loan_id, event_key)` | `src/domain/loan-events.js:18-138`, `src/data/sqlite-repository.js:432-437` |
| Theo dõi hạn trả, chống bấm đúp, tương thích kho cũ | Derived Read-Model (`summarizeLoan`) + Single-Flight `perform()` + Idempotent Migration | `src/domain/loans.js:338-376`, `web/app.js:457-481`, `src/data/migrations.js:164-172` |
