# Tài liệu phân hệ Danh mục, Tồn kho và Bảo trì (Nam)

Phân hệ này mở rộng bộ khung [SPEC.md](../SPEC.md) và tích hợp trực tiếp với [phân hệ Bàn giao, Gia hạn và Nhận trả của Bảo](BAO_BAN_GIAO_GIA_HAN_NHAN_TRA.md) theo mô hình kiến trúc **CQRS (Command Query Responsibility Segregation)** ở mức module (*In-process CQRS* kết hợp **Repository Pattern**), chạy thống nhất trên **MongoDB** (`MongoLoanRepository`) khi vận hành và vẫn tương thích **SQLite** (`SqliteRepository`) cho kiểm thử ngoại tuyến / nâng cấp dữ liệu cũ.

## 1. Tại sao áp dụng CQRS cho phân hệ của Nam?

Phân hệ Kho của Nam có sự bất đối xứng rõ rệt giữa **nhánh Ghi (Commands)** và **nhánh Đọc (Queries)**:

- **Command Side (Write Model — Giao dịch nguyên tử MongoDB Session Transaction / SQLite `BEGIN IMMEDIATE`):** Đảm bảo toàn vẹn dữ liệu khi thêm/sửa/tạm ngừng cho mượn danh mục, thêm/cập nhật từng thiết bị vật lý, kiểm soát luật chuyển đổi 5 trạng thái và xác nhận hoàn tất bảo trì đưa thiết bị về kho.
- **Query Side (Read Model / Projection — Tối ưu đọc đa collection/bảng):** Tách riêng toàn bộ truy vấn tra cứu phức tạp (tìm theo tên không dấu, mã loại, mã từng chiếc; lọc nhóm, tình trạng, khả dụng; phân trang), tính tồn khả dụng động trực tiếp từ `equipment_units` và tổng hợp dòng thời gian lịch sử từng chiếc từ nhiều collection/bảng (`loan_items` + `loans` + `maintenance_records` + `unit_status_logs` + `accounts`/`users`).

```mermaid
flowchart LR
    UI["Web UI"] --> HTTP["Presentation · http.js"]
    HTTP -->|POST / PATCH / PUT| CBUS["CommandBus (Write Side)"]
    HTTP -->|GET| QBUS["QueryBus (Read Side)"]

    CBUS --> CC["CatalogCommands"]
    CBUS --> UC["UnitCommands"]
    CBUS --> MC["MaintenanceCommands"]

    CC & UC & MC --> DOM["Inventory Domain Rules"]
    CC & UC & MC --> REPO["Repository (MongoLoanRepository / SqliteRepository)"]

    QBUS --> CQ["SearchCatalog / EquipmentDetail"]
    QBUS --> MQ["ListMaintenance / Detail"]
    QBUS --> HQ["GetUnitHistory Projection"]

    CQ & MQ & HQ --> REPO
    REPO --> DB[("MongoDB / SQLite")]
```

## 2. Cấu trúc mã nguồn

| Tầng | Tệp | Trách nhiệm |
| --- | --- | --- |
| Luật nghiệp vụ miền | `src/inventory/domain/catalog-rules.js` | Kiểm tra hợp lệ danh mục (mã loại, tên, nhóm, mô tả, ảnh an toàn, vị trí lưu kho, cờ tạm ngừng cho mượn) và chuẩn hóa tìm kiếm không dấu tiếng Việt. |
| Luật nghiệp vụ miền | `src/inventory/domain/unit-lifecycle.js` | Luật 5 trạng thái (`available`, `reserved`, `borrowed`, `maintenance`, `retired`), chặn đổi tay chiếc đang `reserved`/`borrowed` hoặc đang có phiếu bảo trì mở, sinh mã duy nhất (`CAM-006`, `MIC-001`...). |
| Luật nghiệp vụ miền | `src/inventory/domain/maintenance-rules.js` | Luật lập phiếu bảo trì (`BT-xxxx`), ghi nội dung xử lý và xác nhận kết quả (`returned_to_stock` hoặc `retired`). |
| CQRS Bus | `src/inventory/cqrs/bus.js` | `CommandBus`, `QueryBus`, định danh `COMMANDS`/`QUERIES` và kiểm tra quyền thủ kho (`assertStaff`). |
| CQRS Commands | `src/inventory/cqrs/commands/catalog-commands.js` | `CreateEquipment`, `UpdateEquipment`, `SetEquipmentBorrowingStatus`. |
| CQRS Commands | `src/inventory/cqrs/commands/unit-commands.js` | `AddEquipmentUnit`, `UpdateEquipmentUnit`. |
| CQRS Commands | `src/inventory/cqrs/commands/maintenance-commands.js` | `CreateMaintenanceTicket`, `StartMaintenanceTicket`, `UpdateMaintenanceProgress`, `CompleteMaintenance`. |
| CQRS Queries | `src/inventory/cqrs/queries/catalog-queries.js` | `SearchCatalog` (tìm tên/mã loại/mã chiếc, lọc nhóm/tình trạng/khả dụng, phân trang), `GetEquipmentDetail`. |
| CQRS Queries | `src/inventory/cqrs/queries/maintenance-queries.js` | `ListMaintenanceRecords`, `GetMaintenanceDetail`. |
| CQRS Queries | `src/inventory/cqrs/queries/unit-history-queries.js` | `GetEquipmentUnitHistory` — dựng timeline tổng hợp lượt mượn, ghi nhận hỏng, phiếu bảo trì và cập nhật trạng thái cho từng chiếc. |
| CSDL & Repository | `src/data/mongo-loan-repository.js`, `src/data/mongo-mappers.js`, `src/data/mongo-seed.js`, `src/data/sqlite-repository.js`, `src/data/schema.sql`, `src/data/migrations.js` | Cài đặt giao diện Repository thống nhất trên MongoDB (chạy thật) và SQLite (kiểm thử / migration cũ): hỗ trợ `storageLocation`, `isBorrowingPaused`, collection/bảng `unit_status_logs`, mở rộng `maintenance_records` (`ticketCode`, `startedAt`, `handledBy`, `resolutionNote`, `outcome`, partial unique index cho bảo trì chủ động). |

## 3. Hợp đồng HTTP API (Phân hệ Nam)

### Nhánh Đọc (CQRS Queries)

| Phương thức & Đường dẫn | Quyền | Mô tả |
| --- | --- | --- |
| `GET /api/catalog?q=&category=&unitStatus=&availability=&page=1&pageSize=4` | `student`, `staff`, `admin` | Tra cứu danh mục theo tên, mã loại hoặc mã từng chiếc; lọc nhóm, tình trạng chiếc, khả dụng và phân trang kèm `summary`. |
| `GET /api/catalog/:id` | `student`, `staff`, `admin` | Chi tiết loại thiết bị cùng toàn bộ danh sách thiết bị vật lý và tổng hợp 5 trạng thái. |
| `GET /api/units/:codeOrId/history` | `staff`, `admin` | Chi tiết và dòng thời gian lịch sử từng chiếc (lượt mượn, lần ghi nhận hỏng, phiếu bảo trì, cập nhật kho). |
| `GET /api/maintenance?status=&q=` | `staff`, `admin` | Danh sách thiết bị hỏng do Bảo ghi nhận và các phiếu bảo trì (`all`, `open`, `pending`, `in_progress`, `resolved`). |
| `GET /api/maintenance/:id` | `staff`, `admin` | Chi tiết một phiếu bảo trì. |

### Nhánh Ghi (CQRS Commands — Thủ kho)

| Phương thức & Đường dẫn | Payload chính | Kết quả |
| --- | --- | --- |
| `POST /api/catalog` | `{ id?, name, category, description, photo, storageLocation, initialUnits? }` | `201`, thêm loại thiết bị và sinh sẵn thiết bị vật lý khởi tạo nếu có. |
| `PATCH /api/catalog/:id` | `{ name?, category?, description?, photo?, storageLocation? }` | `200`, cập nhật thông tin loại thiết bị. |
| `POST /api/catalog/:id/borrowing-status` | `{ paused: boolean }` | `200`, tạm ngừng hoặc mở lại cho mượn (khi tạm ngừng, `LoanService` chặn tạo/duyệt phiếu mới với `409`). |
| `POST /api/catalog/:id/units` | `{ code?, status?, conditionNote? }` | `201`, thêm chiếc vật lý với mã duy nhất và đồng bộ số lượng. |
| `PATCH /api/units/:codeOrId` | `{ status?, conditionNote? }` | `200`, cập nhật tình trạng riêng và chuyển trạng thái hợp lệ trong 5 trạng thái. |
| `POST /api/maintenance` | `{ unitCode, issueType, description, resolutionNote? }` | `201`, lập phiếu bảo trì chủ động cho chiếc đang ở kho. |
| `POST /api/maintenance/:id/start` | `{ resolutionNote? }` | `200`, lập phiếu `BT-xxxx` từ thiết bị hỏng `pending` do Bảo ghi nhận. |
| `PATCH /api/maintenance/:id` | `{ resolutionNote }` | `200`, ghi/cập nhật nội dung xử lý bảo trì. |
| `POST /api/maintenance/:id/complete` | `{ resolutionNote, outcome: "returned_to_stock" \| "retired", conditionNote? }` | `200`, đóng phiếu bảo trì và đưa thiết bị về kho (`available`, tồn khả dụng tăng đúng `+1`) hoặc chuyển `retired`. |

## 4. Xác minh & Kiểm thử

Chạy toàn bộ bộ kiểm thử (bao gồm cả 11 test của Bảo và bộ test CQRS mới của Nam):

```powershell
npm.cmd test
```

Bộ test trong `test/nam-inventory.test.js` xác minh:
1. Thêm, sửa, tạm ngừng cho mượn danh mục và chặn tạo/duyệt phiếu khi loại thiết bị đang tạm ngừng.
2. Quản lý thiết bị vật lý với mã duy nhất, 5 trạng thái, tính tồn khả dụng động và nâng cấp migration từ dữ liệu số lượng cũ.
3. Tra cứu không dấu theo tên, mã loại, mã từng chiếc (`CAM-002`), lọc theo nhóm/tình trạng/khả dụng và phân trang.
4. **Tiêu chí nghiệm thu:** Trả hỏng `CAM-002` -> lập phiếu bảo trì -> ghi nội dung xử lý -> xác nhận đưa về kho làm tồn khả dụng của `TB-001` tăng đúng `+1` và `GET /api/units/CAM-002/history` ghi nhận đủ lượt mượn, lần ghi nhận hỏng và lần bảo trì tương ứng.
