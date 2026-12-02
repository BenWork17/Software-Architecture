# Minh — Tài khoản, phân quyền và tích hợp

## Cài đặt

```bash
npm install
cp .env.example .env   # điền MONGODB_URI (mật khẩu Atlas)
npm start              # http://127.0.0.1:4173
npm test
```

Lần chạy đầu, server tạo tài khoản demo trên MongoDB (collection `accounts`):

| Tên đăng nhập | Mật khẩu | Vai trò |
| --- | --- | --- |
| `sv01` / `sv02` | `student123` | Sinh viên |
| `thukho` | `staff123` | Thủ kho |
| `admin` | `admin123` | Quản trị viên |

## Dữ liệu

- **MongoDB** (nguồn chính cho tài khoản): `accounts`, `sessions` (TTL index tự xóa phiên hết hạn), `account_audit`.
- **SQLite** (phần nghiệp vụ phiếu của các bạn khác) giữ bảng `users` làm bản sao danh tính (id, tên, vai trò) để khóa ngoại và lịch sử phiếu vẫn hiển thị người mượn kể cả khi tài khoản bị khóa. Bảng này được đồng bộ bằng Observer.

## Design pattern

| Pattern | File | Vai trò |
| --- | --- | --- |
| Repository | `src/data/mongo-account-repository.js`, `src/data/memory-account-repository.js` | Tách thao tác MongoDB khỏi nghiệp vụ; bản in-memory cùng interface dùng cho test |
| Chain of Responsibility | `src/presentation/auth-middleware.js` | `SessionAuthentication → AccountState → Permission` |
| State | `src/domain/account-state.js`, `src/domain/account.js` | `ActiveState` / `LockedState` quyết định đăng nhập, dùng phiên, khóa/mở khóa |
| Facade | `src/application/auth-facade.js` | `login / logout / authenticate` gom Repository + băm mật khẩu (scrypt) + phiên |
| Observer | `src/domain/account-events.js` | Khi khóa/đổi vai trò: thu hồi phiên, đồng bộ SQLite, ghi audit log |

## API

| Phương thức | Đường dẫn | Quyền |
| --- | --- | --- |
| POST | `/api/auth/login` `{username, password}` | Công khai (đặt cookie HttpOnly `kho_session`) |
| POST | `/api/auth/logout` | Công khai |
| GET | `/api/auth/me` | Đã đăng nhập |
| GET | `/api/accounts?q=` | Admin — tìm theo tên, mã SV, username |
| POST | `/api/accounts` | Admin — tạo tài khoản |
| POST | `/api/accounts/:id/role` `{role}` | Admin |
| POST | `/api/accounts/:id/lock` · `/unlock` | Admin |

Phân quyền API loan nằm trong bảng `permissionRules`. Lỗi trả về cấu trúc thống nhất `{ message, status, code }`.
Phiên hết hạn sau `SESSION_TTL_MINUTES` phút không hoạt động (mặc định 30).

Quản trị viên xem dashboard / phiếu / bảo trì toàn hệ thống ở chế độ chỉ đọc.
Nếu gọi `createHttpHandler(service)` mà không truyền `auth`, server vẫn chạy chế độ demo (`X-Demo-Role`) để giữ tương thích với test cũ.
