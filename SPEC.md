# Đặc tả hệ thống mượn và trả thiết bị

## 1. Mục tiêu

Kho Thiết Bị hỗ trợ sinh viên tra cứu thiết bị còn sẵn, gửi phiếu mượn và theo dõi hạn trả. Nhân viên phụ trách duyệt phiếu, xác nhận bàn giao và ghi nhận việc trả thiết bị. Bộ khung dùng một kho thiết bị của khoa và dữ liệu mẫu để trình diễn kiến trúc phân lớp.

## 2. Người dùng và phạm vi

| Vai trò | Thao tác |
| --- | --- |
| Sinh viên | Xem danh mục, lọc thiết bị, gửi yêu cầu, xem hoặc hủy phiếu đang chờ, đọc thông báo của mình |
| Nhân viên | Xem mọi phiếu, duyệt hoặc từ chối, xác nhận bàn giao và nhận trả, kiểm tra phiếu quá hạn |

Bản đồ án dùng tài khoản mẫu và nút chuyển vai trò để trình diễn. Đăng nhập thật, quản trị danh mục, trả từng phần và gửi email nằm ngoài phạm vi bộ khung.

## 3. Quy trình và quy tắc

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Approved: Duyệt và giữ chỗ
    Pending --> Rejected: Từ chối
    Pending --> Cancelled: Người mượn hủy
    Approved --> Borrowed: Bàn giao và tính hạn trả
    Borrowed --> Returned: Nhận trả và giải phóng thiết bị
```

- Một phiếu mượn một đơn vị thiết bị. Mỗi thiết bị trong danh mục có thể có nhiều đơn vị.
- Phiếu chờ duyệt chưa giữ chỗ. Khi duyệt, hệ thống kiểm tra tồn khả dụng và giữ một đơn vị trong cùng giao dịch SQLite. Bàn giao giữ nguyên số đơn vị đã giữ. Nhận trả giải phóng một đơn vị.
- Hạn trả tính từ thời điểm xác nhận bàn giao, theo chính sách của loại thiết bị. Thiết bị ghi hình và âm thanh hạn 3 ngày. Phụ kiện và thiết bị lưu trữ hạn 7 ngày.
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
| Observer | Dịch vụ phát sự kiện duyệt, từ chối, bàn giao, trả và quá hạn. Observer ghi thông báo trong cùng giao dịch với thao tác nghiệp vụ. |

Mỗi lớp có một trách nhiệm. Controller xác định tài khoản mẫu và ánh xạ HTTP. Dịch vụ xác định quyền, chuyển trạng thái và tính hạn trả. Repository thực hiện truy vấn và giao dịch. Dữ liệu gồm bảng người dùng, thiết bị, phiếu mượn và thông báo.

## 5. API

| Phương thức và đường dẫn | Kết quả |
| --- | --- |
| `GET /api/dashboard` | Tài khoản mẫu hiện tại, danh mục, phiếu theo vai trò và thông báo của tài khoản |
| `POST /api/loans` | Sinh viên gửi yêu cầu với `equipmentId` và `purpose` |
| `POST /api/loans/:id/actions` | Thực hiện `approve`, `reject`, `handover`, `return` hoặc `cancel` |
| `POST /api/loans/overdue-check` | Nhân viên tạo thông báo cho các phiếu đã quá hạn |
| `POST /api/notifications/read` | Đánh dấu đã đọc thông báo của tài khoản |

Giao diện gửi `X-Demo-Role` với giá trị `student` hoặc `staff`. API mặc định truy cập vai trò sinh viên.

## 6. Giao diện

- Tên ứng dụng là Kho Thiết Bị. Ba mục chính gồm Tổng quan, Phiếu mượn và Thông báo, qua thanh điều hướng nổi và menu thu gọn dưới 800 px.
- Nền giấy kem `#FFFCED`, chữ nâu `#4B2D15`, nút nâu đất `#522B12`, trạng thái khả dụng xanh rêu `#325825`. Tiêu đề dùng Libre Baskerville và nội dung dùng Manrope.
- Tổng quan hiển thị số liệu theo vai trò và danh mục thiết bị. Người dùng tìm theo tên hoặc mã, lọc theo nhóm và mở phiếu yêu cầu trên từng thẻ.
- Phiếu mượn hiển thị trạng thái, mục đích, thời điểm tạo, hạn trả khi đã bàn giao và các hành động phù hợp. Thông báo hiển thị kết quả thao tác và nhắc quá hạn.

## 7. Tiêu chí trình diễn

1. Sinh viên lọc danh mục, gửi yêu cầu và thấy phiếu đang chờ.
2. Nhân viên duyệt phiếu, bàn giao rồi nhận trả. Tồn khả dụng giảm khi duyệt và phục hồi khi nhận trả.
3. Sinh viên nhận thông báo sau khi chuyển trạng thái và đánh dấu đã đọc.
4. Sinh viên bị từ chối nếu gọi thao tác của nhân viên. Nếu hai phiếu cạnh tranh thiết bị cuối cùng, chỉ một phiếu được duyệt.
5. Nhân viên kiểm tra quá hạn hai lần liên tiếp. Mỗi phiếu quá hạn nhận tối đa một thông báo.
6. Dữ liệu mượn trả còn nguyên sau khi khởi động lại.
