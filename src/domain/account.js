import { AppError } from './errors.js';
import { ActiveState, accountStateFrom } from './account-state.js';

export const ROLES = Object.freeze({ STUDENT: 'student', STAFF: 'staff', ADMIN: 'admin' });
export const roleLabels = { student: 'Sinh viên', staff: 'Thủ kho', admin: 'Quản trị viên' };

export function assertRole(role) {
  if (!Object.values(ROLES).includes(role)) throw new AppError(400, 'Vai trò không hợp lệ.');
  return role;
}

/** Thực thể Tài khoản. Trạng thái được ủy quyền cho đối tượng State. */
export class Account {
  #state;

  constructor({ id, username, name, studentCode = null, role, passwordHash, status = 'active', createdAt, updatedAt }) {
    this.id = id;
    this.username = username;
    this.name = name;
    this.studentCode = studentCode;
    this.role = assertRole(role);
    this.passwordHash = passwordHash;
    this.#state = status instanceof Object ? status : accountStateFrom(status);
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  static create(props) {
    const username = String(props.username ?? '').trim().toLowerCase();
    const name = String(props.name ?? '').trim();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      throw new AppError(400, 'Tên đăng nhập gồm 3–32 ký tự chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.');
    }
    if (name.length < 2 || name.length > 80) throw new AppError(400, 'Họ tên cần từ 2 đến 80 ký tự.');
    const role = assertRole(props.role);
    const studentCode = props.studentCode ? String(props.studentCode).trim() : null;
    if (role === ROLES.STUDENT && !studentCode) throw new AppError(400, 'Sinh viên cần có mã sinh viên.');
    return new Account({ ...props, username, name, role, studentCode, status: new ActiveState() });
  }

  get status() { return this.#state.name; }
  canLogin() { return this.#state.canLogin(); }
  canUseSession() { return this.#state.canUseSession(); }

  lock() { this.#state = this.#state.lock(); }
  unlock() { this.#state = this.#state.unlock(); }

  changeRole(role) {
    assertRole(role);
    if (role === this.role) throw new AppError(409, 'Tài khoản đã có vai trò này.');
    const previous = this.role;
    this.role = role;
    return previous;
  }

  toPublic() {
    return {
      id: this.id,
      username: this.username,
      name: this.name,
      studentCode: this.studentCode,
      role: this.role,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
