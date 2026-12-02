# Tài liệu phân hệ bàn giao, gia hạn và nhận trả thiết bị

Phân hệ này mở rộng bộ khung [SPEC.md](../SPEC.md) để xử lý đầy đủ vòng đời sau duyệt của phiếu mượn theo từng thiết bị vật lý: xác nhận bàn giao kèm kiểm tra phụ kiện, tính hạn trả bằng mẫu Strategy cho phiếu nhiều nhóm, yêu cầu và xét duyệt gia hạn, nhận trả theo từng chiếc, chuyển thiết bị hỏng hoặc thiếu phụ kiện sang hàng đợi bảo trì và theo dõi hạn trả trên giao diện web. Để xem phân tích chi tiết kiến trúc phân lớp, mô hình dữ liệu và các design pattern kèm vị trí dòng mã nguồn, xem [DESIGN_PATTERNS_AND_ARCHITECTURE.md](DESIGN_PATTERNS_AND_ARCHITECTURE.md).

## Phạm vi và ánh xạ tệp nguồn

| Tầng | Tệp | Trách nhiệm chính |
| --- | --- | --- |
| Dữ liệu (MongoDB) | `src/data/mongo-loan-repository.js`, `src/data/mongo-mappers.js`, `src/data/mongo-seed.js` | Kho dữ liệu chính trên MongoDB (`kho_thiet_bi`) quản lý 10 collection (`counters`, `equipment`, `equipment_units`, `loans`, `loan_items`, `loan_extensions`, `maintenance_records`, `loan_history`, `loan_reminders`, `notifications`), tách riêng ánh xạ DTO (`mongo-mappers.js`) và khởi tạo dữ liệu mẫu an toàn (`mongo-seed.js`), đọc trực tiếp `accounts` và chạy giao dịch ACID qua `AsyncLocalStorage` + `withTransaction`. |
| Dữ liệu (MongoDB) | `src/data/mongo-account-repository.js` | Kết nối MongoDB Atlas qua `connectMongo(uri, dbName)`, khởi tạo đồng thời kho tài khoản (`accounts`, `sessions`, `account_audit`) và `MongoLoanRepository`. |
| Dữ liệu (SQLite) | `src/data/schema.sql`, `src/data/migrations.js`, `src/data/seed.js`, `src/data/sqlite-repository.js` | Duy trì lược đồ, migration và kho SQLite tương thích cho các bộ kiểm thử đơn vị và tích hợp ngoại tuyến. |
| Nghiệp vụ miền | `src/domain/due-date-strategy.js` | Mẫu Strategy (`DueDateStrategy`, `ShortLoanStrategy`, `StandardLoanStrategy`, `DueDateCalculator`) và Factory Method (`DueDateStrategyFactory`) tính hạn trả 3 ngày hoặc 7 ngày và chọn hạn ngắn nhất cho phiếu đa nhóm. |
| Nghiệp vụ miền | `src/domain/loan-state.js` | Mẫu State (`LoanState` và 6 lớp trạng thái cụ thể) cùng Factory Method (`LoanStateFactory`) kiểm soát chuyển trạng thái và phân quyền (bao gồm hủy phiếu đã duyệt của thủ kho). |
| Nghiệp vụ miền | `src/domain/loan-request-adapter.js` | Mẫu Adapter (`LoanRequestAdapter`, `HandoverPayloadAdapter`, `ReturnPayloadAdapter`) chuyển đổi payload API kiểu cũ sang cấu trúc phiếu nhiều thiết bị mới. |
| Nghiệp vụ miền | `src/domain/loans.js` | Kiểm tra hợp lệ đầu vào cho bàn giao, nhận trả, gia hạn (tách nhỏ theo từng thiết bị), phân loại lỗi bảo trì và hàm tính `summary`. |
| Nghiệp vụ miền | `src/domain/loan-events.js` | Mẫu Observer (`LoanEvents`, `NotificationObserver`) và Factory Method (`NotificationFactory`) ghi thông báo với `event_key` cho duyệt, từ chối, hủy, bàn giao, trả một phần, hoàn tất, nhắc trước hạn 24 giờ, gia hạn và quá hạn. |
| Nghiệp vụ miền | `src/domain/errors.js` | Định nghĩa `AppError` dùng chung cho domain, data và presentation. |
| Ứng dụng | `src/application/loan-service.js` | Mẫu Facade và Dependency Injection điều phối bất đồng bộ (`async/await`) cho `handoverLoan`, `returnLoanItems`, `requestExtension`, `reviewExtension`, `listMaintenance`, `getLoan`, đồng bộ nhắc hạn và báo cáo cùng `ReminderService` và `ReportService`. |
| Trình bày HTTP | `src/presentation/http.js`, `src/server.js` | Định tuyến REST API, kết hợp chuỗi xác thực `Chain of Responsibility`, log debug tùy chọn (`DEBUG=1`) và khởi chạy máy chủ hợp nhất 100% trên MongoDB. |
| Giao diện | `web/index.html`, `web/styles.css`, `web/app.js`, `web/bao-workflows.js` | Màn hình theo dõi hạn trả có bộ lọc trạng thái, tách riêng 4 hộp thoại tác nghiệp của Bảo sang `web/bao-workflows.js`, form mượn nhiều thiết bị và danh sách chờ bảo trì cho thủ kho. |
| Kiểm thử | `test/bao-workflows.test.js`, `test/mongo-loan-repository.test.js` | 15 test case trên SQLite và 5 test case chuyên biệt cho `MongoLoanRepository` (4 bài chạy giả lập MongoDB đầy đủ gồm cả nhắc hạn/báo cáo của Vũ + 1 bài kiểm thử trực tiếp MongoDB Atlas trên DB tạm cô lập). |

## Quy tắc nghiệp vụ và design pattern

```mermaid
stateDiagram-v2
    [*] --> pending: Gửi yêu cầu (1 hoặc nhiều thiết bị)
    pending --> approved: Duyệt và giữ chỗ mã vật lý (reserved)
    pending --> rejected: Từ chối
    pending --> cancelled: Sinh viên hủy
    approved --> borrowed: Bàn giao (kiểm phụ kiện, tính hạn Strategy)
    borrowed --> borrowed: Xin / duyệt / từ chối gia hạn
    borrowed --> borrowed: Nhận trả một phần (còn chiếc chưa trả)
    borrowed --> returned: Nhận trả chiếc cuối cùng
```

### Strategy tính hạn trả và ngày gia hạn

`src/domain/due-date-strategy.js` định nghĩa lớp cơ sở `DueDateStrategy`, `DueDateStrategyFactory` và `DueDateCalculator`:

- `ShortLoanStrategy` (3 ngày): áp dụng cho nhóm `imaging` và `audio`.
- `StandardLoanStrategy` (7 ngày): áp dụng cho nhóm `accessories` và `storage`.

Khi phiếu gồm nhiều nhóm thiết bị, `DueDateCalculator.resolveStrategy(categories)` chọn chiến lược có số ngày nhỏ nhất. Quy tắc này áp dụng tại hai thời điểm:

1. Xác nhận bàn giao (`handoverLoan`): `dueAt` tính từ thời điểm bàn giao cộng số ngày ngắn nhất của các thiết bị trên phiếu.
2. Gửi yêu cầu gia hạn (`requestExtension`): `extraDays` lấy cùng mức ngắn nhất của phiếu và `proposedDueAt = dueAt + extraDays`.

### Xác nhận bàn giao theo từng thiết bị vật lý

- Khi duyệt phiếu (`approve`), hệ thống phân bổ đúng số lượng bản ghi `equipment_units` ở trạng thái `available` theo thứ tự mã tăng dần (`CAM-001`, `GMB-001`...) và chuyển sang `reserved` trong một giao dịch nguyên tử. Nếu bất kỳ dòng nào không đủ tồn khả dụng, giao dịch rollback và trả lỗi `409`.
- Khi bàn giao (`handover`), thủ kho kiểm tra từng thiết bị đã giữ chỗ với `accessoriesOk` (boolean), `condition` (`good` hoặc `minor_wear`) và `note` (tối đa 240 ký tự). Nếu `accessoriesOk = false` hoặc `condition = 'minor_wear'`, bắt buộc nhập `note`.
- Sau xác nhận, mọi `loan_items` và `equipment_units` tương ứng chuyển sang `borrowed`, `loans.handed_over_at` và `loans.due_at` được ghi nhận.

### Quy tắc gia hạn

- Chỉ sinh viên sở hữu phiếu được gửi yêu cầu gia hạn (`POST /api/loans/:id/extensions`) khi phiếu đang `borrowed`, còn thiết bị chưa trả và thời điểm hiện tại trước hạn trả (`now < dueAt`).
- Mỗi phiếu được gia hạn tối đa 1 lần đã duyệt (`status = 'approved'`). Nếu yêu cầu trước bị từ chối (`rejected`), sinh viên vẫn có thể gửi lại khi còn trước hạn; tại một thời điểm chỉ tồn tại tối đa 1 yêu cầu `pending`.
- Thủ kho xét duyệt qua `POST /api/loans/:id/extensions/:extensionId/review` với `decision` là `approve` hoặc `reject` kèm `reviewNote` (tối đa 240 ký tự).
- Khi duyệt, hệ thống lưu hạn cũ vào `loans.original_due_at` (nếu chưa có) và cập nhật `loans.due_at = proposed_due_at`.
- Nếu phiếu hoàn tất nhận trả trong khi còn yêu cầu gia hạn `pending`, hệ thống tự chuyển yêu cầu gia hạn đó sang `rejected` trong cùng giao dịch nhận trả.

### Nhận trả từng thiết bị và chuyển bảo trì

- Thủ kho có thể nhận trả 1 chiếc hoặc nhiều chiếc đang `borrowed` trên cùng phiếu trong mỗi lượt (`POST /api/loans/:id/returns`).
- Mỗi thiết bị nhận trả ghi nhận `accessoriesStatus` (`complete` hoặc `missing`), `condition` (`good` hoặc `damaged`) và `note` (tối đa 240 ký tự).
- Nếu `condition = 'good'` và `accessoriesStatus = 'complete'`: `loan_items.status` chuyển thành `returned_good`, `equipment_units.status` trở về `available` (tồn khả dụng tăng ngay 1 chiếc).
- Nếu `condition = 'damaged'` hoặc `accessoriesStatus = 'missing'`: bắt buộc có `note`; `loan_items.status` chuyển thành `returned_maintenance`, `equipment_units.status` chuyển sang `maintenance` (tồn khả dụng không tăng), đồng thời tạo 1 bản ghi `pending` trong `maintenance_records` với `issue_type` là `damaged`, `missing_accessories` hoặc `both`.
- Khi số thiết bị chưa trả (`status = 'borrowed'`) trên phiếu về `0`, phiếu tự chuyển sang `returned` và ghi `loans.returned_at`.
- Gửi lại thao tác nhận trả cho thiết bị đã xử lý trước đó trả về lỗi `409`.

### Observer thông báo

`src/domain/loan-events.js` mở rộng `notificationObserver` dùng khóa chống trùng `(loan_id, event_key)`:

| Sự kiện (`type`) | Người nhận | `event_key` | Ngữ cảnh phát sinh |
| --- | --- | --- | --- |
| `borrowed` | Sinh viên | `borrowed` | Thủ kho xác nhận bàn giao. |
| `item_returned` | Sinh viên | `item_returned:<loanItemIds>` | Nhận trả một phần, phiếu vẫn còn thiết bị chưa trả. |
| `returned` | Sinh viên | `returned` | Chiếc cuối cùng đã được xử lý, phiếu hoàn tất. |
| `extension_requested` | Thủ kho (`demo-staff`) | `extension_requested:<extId>` | Sinh viên gửi yêu cầu gia hạn. |
| `extension_approved` | Sinh viên | `extension_approved:<extId>` | Thủ kho duyệt gia hạn, kèm hạn mới. |
| `extension_rejected` | Sinh viên | `extension_rejected:<extId>` | Thủ kho từ chối gia hạn, kèm lý do nếu có. |
| `overdue` | Sinh viên | `overdue` | Kiểm tra quá hạn (idempotent khi chạy lặp lại). |

## Lược đồ dữ liệu trên MongoDB và SQLite

### Các collection trên MongoDB (`kho_thiet_bi`)

Khi chạy máy chủ bằng `npm.cmd start`, toàn bộ dữ liệu của phân hệ Bảo và luồng mượn trả nằm chung cơ sở dữ liệu MongoDB (`MONGODB_DB=kho_thiet_bi`) cùng với các collection `accounts`, `sessions`, `account_audit` của Minh:

| Collection | Khóa `_id` | Mục đích và ràng buộc chính |
| --- | --- | --- |
| `counters` | Chuỗi tên bảng (`loans`, `loan_items`...) | Sinh ID số nguyên dương tăng dần nguyên tử (`findOneAndUpdate` + `$inc`) để giữ tương thích tuyến API `/api/loans/:id` và `/api/loans/:id/extensions/:extensionId/review`. |
| `equipment` | Chuỗi mã loại (`TB-001`..`TB-004`) | Danh mục loại thiết bị (`name`, `category`, `description`, `photo`, `quantity`). |
| `equipment_units` | Số nguyên | Từng chiếc thiết bị vật lý (`code` duy nhất: `CAM-001..005`, `GMB-001..003`, `AUD-001`, `SSD-001..004`), trạng thái `available`, `reserved`, `borrowed`, `maintenance`, `retired`. |
| `loans` | Số nguyên | Phiếu mượn gắn trực tiếp `userId` từ collection `accounts`, nhúng mảng `lines` (`equipmentId`, `quantity`) và các mốc `dueAt`, `originalDueAt`, `handedOverAt`, `returnedAt`. |
| `loan_items` | Số nguyên | Từng chiếc vật lý đã cấp phát cho phiếu kèm kết quả kiểm tra bàn giao (`handover*`) và nhận trả (`return*`). Có partial unique index trên `unitId` khi `status` thuộc `['reserved', 'borrowed']` để chặn giữ chỗ hoặc cho mượn trùng chiếc vật lý. |
| `loan_extensions` | Số nguyên | Yêu cầu gia hạn (`reason`, `extraDays`, `previousDueAt`, `proposedDueAt`, `status`, `reviewedBy`, `reviewNote`). |
| `maintenance_records` | Số nguyên | Hàng đợi thiết bị hỏng hoặc thiếu phụ kiện (`issueType`: `damaged`, `missing_accessories`, `both`; `status`: `pending`, `in_progress`, `resolved`) kết nối sang phân hệ bảo trì của Nam. |
| `loan_history` | Số nguyên | Lịch sử các thao tác trên phiếu (`actorId`, `action`, `fromStatus`, `toStatus`, `note`, `occurredAt`). |
| `loan_reminders` | Số nguyên | Lưu dấu nhắc hạn (`loanId`, `reminderType`, `dueAt`, `sentAt`) với unique index `(loanId, reminderType, dueAt)` phục vụ nhắc trước hạn 24 giờ và quá hạn idempotent của Vũ. |
| `notifications` | Số nguyên | Thông báo của người dùng với unique index `(loanId, eventKey)` chống gửi trùng (đặc biệt khi chạy `overdue-check` hoặc `reminders/check` nhiều lần). |

- **Giao dịch nguyên tử (ACID):** `MongoLoanRepository.transaction(work)` dùng `AsyncLocalStorage` truyền `ClientSession` vào mọi truy vấn bên trong `client.withSession(...)` và `session.withTransaction(...)`. Khi hai thủ kho duyệt đồng thời tranh chiếc cuối cùng hoặc thiếu tồn, giao dịch rollback toàn bộ thay đổi trên `equipment_units`, `loans`, `loan_items`, `loan_history` và trả `409 Conflict`.
- **Đồng bộ tài khoản:** `MongoLoanRepository` đọc trực tiếp từ collection `accounts` của Minh (fallback sang `users` nếu chỉ chạy độc lập) nên tên người mượn, tên thủ kho bàn giao/nhận trả/duyệt gia hạn luôn nhất quán kể cả khi tài khoản bị khóa hoặc đổi vai trò.
- **Khởi tạo dữ liệu mẫu an toàn:** `MongoLoanRepository.seedDemo()` kiểm tra `equipment.countDocuments()`. Nếu đã có dữ liệu thì bỏ qua ngay, không ghi đè dữ liệu hiện hữu trên Atlas.

### Lược đồ SQLite và migration tương thích

`SqliteRepository` (`src/data/sqlite-repository.js`), `schema.sql` và `migrateDatabase` (`src/data/migrations.js`) tiếp tục được duy trì cùng interface với `MongoLoanRepository` để chạy bộ kiểm thử đơn vị và nâng cấp cơ sở dữ liệu SQLite cũ mà không làm mất phiếu hay thông báo.

## Hợp đồng HTTP API

Các endpoint xác thực bằng cookie phiên `kho_session`. Bộ kiểm thử gọi `createHttpHandler(service)` có thể dùng header `X-Demo-Role: student | staff`. [Tài liệu tài khoản và phân quyền](MINH_TAI_KHOAN_PHAN_QUYEN.md)

| Phương thức và đường dẫn | Quyền | Payload đầu vào | Kết quả |
| --- | --- | --- | --- |
| `GET /api/dashboard` | `student`, `staff`, `admin` | Không có | Trả `user`, `equipment` (kèm `available`, `reservedCount`, `borrowedCount`, `maintenanceCount`), `loans` (kèm `lines`, `items`, `extensions`, `summary`), `notifications`, và `maintenance` có dữ liệu với `staff` và `admin`. |
| `POST /api/loans` | `student` | `{ equipmentId, purpose }` hoặc `{ items: [{ equipmentId, quantity }], purpose }` | `201`, phiếu mới ở trạng thái `pending`. |
| `POST /api/loans/:id/actions` | `student`, `staff` | `{ action, ...payload }` (`approve`, `reject`, `cancel`, `handover`, `return`) | `200`, phiếu sau khi chuyển trạng thái (tương thích ngược). |
| `POST /api/loans/:id/handover` | `staff` | `{ items: [{ loanItemId \| unitCode, accessoriesOk, condition, note }] }` | `200`, phiếu chuyển sang `borrowed` kèm `dueAt` theo Strategy. |
| `POST /api/loans/:id/returns` | `staff` | `{ items: [{ loanItemId \| unitCode, accessoriesStatus, condition, note }] }` | `200`, phiếu giữ `borrowed` nếu còn chiếc chưa trả hoặc chuyển `returned` khi xong hết. |
| `POST /api/loans/:id/extensions` | `student` (chủ phiếu) | `{ reason }` | `201`, phiếu kèm bản ghi gia hạn `pending`. |
| `POST /api/loans/:id/extensions/:extensionId/review` | `staff` | `{ decision: "approve" \| "reject", reviewNote }` | `200`, phiếu sau khi cập nhật kết quả gia hạn và `dueAt` (nếu duyệt). |
| `GET /api/maintenance` | `staff`, `admin` | Không có | `200`, danh sách bản ghi chờ bảo trì (`403` nếu `student` gọi). |
| `POST /api/loans/overdue-check` | `staff` | Không có | `200`, `{ count }` số phiếu đang `borrowed` còn chiếc chưa trả bị quá hạn được tạo thông báo mới. |

### Ví dụ payload nhận trả từng thiết bị

```json
POST /api/loans/1/returns
Cookie: kho_session=<phiên đăng nhập thủ kho>

{
  "items": [
    {
      "unitCode": "CAM-002",
      "accessoriesStatus": "complete",
      "condition": "damaged",
      "note": "Kẹt màn trập và lỏng ngàm ống kính."
    }
  ]
}
```

## Giao diện và dữ liệu mẫu

- Màn hình **Phiếu mượn & hạn trả** (`#phieu-muon`) bổ sung thanh lọc trạng thái (`Tất cả`, `Chờ duyệt`, `Chờ bàn giao`, `Đang mượn`, `Quá hạn`, `Chờ gia hạn`, `Đã trả`), hiển thị chip mã thiết bị vật lý (`CAM-001`, `CAM-002`...), tiến độ trả một phần (`Đã trả 1/2 chiếc`), hạn gốc gạch ngang bên cạnh hạn mới khi đã gia hạn, hộp thông tin kết quả gia hạn và nhãn **Quá hạn** cho mọi phiếu còn thiết bị chưa trả sau hạn.
- Bốn hộp thoại `<dialog>` phục vụ trực tiếp các thao tác: `#handover-dialog`, `#return-dialog`, `#extension-dialog`, `#extension-review-dialog`, kèm hỗ trợ chọn nhiều loại/số lượng trong `#loan-dialog`.
- Với vai trò thủ kho (`staff`), mục **Thiết bị chờ bảo trì** hiển thị chỉ đọc danh sách bản ghi từ `maintenance_records` ngay dưới danh sách phiếu, và thẻ thiết bị trên tổng quan hiển thị thêm số lượng chiếc đang bảo trì.
- Dữ liệu mẫu trong `src/data/seed.js` tạo sẵn:
  - Phiếu `#1` (`demo-student`, `borrowed`, 2 chiếc `CAM-001`, `CAM-002`, còn hạn 2 ngày): dùng để trình diễn xin gia hạn và tiêu chí nghiệm thu trả từng chiếc (1 tốt, 1 hỏng).
  - Phiếu `#2` (`demo-student`, `borrowed`, `AUD-001`, quá hạn 1 ngày): dùng để kiểm tra nhãn quá hạn, chặn gia hạn quá hạn và `overdue-check`.
  - Phiếu `#3` (`sample-student`, `approved`, `CAM-003` Ghi hình + `GMB-001` Phụ kiện): dùng để trình diễn bàn giao đa nhóm áp dụng Strategy 3 ngày.
  - Phiếu `#4` (`sample-student`, `borrowed`, `GMB-002`, kèm yêu cầu gia hạn `pending` +7 ngày): dùng để trình diễn thủ kho duyệt hoặc từ chối gia hạn.
  - Phiếu `#5` (`demo-student`, `pending`, `TB-004`): dùng để kiểm tra duyệt, từ chối hoặc hủy phiếu.

## Điểm tích hợp với các thành viên

- **Nam (Danh mục, tồn kho và bảo trì):** dùng trực tiếp collection `equipment_units` (đủ 5 trạng thái) và đọc/cập nhật collection `maintenance_records` (`pending` -> `in_progress` -> `resolved`) trên cùng DB `kho_thiet_bi`. Khi Nam đưa thiết bị từ `maintenance` về `available`, truy vấn tồn khả dụng trong `MongoLoanRepository` tự phản ánh tăng 1 chiếc.
- **Chương (Yêu cầu mượn, duyệt phiếu và giữ chỗ):** dùng chung `loans` (có mảng `lines`), `loan_items`, `loan_history`, quyền hủy phiếu `approved` của thủ kho và các hàm kiểm tra chuyển trạng thái trong `src/domain/loans.js` (`nextLoanStatus`, `validateHandoverInput`, `validateReturnInput`).
- **Vũ (Thông báo, báo cáo và giao diện dùng chung):** mở rộng subscriber trên `LoanEvents` để tiêu thụ các sự kiện `item_returned`, `extension_requested`, `extension_approved`, `extension_rejected` và truy vấn dữ liệu quá hạn từ `loans` + `loan_items`.
- **Minh (Tài khoản, phân quyền và tích hợp):** dùng chung kết nối MongoDB Atlas từ `connectMongo`, xác thực qua cookie `kho_session` và `Chain of Responsibility`; `MongoLoanRepository` đọc trực tiếp thông tin người dùng từ collection `accounts`.

## Kiểm thử và xác minh

Cài gói phụ thuộc và chạy toàn bộ bộ kiểm thử tự động:

```powershell
npm.cmd ci
npm.cmd test
```

Các bộ kiểm thử liên quan đến phân hệ Bảo gồm:

- `test/bao-workflows.test.js` (15 kịch bản trên `SqliteRepository` tạm):
  1. Strategy hạn trả 3 ngày / 7 ngày, chọn hạn ngắn nhất cho phiếu đa nhóm và từ chối nhóm không hợp lệ.
  2. Unit test trực tiếp các lớp OOP cho Factory Method, State, Strategy, Adapter và Observer.
  3. Nâng cấp cơ sở dữ liệu từ lược đồ `main` cũ mà không mất phiếu hoặc thông báo.
  4. Bàn giao phiếu đa nhóm kèm kiểm tra phụ kiện/tình trạng và tranh chấp duyệt chiếc cuối cùng (`409`).
  5. Quy trình gia hạn: chặn khi quá hạn, chặn trùng yêu cầu chờ duyệt, từ chối cho phép gửi lại trước hạn, duyệt cộng ngày theo Strategy và chặn duyệt lần thứ hai.
  6. Tiêu chí nghiệm thu trả từng chiếc: trả 1 chiếc tốt làm tồn khả dụng tăng 1; trả chiếc còn lại hỏng làm phiếu chuyển `returned` và đưa vào `maintenance_records`; trả thiếu phụ kiện chuyển `maintenance` và tự đóng yêu cầu gia hạn đang chờ.
  7. Phiếu trả một phần quá hạn vẫn kích hoạt cảnh báo quá hạn idempotent và luồng HTTP API đầu cuối kèm phân quyền `403`.
- `test/mongo-loan-repository.test.js` (5 kịch bản trên `MongoLoanRepository`):
  1. Khởi tạo `seedDemo()` idempotent và đọc tên tài khoản trực tiếp từ collection `accounts` (kể cả khi tài khoản bị khóa).
  2. Luồng nghiệm thu Bảo đầy đủ qua cookie đăng nhập Minh trên MongoDB: bàn giao đa nhóm (3 ngày) -> gia hạn -> trả 1 chiếc tốt (+1 tồn) và 1 chiếc hỏng (tạo bản ghi `maintenance_records`).
  3. Giao dịch MongoDB rollback sạch khi tranh chấp chiếc cuối cùng, hủy phiếu đã duyệt giải phóng thiết bị về `available` và kiểm tra quá hạn idempotent qua unique index `(loanId, eventKey)`.
  4. Tích hợp nhắc hạn (`loan_reminders`), thông báo chưa đọc, đánh dấu đọc từng mục, báo cáo JSON/CSV của Vũ trên `MongoLoanRepository` và phục vụ tệp `/bao-workflows.js`.
  5. Bài kiểm thử kết nối trực tiếp MongoDB Atlas (`.env`) trên một DB tạm cô lập rồi xóa sạch sau khi chạy (tự bỏ qua có giải thích nếu máy chưa được cấp quyền IP Access List trên Atlas).
