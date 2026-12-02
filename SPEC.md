# Đặc tả hệ thống mượn và trả thiết bị

## 1. Mục tiêu

Kho Thiết Bị hỗ trợ sinh viên tra cứu thiết bị còn sẵn, gửi phiếu mượn và theo dõi hạn trả. Nhân viên phụ trách duyệt phiếu, xác nhận bàn giao và ghi nhận việc trả thiết bị. Bộ khung dùng một kho thiết bị của khoa và dữ liệu mẫu để trình diễn kiến trúc phân lớp.

## 2. Người dùng và phạm vi

| Vai trò | Thao tác |
| --- | --- |
| Sinh viên | Xem danh mục, lọc thiết bị, gửi yêu cầu, xem hoặc hủy phiếu đang chờ, đọc thông báo của mình |
| Nhân viên | Xem và lọc mọi phiếu, duyệt hoặc từ chối, hủy phiếu đã duyệt chưa bàn giao, xác nhận bàn giao và nhận trả, kiểm tra quá hạn |
| Quản trị viên | Xem tất cả phiếu và danh sách bảo trì, tạo và tìm tài khoản, khóa hoặc mở khóa, đổi vai trò |

Người dùng đăng nhập bằng tài khoản được lưu trong MongoDB. Hệ thống tạo sẵn tài khoản mẫu để trình diễn.

## 3. Quy trình và quy tắc

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Approved: Duyệt và giữ chỗ
    Pending --> Rejected: Từ chối
    Pending --> Cancelled: Người mượn hủy
    Approved --> Cancelled: Nhân viên hủy và giải phóng mã đã giữ
    Approved --> Borrowed: Bàn giao và tính hạn trả
    Borrowed --> Borrowed: Nhận trả một phần hoặc gia hạn
    Borrowed --> Returned: Nhận trả chiếc cuối
```

- Một phiếu có nhiều dòng. Mỗi dòng chọn một loại thiết bị và số lượng nguyên dương. Mỗi thiết bị vật lý có mã duy nhất, ví dụ `TB-001-001`.
- Phiếu chờ duyệt chưa giữ chỗ. Khi duyệt, hệ thống phân bổ mã thiết bị cho toàn bộ dòng trong cùng giao dịch SQLite. Nếu một dòng thiếu thiết bị, API trả lỗi kèm tên, mã loại, số lượng cần và số lượng còn. Giao dịch hoàn tác toàn bộ phiếu.
- Bàn giao giữ nguyên các mã đã cấp. Hủy phiếu đã duyệt giải phóng toàn bộ mã giữ chỗ. Khi nhận trả, từng chiếc đủ phụ kiện và hoạt động tốt trở về kho, chiếc hỏng hoặc thiếu phụ kiện chuyển sang bảo trì. Mã đã cấp vẫn hiển thị trong chi tiết phiếu.
- Hạn trả tính từ lúc bàn giao. Hạn ghi hình và âm thanh là 3 ngày. Hạn phụ kiện và lưu trữ là 7 ngày. Nếu phiếu có nhiều nhóm, dùng hạn ngắn nhất.
- Nhân viên phải nhập lý do khi từ chối. Mỗi thao tác thành công lưu người thực hiện, thời điểm, trạng thái trước và sau, cùng ghi chú nếu có.
- Phiếu đang mượn được đánh dấu quá hạn khi đã qua hạn trả. Nhân viên bấm kiểm tra quá hạn để tạo thông báo một lần cho mỗi phiếu. Giao diện hiển thị thời gian theo múi giờ Việt Nam.
- Chuyển trạng thái ngoài sơ đồ hoặc duyệt khi hết thiết bị trả lỗi xung đột. Gửi lại thao tác chuyển trạng thái không làm thay đổi tồn kho lần nữa.

## 4. Kiến trúc và design pattern

```mermaid
flowchart LR
    UI["Web UI"] --> HTTP["Presentation · HTTP API"]
    HTTP --> APP["Business Logic · LoanService"]
    APP --> STATE["State · quy tắc chuyển trạng thái"]
    APP --> POLICY["Strategy · chính sách hạn mượn"]
    APP --> EVENTS["Observer · sự kiện nghiệp vụ"]
    APP --> STORE["Data Access · SQLite repository"]
    EVENTS --> OBS["Observer · tạo thông báo"]
    OBS --> STORE
    STORE --> DB[("SQLite")]
```

| Pattern | Cách áp dụng |
| --- | --- |
| State | Mỗi trạng thái phiếu xác định các thao tác được phép và trạng thái đích. Dịch vụ thực hiện kiểm tra tồn và cập nhật theo thao tác hợp lệ. |
| Strategy | Chính sách hạn trả là hàm có thể thay thế theo nhóm thiết bị. Dịch vụ gọi chính sách tại thời điểm bàn giao. |
| Observer | Dịch vụ phát sự kiện duyệt, từ chối, bàn giao, trả, hủy phiếu đã duyệt và quá hạn. Observer ghi thông báo trong cùng giao dịch với thao tác nghiệp vụ. |

Controller xác thực phiên, kiểm tra vai trò và ánh xạ HTTP. Dịch vụ kiểm tra quyền, chuyển trạng thái và tính hạn trả. Repository thực hiện giao dịch trên phiếu, dòng phiếu, thiết bị vật lý, phân bổ, lịch sử và thông báo. Chỉ mục duy nhất trên phân bổ đang hoạt động ngăn cùng một mã thuộc hai phiếu. Dữ liệu từ bộ khung được nâng cấp khi khởi động.

## 5. API

| Phương thức và đường dẫn | Kết quả |
| --- | --- |
| `GET /api/dashboard` | Tài khoản đang đăng nhập, danh mục, phiếu theo vai trò và thông báo của tài khoản |
| `POST /api/loans` | Sinh viên gửi `{ items: [{ equipmentId, quantity }], purpose }`. API vẫn nhận `{ equipmentId, purpose }` cho phiếu một thiết bị. |
| `GET /api/loans/:id` | Chi tiết gồm `lines` yêu cầu, `items[].unitCode` được cấp, `actions` theo vai trò và `history`. |
| `POST /api/loans/:id/actions` | Nhận `{ action, note }`. Hỗ trợ `approve`, `reject`, `handover`, `return` và `cancel`. `reject` yêu cầu `note`. |
| `POST /api/loans/:id/handover`, `POST /api/loans/:id/returns` | Bàn giao hoặc nhận trả từng chiếc với kết quả kiểm tra. |
| `POST /api/loans/:id/extensions`, `POST /api/loans/:id/extensions/:extensionId/review` | Gửi và xử lý yêu cầu gia hạn. |
| `GET /api/maintenance` | Thủ kho và quản trị viên xem danh sách thiết bị chờ bảo trì. |
| `POST /api/loans/overdue-check` | Nhân viên tạo thông báo cho các phiếu đã quá hạn |
| `POST /api/notifications/read` | Đánh dấu đã đọc thông báo của tài khoản |

API dùng cookie phiên `kho_session` được cấp khi đăng nhập. [Đặc tả tài khoản và phân quyền](docs/MINH_TAI_KHOAN_PHAN_QUYEN.md)

Luồng bàn giao và nhận trả dùng `LoanService.handoverLoan(user, id, payload)` và `LoanService.returnLoanItems(user, id, payload)`. Dịch vụ kiểm tra State, lưu lịch sử và phát thông báo trong cùng giao dịch. Mảng `items` cung cấp mã thiết bị đã phân bổ và tiến độ nhận trả từng chiếc. [Đặc tả bàn giao, gia hạn và nhận trả](docs/BAO_BAN_GIAO_GIA_HAN_NHAN_TRA.md)

## 6. Giao diện

- Tên ứng dụng là Kho Thiết Bị. Các mục Tổng quan, Phiếu mượn và Thông báo hiện trên thanh điều hướng nổi và menu thu gọn dưới 800 px. Quản trị viên có thêm mục Tài khoản.
- Nền giấy kem `#FFFCED`, chữ nâu `#4B2D15`, nút nâu đất `#522B12`, trạng thái khả dụng xanh rêu `#325825`. Tiêu đề dùng Libre Baskerville và nội dung dùng Manrope.
- Tổng quan hiển thị số liệu theo vai trò và danh mục thiết bị. Người dùng tìm theo tên hoặc mã, lọc theo nhóm và mở phiếu yêu cầu trên từng thẻ.
- Sinh viên tạo phiếu nhiều dòng từ danh mục hoặc màn hình Phiếu mượn. Nhân viên lọc theo trạng thái, tìm theo người mượn, mã loại hoặc mã thiết bị vật lý. Chi tiết phiếu hiển thị từng dòng, các mã đã phân bổ, hạn trả và lịch sử xử lý.

## 7. Tiêu chí trình diễn

1. Sinh viên tạo phiếu có hai loại thiết bị và thấy đúng số lượng từng dòng trong phiếu đang chờ.
2. Nhân viên tìm và duyệt phiếu, kiểm tra các mã đã cấp rồi bàn giao và nhận trả. Tồn giảm khi duyệt và phục hồi khi nhận trả. Mỗi bước hiện trong lịch sử.
3. Sinh viên nhận thông báo sau khi chuyển trạng thái và đánh dấu đã đọc.
4. Sinh viên bị từ chối nếu gọi thao tác của nhân viên. Khi hai lượt duyệt tranh một chiếc cuối, chỉ một phiếu thành công. Phiếu còn lại vẫn chờ và tất cả dòng của phiếu đó đều chưa có mã được giữ.
5. Nhân viên kiểm tra quá hạn hai lần liên tiếp. Mỗi phiếu quá hạn nhận tối đa một thông báo.
6. Dữ liệu mượn trả còn nguyên sau khi khởi động lại.
7. Nhân viên từ chối phiếu với lý do và hủy được phiếu đã duyệt chưa bàn giao. Hủy phiếu đã duyệt khôi phục toàn bộ tồn đã giữ.
