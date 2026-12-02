# Design patterns và model architecture của phân hệ bàn giao, gia hạn và nhận trả

Tài liệu này giải thích ngắn gọn, dễ hiểu các **Model Architecture** và **Design Patterns** được dùng để triển khai phân hệ của Bảo (bàn giao theo mã thiết bị vật lý, tính hạn trả đa nhóm, gia hạn, nhận trả từng chiếc và chuyển bảo trì). Toàn bộ kiến trúc và mẫu thiết kế dưới đây bám sát danh mục ra thi của môn học: **3 Model Architecture** và **7 Design Patterns**, mỗi mục đều chỉ rõ giải quyết vấn đề gì, cách hoạt động và nằm chính xác ở đoạn nào trong mã nguồn.

Để xem chi tiết hợp đồng HTTP API và dữ liệu mẫu, xem [BAO_BAN_GIAO_GIA_HAN_NHAN_TRA.md](BAO_BAN_GIAO_GIA_HAN_NHAN_TRA.md).

## Tổng quan nhanh

| Nhóm | Danh sách đã áp dụng trong mã nguồn |
| --- | --- |
| **3 Model Architecture** | 1. Monolithic Architecture<br/>2. Layered Architecture (N-Tier)<br/>3. MVC (Model - View - Controller) |
| **7 Design Patterns** | **Khởi tạo:** Factory Method<br/>**Cấu trúc:** Adapter, Facade<br/>**Hành vi:** Strategy, State, Observer<br/>**Mẫu mở rộng:** Dependency Injection (DI) |

---

## Phần 1: 3 Model Architecture

### 1.1. Monolithic Architecture (kiến trúc nguyên khối)

- **Ý tưởng ngắn gọn:** Toàn bộ ứng dụng (giao diện web, HTTP API, xác thực tài khoản và nghiệp vụ mượn trả thiết bị) được đóng gói và chạy trong một tiến trình Node.js duy nhất, kết nối về một cơ sở dữ liệu MongoDB chung (`kho_thiet_bi`).
- **Giải quyết vấn đề gì:** Với quy mô kho thiết bị của một khoa, việc tách nhỏ thành nhiều microservice sẽ làm tăng độ phức tạp triển khai, tốn chi phí gọi mạng và khó giữ tính toàn vẹn giao dịch khi vừa cập nhật phiếu mượn vừa cập nhật tồn kho vật lý và ghi nhận bảo trì. Chạy nguyên khối trên 1 server Node.js kết nối 1 cơ sở dữ liệu MongoDB cho phép gói toàn bộ thao tác mượn/trả/bảo trì/thông báo trong một giao dịch duy nhất (`session.withTransaction` trên MongoDB hoặc `BEGIN IMMEDIATE` trên SQLite khi chạy kiểm thử).
- **Sử dụng như thế nào:** Khi chạy `npm.cmd start`, tệp `src/server.js` kết nối MongoDB từ `.env` và khởi động một HTTP server duy nhất ở cổng `4173` phục vụ cả tệp tĩnh (`web/`) lẫn các tuyến `/api/*`.
- **Nằm ở đâu trong code:**
  - Điểm khởi động tiến trình duy nhất và kết nối MongoDB: `src/server.js:18-52`.
  - Phục vụ cả API và tệp giao diện trong cùng handler: `src/presentation/http.js:113-270`.
  - Khởi tạo giao dịch dữ liệu: `src/data/mongo-loan-repository.js:130-140` (MongoDB) và `src/data/sqlite-repository.js:62-87` (SQLite cho kiểm thử).

### 1.2. Layered Architecture (N-Tier) (kiến trúc phân lớp 4 tầng)

- **Ý tưởng ngắn gọn:** Chia mã nguồn thành 4 tầng tách biệt theo trách nhiệm; tầng trên chỉ gọi tầng dưới liền kề, tầng lõi nghiệp vụ không phụ thuộc vào giao diện, HTTP hay loại cơ sở dữ liệu (MongoDB hay SQLite).
- **Giải quyết vấn đề gì:** Nếu trộn code nhận HTTP request, logic tính hạn 3/7 ngày, kiểm tra quyền và truy vấn cơ sở dữ liệu vào chung một tệp, khi chuyển tầng dữ liệu từ SQLite sang MongoDB hoặc thay đổi quy tắc gia hạn sẽ phải sửa lan khắp nơi và không thể viết unit test độc lập. Nhờ tách 4 tầng rõ ràng, khi thay `SqliteRepository` bằng `MongoLoanRepository`, toàn bộ tầng Domain không phải sửa quy tắc nghiệp vụ.
- **Sử dụng như thế nào:**

```mermaid
flowchart TB
    P["Tầng 1: Presentation (web/ và src/presentation/http.js)"] --> A["Tầng 2: Application (src/application/loan-service.js)"]
    A --> D["Tầng 3: Domain (src/domain/*.js)"]
    A --> DB["Tầng 4: Data Access (src/data/mongo-loan-repository.js, mongo-mappers.js, mongo-seed.js)"]
```

- **Trách nhiệm và vị trí của từng tầng trong code:**

| Tầng | Đường dẫn trong mã nguồn | Trách nhiệm cụ thể |
| --- | --- | --- |
| Presentation | `web/index.html`, `web/styles.css`, `web/app.js`, `web/bao-workflows.js:10-368`, `src/presentation/http.js:113-270` | Hiển thị giao diện, tách riêng 4 hộp thoại của Bảo sang `web/bao-workflows.js`, đọc HTTP request, chuyển JSON và trả mã lỗi HTTP (`400`, `401`, `403`, `404`, `409`). |
| Application | `src/application/loan-service.js:42-433` | Điều phối từng chức năng (bàn giao, nhận trả, gia hạn, kiểm tra quá hạn), mở giao dịch và gọi tầng Domain + Data Access. |
| Domain | `src/domain/loan-state.js:1-193`, `src/domain/due-date-strategy.js:1-114`, `src/domain/loan-request-adapter.js:1-84`, `src/domain/loan-events.js:1-222`, `src/domain/loans.js:1-329` | Chứa toàn bộ luật nghiệp vụ thuần (State, Strategy, Factory Method, Adapter, Observer), không import MongoDB, SQLite hay HTTP. |
| Data Access | `src/data/mongo-loan-repository.js:49-755`, `src/data/mongo-mappers.js:7-184`, `src/data/mongo-seed.js:4-257`, `src/data/mongo-account-repository.js:109-120`, `src/data/sqlite-repository.js:25-530` | Quản lý các collection MongoDB (`kho_thiet_bi`), tách riêng ánh xạ DTO (`mongo-mappers.js`) và dữ liệu mẫu (`mongo-seed.js`), giao dịch ACID và giữ tương thích SQLite cho các bộ test cũ. |

### 1.3. MVC (Model - View - Controller)

- **Ý tưởng ngắn gọn:** Tách phần tương tác với người dùng thành 3 thành phần: **Model** (dữ liệu và quy tắc nghiệp vụ), **View** (giao diện hiển thị), **Controller** (nhận thao tác/request, gọi Model xử lý và cập nhật lại View).
- **Giải quyết vấn đề gì:** Giúp tách rạch ròi mã dựng HTML/CSS hiển thị thẻ phiếu và modal khỏi mã định tuyến HTTP và xử lý dữ liệu; khi chỉnh bố cục modal hay bảng chờ bảo trì không cần đụng vào nghiệp vụ phía server.
- **Sử dụng như thế nào:**

```mermaid
flowchart LR
    U["Người dùng (Sinh viên / Thủ kho)"] -->|"bấm nút / gửi form"| C["Controller (web/app.js, web/bao-workflows.js & src/presentation/http.js)"]
    C -->|"gọi xử lý & lưu dữ liệu"| M["Model (LoanService, src/domain/*, src/data/*)"]
    M -->|"trả JSON dữ liệu mới"| C
    C -->|"yêu cầu vẽ lại"| V["View (web/index.html, web/styles.css, render*)"]
    V -->|"hiển thị trên trình duyệt"| U
```

- **Nằm ở đâu trong code:**
  - **Model:** Lớp nghiệp vụ và dữ liệu tại `src/domain/*.js`, `src/application/loan-service.js:42-433`, `src/data/mongo-loan-repository.js:49-755` và biến trạng thái `dashboard` phía client (`web/app.js:147`).
  - **View:** Cấu trúc giao diện và các hộp thoại `<dialog>` tại `web/index.html`, định dạng tại `web/styles.css`, và các hàm chuyên vẽ DOM gồm `renderEquipment`, `renderMetrics`, `renderLoans`, `renderMaintenance`, `renderNotifications` (`web/app.js:262-750`).
  - **Controller:** Phía server là `createHttpHandler` (`src/presentation/http.js:113-270`) nhận request và gọi `LoanService`; phía client là các bộ lắng nghe sự kiện trong `web/app.js:1066-1471` và mô-đun hộp thoại `web/bao-workflows.js:10-368` bắt thao tác submit modal, gọi API rồi gọi `refresh()` để cập nhật View.

---

## Phần 2: 7 Design Patterns

### 2.1. Strategy (nhóm Hành vi)

- **Ý tưởng ngắn gọn:** Đóng gói từng công thức tính hạn trả (3 ngày hoặc 7 ngày) thành các lớp riêng cùng một giao diện chung để có thể thay thế hoặc chọn linh hoạt lúc chạy.
- **Giải quyết vấn đề gì:** Quy tắc mượn quy định nhóm `imaging` và `audio` có hạn 3 ngày, còn `accessories` và `storage` có hạn 7 ngày; đặc biệt phiếu mượn **nhiều nhóm cùng lúc** phải lấy **hạn ngắn nhất** (ví dụ mượn máy ảnh 3 ngày + gimbal 7 ngày thì hạn cả phiếu là 3 ngày). Quy tắc này dùng ở 3 nơi: lúc bàn giao, lúc tính ngày gia hạn và lúc hiển thị xem trước trên giao diện. Nếu viết `if/else` rải rác ở nhiều tệp, khi đổi số ngày hoặc thêm nhóm thiết bị mới rất dễ sửa sót.
- **Sử dụng như thế nào:**

```mermaid
classDiagram
    class DueDateStrategy {
        +number days
        +string label
        +getDays() number
        +getLabel() string
        +calculate(fromDate) Date
    }
    class ShortLoanStrategy {
        +constructor() "3 ngày (imaging, audio)"
    }
    class StandardLoanStrategy {
        +constructor() "7 ngày (accessories, storage)"
    }
    class DueDateCalculator {
        +resolveStrategy(categories) DueDateStrategy
        +getDurationDays(categories) number
        +calculateDueDate(categories, fromDate) string
    }
    DueDateStrategy <|-- ShortLoanStrategy
    DueDateStrategy <|-- StandardLoanStrategy
    DueDateCalculator --> DueDateStrategy : "chọn chiến lược ngắn nhất"
```

- **Nằm ở đâu trong code:**
  - Lớp cơ sở `DueDateStrategy`, 2 Concrete Strategy `ShortLoanStrategy` (3 ngày) và `StandardLoanStrategy` (7 ngày): `src/domain/due-date-strategy.js:8-43`.
  - Context `DueDateCalculator` chọn chiến lược ngắn nhất cho phiếu đa nhóm: `src/domain/due-date-strategy.js:70-94`.
  - Nơi sử dụng khi bàn giao: `src/application/loan-service.js:254`.
  - Nơi sử dụng khi tính ngày cộng thêm cho gia hạn: `src/domain/loans.js:251-253`.

```js
// src/domain/due-date-strategy.js:30-43, 70-85
export class ShortLoanStrategy extends DueDateStrategy {
  constructor() { super(3, 'Ghi hình / Âm thanh (3 ngày)'); }
}

export class StandardLoanStrategy extends DueDateStrategy {
  constructor() { super(7, 'Phụ kiện / Lưu trữ (7 ngày)'); }
}

export class DueDateCalculator {
  resolveStrategy(categoriesOrCategory) {
    const categories = Array.isArray(categoriesOrCategory) ? categoriesOrCategory : [categoriesOrCategory];
    let shortest = null;
    for (const category of categories) {
      const strategy = DueDateStrategyFactory.create(category);
      if (!shortest || strategy.getDays() < shortest.getDays()) shortest = strategy;
    }
    return shortest;
  }
}
```

---

### 2.2. State (nhóm Hành vi)

- **Ý tưởng ngắn gọn:** Mỗi trạng thái của phiếu mượn (`pending`, `approved`, `borrowed`, `returned`, `rejected`, `cancelled`) là một lớp riêng tự quyết định hành động nào được phép thực hiện và hành động nào bị từ chối.
- **Giải quyết vấn đề gì:** Một phiếu mượn chỉ được bàn giao khi đang `approved`, chỉ được nhận trả hoặc gia hạn khi đang `borrowed`, và khi đã `returned`/`rejected`/`cancelled` thì không được thao tác nữa. Nếu kiểm tra bằng chuỗi `if (loan.status === 'pending' && action === ...)` dài dòng trong `LoanService`, mã rất rối và dễ bỏ sót trường hợp chuyển trạng thái trái phép (gây bàn giao nhầm hoặc trả lặp làm sai tồn kho).
- **Sử dụng như thế nào:** Lớp cơ sở `LoanState` mặc định từ chối mọi hành động bằng lỗi `409 Conflict` (sau khi kiểm tra đúng vai trò `403`). Mỗi lớp con chỉ ghi đè đúng các hành động hợp lệ ở trạng thái đó:

```mermaid
stateDiagram-v2
    [*] --> PendingState : "Tạo phiếu"
    PendingState --> ApprovedState : "approve()"
    PendingState --> RejectedState : "reject()"
    PendingState --> CancelledState : "cancel()"
    ApprovedState --> BorrowedState : "handover()"
    BorrowedState --> BorrowedState : "requestExtension() / reviewExtension() / trả một phần"
    BorrowedState --> ReturnedState : "returnItems() khi hết chiếc chưa trả"
```

- **Nằm ở đâu trong code:**
  - Lớp cơ sở `LoanState`: `src/domain/loan-state.js:12-54`.
  - 6 lớp Concrete State (`PendingState`, `ApprovedState`, `BorrowedState`, `ReturnedState`, `RejectedState`, `CancelledState`): `src/domain/loan-state.js:56-144`.
  - Gọi đối tượng State khi bàn giao và nhận trả: `src/application/loan-service.js:249` và `src/application/loan-service.js:276`.
  - Gọi đối tượng State khi xin và duyệt gia hạn: `src/domain/loans.js:229` và `src/domain/loans.js:268`.

```js
// src/domain/loan-state.js:83-126
export class ApprovedState extends LoanState {
  constructor() { super('approved'); }

  availableActions(_loan, user) {
    return user.role === 'staff' ? ['handover', 'cancel'] : [];
  }

  handover(loan, user) {
    assertRole('staff', loan, user);
    return 'borrowed';
  }

  cancel(loan, user) {
    assertRole('staff', loan, user);
    return 'cancelled';
  }
}

export class BorrowedState extends LoanState {
  constructor() { super('borrowed'); }

  returnItems(loan, user) {
    assertRole('staff', loan, user);
    return 'returned';
  }

  requestExtension(loan, user) {
    assertRole('student', loan, user, 'Chỉ sinh viên mượn phiếu này mới có thể gửi yêu cầu gia hạn.');
    return 'borrowed';
  }

  reviewExtension(loan, user) {
    assertRole('staff', loan, user, 'Chỉ thủ kho có quyền duyệt hoặc từ chối yêu cầu gia hạn.');
    return 'borrowed';
  }
}
```

---

### 2.3. Observer (nhóm Hành vi)

- **Ý tưởng ngắn gọn:** Khi phiếu mượn xảy ra một sự kiện (bàn giao, trả một phần, hoàn tất, xin gia hạn, duyệt/từ chối gia hạn, quá hạn), đối tượng phát sự kiện (**Subject**) tự động báo cho các đối tượng lắng nghe (**Observer**) xử lý mà không cần viết cứng logic thông báo vào luồng chính.
- **Giải quyết vấn đề gì:** Trong hệ thống có tới 11 loại sự kiện cần tạo thông báo cho sinh viên hoặc thủ kho (duyệt, từ chối, hủy, bàn giao, trả một phần, hoàn tất, nhắc trước hạn 24 giờ, quá hạn, xin/duyệt/từ chối gia hạn). Nếu viết trực tiếp câu lệnh tạo và lưu thông báo vào từng hàm trong `LoanService`, lớp nghiệp vụ sẽ phình to và khó mở rộng khi bổ sung kênh thông báo mới.
- **Sử dụng như thế nào:** `LoanEvents` là Subject lưu danh sách Observer qua `subscribe()`/`unsubscribe()`/`on()` và phát sự kiện bất đồng bộ bằng `await publish(event)`. `NotificationObserver` là Concrete Observer cài đặt phương thức `update(event)` để lưu thông báo vào MongoDB (hoặc SQLite khi chạy kiểm thử) trong cùng giao dịch. Nhờ ràng buộc duy nhất `(loanId, eventKey)` trên collection `notifications` (`src/data/mongo-loan-repository.js:126`), sự kiện `due_soon` và `overdue` chạy kiểm tra nhiều lần chỉ tạo đúng 1 thông báo cho cùng hạn trả.

```mermaid
sequenceDiagram
    participant SVC as "LoanService"
    participant SUB as "LoanEvents (Subject)"
    participant OBS as "NotificationObserver (Observer)"
    participant DB as "MongoDB (notifications)"

    SVC->>SUB: "await publish({ type: 'extension_approved', loan, extension })"
    SUB->>OBS: "await update(event)"
    OBS->>DB: "addNotification(userId, loanId, eventKey, title, message)"
```

- **Nằm ở đâu trong code:**
  - Subject `LoanEvents` (`subscribe`, `unsubscribe`, `on`, `publish`): `src/domain/loan-events.js:151-182`.
  - Concrete Observer `NotificationObserver` (`update(event)`): `src/domain/loan-events.js:188-217`.
  - Đăng ký Observer khi khởi động server: `src/server.js:38-39`.
  - Các điểm phát sự kiện trong `LoanService`: `src/application/loan-service.js:233, 268, 293-298, 330-335, 379-384`.

```js
// src/domain/loan-events.js:151-217
export class LoanEvents {
  #observers = new Set();
  #typedObservers = new Map();
  subscribe(observer) { this.#observers.add(observer); return () => this.unsubscribe(observer); }
  unsubscribe(observer) { this.#observers.delete(observer); }
  on(type, observer) {
    const handlers = this.#typedObservers.get(type) ?? new Set();
    handlers.add(observer);
    this.#typedObservers.set(type, handlers);
    return () => handlers.delete(observer);
  }
  async publish(event) {
    for (const observer of this.#observers) await notifySingleObserver(observer, event);
    const typed = this.#typedObservers.get(event.type);
    if (typed) for (const observer of typed) await notifySingleObserver(observer, event);
  }
}

export class NotificationObserver {
  #repository;
  constructor(repository) { this.#repository = repository; }
  update(event) {
    const maybeStaff = this.#repository.getDemoUser('staff');
    const persist = (staffUser) => {
      const staffId = staffUser?.id ?? 'demo-staff';
      const notice = NotificationFactory.create(event, staffId);
      if (!notice) return false;
      return this.#repository.addNotification({
        userId: notice.userId, loanId: event.loan.id, type: event.type,
        eventKey: notice.eventKey, title: notice.title, message: notice.message, createdAt: event.occurredAt,
      });
    };
    if (maybeStaff && typeof maybeStaff.then === 'function') return maybeStaff.then(persist);
    return persist(maybeStaff);
  }
}
```

---

### 2.4. Factory Method (nhóm Khởi tạo)

- **Ý tưởng ngắn gọn:** Đưa logic khởi tạo đối tượng cụ thể (`new ...`) dựa trên dữ liệu đầu vào vào một lớp nhà máy chuyên biệt, giúp nơi gọi không phải tự viết `switch/case` khởi tạo lặp đi lặp lại.
- **Giải quyết vấn đề gì:** Trong bài toán của Bảo có 3 chỗ phải tạo đối tượng cụ thể từ chuỗi dữ liệu đọc từ cơ sở dữ liệu hoặc request:
  1. Từ chuỗi `loan.status` -> tạo đúng lớp `PendingState` / `ApprovedState` / `BorrowedState`...
  2. Từ chuỗi `category` (`imaging`, `audio`, `accessories`, `storage`) -> tạo đúng lớp `ShortLoanStrategy` hoặc `StandardLoanStrategy`.
  3. Từ loại sự kiện `event.type` -> tạo đúng đối tượng dữ liệu thông báo (`title`, `message`, `userId`, `eventKey`).
- **Sử dụng như thế nào:** Tách riêng 3 lớp Factory với phương thức `static create(...)`. Khi thêm một trạng thái mới, một nhóm thiết bị mới hoặc một loại thông báo mới, chỉ cần bổ sung một nhánh `case` duy nhất trong Factory tương ứng.
- **Nằm ở đâu trong code:**
  - `LoanStateFactory.create(status)`: `src/domain/loan-state.js:149-168`.
  - `DueDateStrategyFactory.create(category)`: `src/domain/due-date-strategy.js:51-64`.
  - `NotificationFactory.create(event, staffId)`: `src/domain/loan-events.js:25-131`.

```js
// src/domain/due-date-strategy.js:51-64
export class DueDateStrategyFactory {
  static create(category) {
    switch (category) {
      case 'imaging':
      case 'audio':
        return new ShortLoanStrategy();
      case 'accessories':
      case 'storage':
        return new StandardLoanStrategy();
      default:
        throw new AppError(400, `Nhóm thiết bị không hợp lệ: ${category}`);
    }
  }
}
```

---

### 2.5. Adapter (nhóm Cấu trúc)

- **Ý tưởng ngắn gọn:** Làm "bộ chuyển đổi" đứng trung gian để biến dữ liệu theo giao diện cũ (không tương thích) thành định dạng chuẩn mà hệ thống mới yêu cầu.
- **Giải quyết vấn đề gì:** Bộ khung ban đầu của nhóm chỉ hỗ trợ gửi yêu cầu mượn 1 thiết bị (`{ equipmentId, purpose }`) và gọi `handover`/`return` không kèm danh sách kiểm tra từng chiếc. Trong khi đó phần việc của Bảo xử lý phiếu **nhiều thiết bị vật lý** và **kiểm tra từng chiếc**. Nếu bỏ hỗ trợ kiểu cũ sẽ làm hỏng bài test/tích hợp của các thành viên khác; nếu trộn mã xử lý kiểu cũ vào giữa hàm nghiệp vụ thì code sẽ rối.
- **Sử dụng như thế nào:** Tạo 3 lớp Adapter chuyên chuyển đổi dữ liệu đầu vào trước khi đưa vào bước kiểm tra nghiệp vụ:
  - `LoanRequestAdapter.adapt(input)` đổi `{ equipmentId, purpose }` cũ thành `{ purpose, lines: [{ equipmentId, quantity: 1 }] }`.
  - `HandoverPayloadAdapter.adapt(reservedItems, payload)` đổi payload bàn giao trống thành danh sách kiểm tra mặc định cho tất cả chiếc đang giữ chỗ.
  - `ReturnPayloadAdapter.adapt(unreturnedItems, payload)` đổi payload nhận trả trống thành danh sách nhận trả mặc định cho toàn bộ chiếc chưa trả.
- **Nằm ở đâu trong code:**
  - Định nghĩa cả 3 lớp Adapter: `src/domain/loan-request-adapter.js:7-84`.
  - Gọi `LoanRequestAdapter.adapt`: `src/application/loan-service.js:168`.
  - Gọi `HandoverPayloadAdapter.adapt` và `ReturnPayloadAdapter.adapt`: `src/domain/loans.js:143` và `src/domain/loans.js:219`.

```js
// src/domain/loan-request-adapter.js:54-66
export class HandoverPayloadAdapter {
  static adapt(reservedItems, payload = {}) {
    if (!payload || payload.items === undefined) {
      return reservedItems.map((item) => ({
        loanItemId: item.id,
        accessoriesOk: true,
        condition: 'good',
        note: '',
      }));
    }
    return payload.items;
  }
}
```

---

### 2.6. Facade (nhóm Cấu trúc)

- **Ý tưởng ngắn gọn:** Cung cấp một lớp "mặt tiền" đơn giản để che giấu sự phức tạp của nhiều lớp con bên dưới, giúp bên gọi chỉ cần gọi một phương thức duy nhất cho mỗi nghiệp vụ.
- **Giải quyết vấn đề gì:** Để hoàn thành một thao tác như `handoverLoan` (bàn giao), hệ thống phải làm tới 7 việc liên tiếp: kiểm tra ID -> mở giao dịch MongoDB -> tải phiếu -> kiểm tra quyền và trạng thái qua `LoanStateFactory` -> chuyển đổi và kiểm tra danh sách từng chiếc qua `HandoverPayloadAdapter` + `validateHandoverInput` -> tính hạn trả đa nhóm bằng `DueDateCalculator` -> lưu cơ sở dữ liệu và lịch sử -> phát sự kiện `LoanEvents`. Nếu tầng HTTP (`http.js`) phải tự gọi từng thành phần này thì controller sẽ cực kỳ cồng kềnh và phụ thuộc vào mọi lớp bên trong.
- **Sử dụng như thế nào:** Lớp `LoanService` đứng ra làm **Facade** duy nhất cho tầng HTTP. Tầng HTTP chỉ cần gọi 1 dòng như `await service.handoverLoan(user, id, body)` hoặc `await service.returnLoanItems(user, id, body)` mà không cần biết bên trong có State, Strategy, Adapter, Observer hay MongoDB.

```mermaid
flowchart LR
    HTTP["src/presentation/http.js"] -->|"chỉ gọi 1 lệnh đơn giản"| FAC["LoanService (Facade)"]
    FAC --> ST["LoanStateFactory (State)"]
    FAC --> STR["DueDateCalculator (Strategy)"]
    FAC --> ADP["LoanRequestAdapter (Adapter)"]
    FAC --> OBS["LoanEvents (Observer)"]
    FAC --> DB["MongoLoanRepository (MongoDB)"]
```

- **Nằm ở đâu trong code:**
  - Lớp Facade `LoanService`: `src/application/loan-service.js:42-433` (tiêu biểu: `handoverLoan` dòng `246-271`, `returnLoanItems` dòng `273-301`, `requestExtension` dòng `303-338`, `reviewExtension` dòng `340-387`).
  - Tầng HTTP gọi qua Facade: `src/presentation/http.js:114-174`.

---

### 2.7. Dependency Injection (DI) (mẫu mở rộng phổ biến)

- **Ý tưởng ngắn gọn:** Thay vì để một lớp tự tạo các đối tượng phụ thuộc bên trong bằng `new ...`, các phụ thuộc được truyền (tiêm) từ bên ngoài vào qua constructor hoặc tham số hàm.
- **Giải quyết vấn đề gì:** Các quy tắc của Bảo phụ thuộc trực tiếp vào thời gian thực (bàn giao +3/+7 ngày, chỉ cho gia hạn trước hạn, kiểm tra quá hạn sau hạn) và cơ sở dữ liệu (`MongoLoanRepository` trên MongoDB Atlas khi chạy thật, hoặc `SqliteRepository` / MongoDB giả lập khi chạy test). Nếu `LoanService` tự gọi `new Date()` cứng hoặc tự mở kết nối MongoDB cố định bên trong, việc chạy test tự động sẽ không thể tua nhanh thời gian, không thể chạy kiểm thử ngoại tuyến và khi đổi cơ sở dữ liệu phải viết lại toàn bộ nghiệp vụ.
- **Sử dụng như thế nào:** `LoanService` nhận 3 phụ thuộc qua constructor: `constructor(repository, events, clock = () => new Date())`.
  - Khi chạy ứng dụng thật (`src/server.js:27-49`), hệ thống kết nối MongoDB qua `connectMongo`, tạo `LoanEvents` kèm `NotificationObserver(mongo.loans)` rồi tiêm `mongo.loans` vào `LoanService`, sau đó tiêm `loanService` vào `createHttpHandler(loanService, auth)`.
  - Ở phía trình duyệt, `web/bao-workflows.js:10-21` cũng nhận toàn bộ hàm tiện ích (`api`, `byId`, `perform`, `updateDashboardAfterChange`) qua tham số của `initBaoWorkflows(...)` (`web/app.js:131-142`) để tách rời 4 hộp thoại nghiệp vụ của Bảo khỏi tệp giao diện dùng chung.
  - Khi chạy kiểm thử ngoại tuyến, `test/bao-workflows.test.js:35-64` tiêm `SqliteRepository` tạm cùng đồng hồ `clock` giả lập, còn `test/mongo-loan-repository.test.js:240-280` tiêm `MongoLoanRepository` chạy trên MongoDB giả lập cùng đồng hồ `clock` tua nhanh thời gian.
- **Nằm ở đâu trong code:**
  - Constructor Injection của `LoanService`: `src/application/loan-service.js:49-55`.
  - Function Injection cho HTTP Controller: `src/presentation/http.js:113`.
  - Function Injection cho mô-đun giao diện Bảo: `web/bao-workflows.js:10-21` và `web/app.js:131-142`.
  - Điểm lắp ráp khi chạy thật trên MongoDB: `src/server.js:27-49`.
  - Tiêm phụ thuộc giả lập (`clock` + kho dữ liệu kiểm thử) trong test: `test/bao-workflows.test.js:35-64` và `test/mongo-loan-repository.test.js:240-280`.

```js
// src/application/loan-service.js:49-55
constructor(repository, events, clock = () => new Date()) {
  this.#repository = repository;
  this.#events = events;
  this.#clock = clock;
  this.#reminders = new ReminderService(repository, events, clock);
  this.#reports = new ReportService(repository, clock);
}

// src/server.js:27-49
const mongo = await connectMongo(process.env.MONGODB_URI, process.env.MONGODB_DB ?? 'kho_thiet_bi');
// ...
const loanEvents = new LoanEvents();
loanEvents.subscribe(new NotificationObserver(mongo.loans));

const loanService = new LoanService(mongo.loans, loanEvents);
const server = createServer(createHttpHandler(loanService, auth));
```

---

## Phần 3: Bảng tóm tắt tra cứu nhanh khi bảo vệ đồ án

| Câu hỏi thường gặp | Câu trả lời ngắn gọn (theo danh mục ra thi) | Vị trí mở nhanh trong code |
| --- | --- | --- |
| Hệ thống dùng kiến trúc gì? | **Monolithic Architecture** (1 server Node.js + 1 cơ sở dữ liệu MongoDB `kho_thiet_bi`), tổ chức theo **Layered Architecture (N-Tier)** 4 tầng, kết hợp **MVC** ở tầng web/HTTP. | `src/server.js:18-52`, `src/presentation/http.js:113-270`, `web/bao-workflows.js:10-368` |
| Tính hạn trả 3/7 ngày cho phiếu nhiều nhóm dùng mẫu gì? | **Strategy** (`DueDateStrategy`, `ShortLoanStrategy`, `StandardLoanStrategy`, `DueDateCalculator`) + **Factory Method** (`DueDateStrategyFactory`). | `src/domain/due-date-strategy.js:8-94` |
| Kiểm soát chuyển trạng thái bàn giao, gia hạn, trả từng chiếc dùng mẫu gì? | **State** (`LoanState` + 6 lớp `PendingState`, `ApprovedState`, `BorrowedState`, `ReturnedState`, `RejectedState`, `CancelledState`) + **Factory Method** (`LoanStateFactory`). | `src/domain/loan-state.js:12-168` |
| Sinh thông báo khi bàn giao, gia hạn, trả một phần, quá hạn dùng mẫu gì? | **Observer** (`LoanEvents` là Subject, `NotificationObserver.update()` là Concrete Observer) + **Factory Method** (`NotificationFactory`). | `src/domain/loan-events.js:25-217` |
| Làm sao vừa hỗ trợ phiếu nhiều chiếc mới vừa giữ tương thích API cũ? | **Adapter** (`LoanRequestAdapter`, `HandoverPayloadAdapter`, `ReturnPayloadAdapter`). | `src/domain/loan-request-adapter.js:7-84` |
| Lớp `LoanService` đóng vai trò gì trong kiến trúc? | **Facade** che giấu sự phối hợp giữa State, Strategy, Adapter, Observer và tầng dữ liệu MongoDB cho tầng HTTP; nhận phụ thuộc qua **Dependency Injection**. | `src/application/loan-service.js:42-433` |
| Làm sao chuyển từ SQLite sang MongoDB và viết test quá hạn mà không sửa tầng Domain? | Dùng **Layered Architecture (N-Tier)** kết hợp **Dependency Injection** tiêm `MongoLoanRepository` khi chạy thật, tiêm `SqliteRepository` hoặc MongoDB giả lập cùng hàm `clock` trong test. | `src/application/loan-service.js:49-55`, `src/server.js:27-49`, `test/mongo-loan-repository.test.js:240-280` |
