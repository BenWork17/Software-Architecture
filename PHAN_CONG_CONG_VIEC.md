# Phân công đồ án Quản lý mượn và trả thiết bị

**Nhóm thực hiện:** Chương, Nam, Minh, Bảo và Vũ.

Nhóm mở rộng bộ khung thành hệ thống quản lý kho theo từng thiết bị vật lý, có tài khoản, phiếu mượn nhiều thiết bị, kiểm tra tình trạng khi trả và báo cáo. Dự án giữ kiến trúc phân lớp. Mỗi thành viên phụ trách giao diện, API và kiểm thử cho phần mình. [Đặc tả bộ khung](SPEC.md)

## Minh — Tài khoản, phân quyền và tích hợp

- [ ] **Đăng nhập và đăng xuất.** Kiểm tra mật khẩu đã băm, tạo phiên đăng nhập phía máy chủ và xử lý khi phiên hết hạn. Chuyển các API hiện tại sang lấy danh tính từ phiên đăng nhập.
- [ ] **Phân quyền ba vai trò.** Sinh viên xem và thao tác trên phiếu của mình. Thủ kho quản lý thiết bị và xử lý mượn trả. Quản trị viên quản lý tài khoản và xem báo cáo toàn hệ thống.
- [ ] **Quản lý tài khoản.** Tạo tài khoản, tìm theo tên hoặc mã sinh viên, đổi vai trò, khóa và mở khóa. Tài khoản bị khóa mất quyền sử dụng phiên hiện tại và vẫn xuất hiện trong lịch sử phiếu.
- [ ] **Làm giao diện tài khoản.** Hoàn thành màn hình đăng nhập, menu tài khoản và phản hồi khi sai mật khẩu hoặc hết phiên.
- [ ] **Chuẩn hóa phần dùng chung.** Thống nhất cấu trúc phản hồi API, cách kiểm tra quyền, cách cập nhật lược đồ SQLite và bộ dữ liệu demo cho ba vai trò.
- [ ] **Tích hợp bản nộp.** Chuẩn bị hướng dẫn cài đặt và dữ liệu mẫu. Kiểm tra cả trường hợp chạy trên kho mới và nâng cấp kho từ bộ khung.

**Tiêu chí nghiệm thu.** API từ chối khi sinh viên gọi thao tác duyệt phiếu. Khóa tài khoản khiến phiên đang mở mất quyền truy cập.

## Nam — Danh mục, tồn kho và bảo trì

- [ ] **Quản lý danh mục.** Thêm, sửa và tạm ngừng cho mượn theo loại thiết bị. Mỗi loại có mã, tên, nhóm, mô tả, ảnh và vị trí lưu kho.
- [ ] **Quản lý từng thiết bị vật lý.** Gán mã duy nhất và ghi tình trạng riêng cho từng chiếc. Ví dụ, loại Máy ảnh Sony A6400 có ba chiếc mang mã `CAM-001`, `CAM-002` và `CAM-003`.
- [ ] **Quản lý trạng thái thiết bị.** Hỗ trợ các trạng thái có sẵn, đang giữ chỗ, đang cho mượn, đang bảo trì và ngừng sử dụng. Tính tồn khả dụng từ các thiết bị vật lý. Chuyển dữ liệu số lượng hiện tại sang mã từng chiếc khi nâng cấp.
- [ ] **Nâng cấp màn hình tra cứu.** Tìm theo tên, mã loại hoặc mã từng chiếc. Lọc theo nhóm, tình trạng và khả dụng. Phân trang danh sách dài.
- [ ] **Quản lý bảo trì.** Xem thiết bị hỏng do Bảo ghi nhận, lập phiếu bảo trì, ghi nội dung xử lý và xác nhận đưa thiết bị về kho.
- [ ] **Hiển thị lịch sử từng chiếc.** Từ trang chi tiết của một mã thiết bị, thủ kho xem được lượt mượn, lần ghi nhận hỏng và lần bảo trì tương ứng.

**Tiêu chí nghiệm thu.** Đưa một chiếc đang bảo trì về kho làm tồn khả dụng tăng đúng một chiếc. Lịch sử của chiếc đó ghi nhận lần bảo trì.

## Chương — Yêu cầu mượn, duyệt phiếu và giữ chỗ

- [ ] **Tạo phiếu mượn nhiều thiết bị.** Sinh viên chọn loại, số lượng và nhập mục đích. Phiếu hiển thị từng dòng thiết bị để sinh viên kiểm tra trước khi gửi.
- [ ] **Làm màn hình xử lý phiếu.** Thủ kho lọc theo trạng thái, tìm theo người mượn hoặc mã thiết bị và mở chi tiết từng phiếu.
- [ ] **Duyệt và phân bổ thiết bị.** Gán đúng số lượng mã thiết bị vật lý cho từng dòng và giữ chỗ trong cùng giao dịch SQLite. Nếu một dòng thiếu thiết bị, trả lỗi nêu rõ dòng đó và giữ nguyên toàn bộ phiếu.
- [ ] **Từ chối và hủy phiếu.** Thủ kho nhập lý do khi từ chối. Sinh viên hủy được phiếu đang chờ duyệt. Thủ kho có thể hủy phiếu đã duyệt, chưa bàn giao và giải phóng toàn bộ thiết bị giữ chỗ.
- [ ] **Mở rộng pattern State.** Quản lý các chuyển trạng thái từ chờ duyệt đến hoàn tất. Thống nhất cách gọi thao tác chuyển trạng thái với Bảo cho luồng bàn giao và nhận trả.
- [ ] **Ghi lịch sử xử lý.** Lưu người thao tác, thời điểm, trạng thái trước và sau, lý do hoặc ghi chú. Hiển thị lịch sử trên trang chi tiết phiếu.

**Tiêu chí nghiệm thu.** Khi hai nhân viên duyệt hai phiếu cùng tranh một chiếc cuối, chỉ một phiếu được duyệt. Chiếc đó thuộc phiếu đã duyệt và phiếu còn lại vẫn chờ.

## Bảo — Bàn giao, gia hạn và nhận trả

- [ ] **Xác nhận bàn giao.** Hiển thị các mã thiết bị đã giữ. Thủ kho kiểm tra phụ kiện và ghi tình trạng trước khi giao. Sau xác nhận, phiếu chuyển sang đang mượn.
- [ ] **Tính hạn trả bằng Strategy.** Áp dụng hạn 3 ngày cho thiết bị ghi hình và âm thanh, 7 ngày cho phụ kiện và lưu trữ. Với phiếu có nhiều nhóm, lấy hạn ngắn nhất trong các thiết bị trên phiếu, tính từ lúc bàn giao.
- [ ] **Xử lý yêu cầu gia hạn.** Sinh viên gửi lý do trước hạn. Thủ kho duyệt hoặc từ chối. Quy tắc đề xuất là mỗi phiếu được gia hạn tối đa một lần.
- [ ] **Nhận trả theo từng thiết bị.** Thủ kho xác nhận mã chiếc đã nhận, phụ kiện đủ hay thiếu và tình trạng khi trả. Phiếu hoàn tất khi mọi chiếc trên phiếu đã được xử lý.
- [ ] **Xử lý thiết bị hỏng hoặc thiếu phụ kiện.** Chiếc trả đủ và hoạt động tốt trở về trạng thái có sẵn. Chiếc hỏng hoặc thiếu phụ kiện chuyển sang bảo trì để Nam tiếp tục xử lý.
- [ ] **Cập nhật màn hình theo dõi hạn trả.** Hiển thị hạn hiện tại, kết quả gia hạn và nhãn quá hạn cho phiếu còn thiết bị chưa trả.

**Tiêu chí nghiệm thu.** Với phiếu mượn hai chiếc, trả trước một chiếc tốt làm tồn khả dụng tăng một. Trả chiếc còn lại trong tình trạng hỏng làm phiếu hoàn tất và đưa chiếc hỏng vào danh sách bảo trì.

## Vũ — Thông báo, báo cáo và giao diện dùng chung

- [ ] **Mở rộng Observer.** Tạo thông báo khi phiếu được duyệt, bị từ chối, đã bàn giao, có kết quả gia hạn, nhận trả hoặc quá hạn. Từ thông báo, người dùng mở được phiếu tương ứng.
- [ ] **Tự động nhắc hạn.** Nhắc trước hạn 24 giờ và khi quá hạn. Lưu dấu từng loại nhắc để chạy kiểm tra nhiều lần chỉ gửi một lần cho cùng phiếu và cùng hạn trả.
- [ ] **Hoàn thiện hộp thông báo.** Hiển thị số chưa đọc, lọc thông báo chưa đọc, đánh dấu từng mục hoặc tất cả là đã đọc.
- [ ] **Làm dashboard theo vai trò.** Sinh viên thấy thiết bị đang mượn và hạn sắp tới. Thủ kho thấy số phiếu cần duyệt, số phiếu quá hạn và thiết bị đang bảo trì.
- [ ] **Làm báo cáo.** Lọc theo khoảng thời gian và nhóm thiết bị. Thống kê lượt mượn, thiết bị được mượn nhiều và số phiếu quá hạn. Xuất kết quả theo bộ lọc ra CSV.
- [ ] **Chuẩn hóa giao diện dùng chung.** Xây dựng nút, bảng, bộ lọc, badge trạng thái, thông báo lỗi và bố cục mobile theo design system hiện tại để các thành viên dùng trong màn hình của mình.

**Tiêu chí nghiệm thu.** Chạy kiểm tra quá hạn hai lần liên tiếp chỉ tạo một thông báo. Báo cáo trên màn hình và tệp CSV áp dụng cùng bộ lọc và cho cùng số liệu.

## Tiến độ tham khảo trong 4 tuần

| Tuần | Kết quả cần đạt |
| --- | --- |
| 1 | Minh chốt phân quyền và hợp đồng API. Nam chốt mã thiết bị vật lý. Chương chốt cấu trúc phiếu. Bảo chốt quy tắc trả và gia hạn. Vũ chốt sự kiện thông báo và thành phần giao diện dùng chung. |
| 2 | Hoàn thành đăng nhập, quản lý danh mục và tích hợp luồng tạo phiếu nhiều thiết bị, duyệt phiếu và giữ đúng từng chiếc. |
| 3 | Tích hợp bàn giao, gia hạn, trả từng chiếc, bảo trì và thông báo. Kiểm tra tồn kho sau mỗi thao tác. |
| 4 | Hoàn thiện báo cáo, kiểm tra phân quyền và hai lượt duyệt đồng thời, sửa lỗi mobile và chuẩn bị dữ liệu trình diễn. |

## Kịch bản trình diễn chung

1. Thủ kho nhập hai máy ảnh có mã riêng vào kho.
2. Sinh viên đăng nhập và gửi một phiếu mượn cả hai chiếc.
3. Thủ kho duyệt, bàn giao và nhận trả lần lượt.
4. Một chiếc tốt trở về kho. Chiếc còn lại được ghi nhận hỏng và chuyển sang bảo trì.
5. Sinh viên xem thông báo. Quản trị viên xem số liệu mượn trong báo cáo.
