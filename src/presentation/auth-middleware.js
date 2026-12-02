// Pattern Chain of Responsibility: chuỗi middleware xác thực và phân quyền.
// Mỗi mắt xích xử lý một mối quan tâm rồi chuyển tiếp, hoặc chặn yêu cầu bằng AppError.
//   SessionAuthenticationHandler -> AccountStateHandler -> PermissionHandler
import { AppError } from '../domain/errors.js';
import { ROLES } from '../domain/account.js';
import { SESSION_COOKIE } from '../application/auth-facade.js';

export function readCookie(request, name) {
  const header = request.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export class AuthHandler {
  #next = null;
  setNext(handler) { this.#next = handler; return handler; }
  async handle(context) { return this.#next ? this.#next.handle(context) : context; }
}

/** 1. Lấy token từ cookie, nhờ Facade xác thực phiên, gắn tài khoản vào context. */
export class SessionAuthenticationHandler extends AuthHandler {
  #auth;
  constructor(auth) { super(); this.#auth = auth; }
  async handle(context) {
    context.token = readCookie(context.request, SESSION_COOKIE);
    context.account = await this.#auth.authenticate(context.token);
    return super.handle(context);
  }
}

/** 2. Tài khoản bị khóa (State = Locked) mất quyền dùng phiên hiện tại. */
export class AccountStateHandler extends AuthHandler {
  #sessions;
  constructor(sessions) { super(); this.#sessions = sessions; }
  async handle(context) {
    if (!context.account.canUseSession()) {
      await this.#sessions.deleteByAccount(context.account.id);
      throw new AppError(403, 'Tài khoản đã bị khóa. Phiên đăng nhập đã bị thu hồi.');
    }
    return super.handle(context);
  }
}

const { STUDENT, STAFF, ADMIN } = ROLES;
const loanActionRoles = { approve: [STAFF], reject: [STAFF], handover: [STAFF], return: [STAFF], cancel: [STUDENT, STAFF] };

/** Bảng phân quyền ba vai trò. Quy tắc nào khớp đầu tiên sẽ được áp dụng; không khớp => từ chối. */
export const permissionRules = [
  { method: 'GET', path: /^\/api\/auth\/me$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'GET', path: /^\/api\/dashboard$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'GET', path: /^\/api\/notifications$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'POST', path: /^\/api\/notifications\/read$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'POST', path: /^\/api\/notifications\/\d+\/read$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'POST', path: /^\/api\/loans$/, roles: [STUDENT] },
  { method: 'GET', path: /^\/api\/loans\/\d+$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'POST', path: /^\/api\/loans\/overdue-check$/, roles: [STAFF] },
  { method: 'POST', path: /^\/api\/loans\/reminders\/check$/, roles: [STAFF, ADMIN] },
  { method: 'GET', path: /^\/api\/reports$/, roles: [STAFF, ADMIN] },
  { method: 'GET', path: /^\/api\/reports\/export\.csv$/, roles: [STAFF, ADMIN] },
  // --- Phân hệ Danh mục, tồn kho và bảo trì (Nam — CQRS) ---
  { method: 'GET', path: /^\/api\/catalog$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'GET', path: /^\/api\/catalog\/[^/]+$/, roles: [STUDENT, STAFF, ADMIN] },
  { method: 'POST', path: /^\/api\/catalog$/, roles: [STAFF] },
  { method: 'PATCH', path: /^\/api\/catalog\/[^/]+$/, roles: [STAFF] },
  { method: 'PUT', path: /^\/api\/catalog\/[^/]+$/, roles: [STAFF] },
  { method: 'POST', path: /^\/api\/catalog\/[^/]+\/borrowing-status$/, roles: [STAFF] },
  { method: 'POST', path: /^\/api\/catalog\/[^/]+\/units$/, roles: [STAFF] },
  { method: 'GET', path: /^\/api\/units\/[^/]+\/history$/, roles: [STAFF, ADMIN] },
  { method: 'PATCH', path: /^\/api\/units\/[^/]+$/, roles: [STAFF] },
  { method: 'PUT', path: /^\/api\/units\/[^/]+$/, roles: [STAFF] },
  { method: 'GET', path: /^\/api\/maintenance$/, roles: [STAFF, ADMIN] },
  { method: 'GET', path: /^\/api\/maintenance\/\d+$/, roles: [STAFF, ADMIN] },
  { method: 'POST', path: /^\/api\/maintenance$/, roles: [STAFF] },
  { method: 'POST', path: /^\/api\/maintenance\/\d+\/start$/, roles: [STAFF] },
  { method: 'PATCH', path: /^\/api\/maintenance\/\d+$/, roles: [STAFF] },
  { method: 'PUT', path: /^\/api\/maintenance\/\d+$/, roles: [STAFF] },
  { method: 'POST', path: /^\/api\/maintenance\/\d+\/complete$/, roles: [STAFF] },
  {
    method: 'POST', path: /^\/api\/loans\/\d+\/actions$/,
    roles: (ctx) => loanActionRoles[ctx.body?.action] ?? [STAFF],
  },
  { method: 'POST', path: /^\/api\/loans\/\d+\/handover$/, roles: [STAFF] },
  { method: 'POST', path: /^\/api\/loans\/\d+\/returns$/, roles: [STAFF] },
  { method: 'POST', path: /^\/api\/loans\/\d+\/extensions$/, roles: [STUDENT] },
  { method: 'POST', path: /^\/api\/loans\/\d+\/extensions\/\d+\/review$/, roles: [STAFF] },
  { method: 'GET', path: /^\/api\/accounts$/, roles: [ADMIN] },
  { method: 'POST', path: /^\/api\/accounts(?:\/[^/]+\/(?:role|lock|unlock))?$/, roles: [ADMIN] },
];

/** 3. Kiểm tra vai trò có được phép gọi API này không. */
export class PermissionHandler extends AuthHandler {
  #rules;
  constructor(rules = permissionRules) { super(); this.#rules = rules; }
  async handle(context) {
    const rule = this.#rules.find((r) => r.method === context.method && r.path.test(context.pathname));
    const roles = typeof rule?.roles === 'function' ? rule.roles(context) : rule?.roles;
    if (!roles) throw new AppError(404, 'Không tìm thấy đường dẫn API.');
    if (!roles.includes(context.account.role)) {
      throw new AppError(403, 'Bạn không có quyền thực hiện thao tác này.');
    }
    return super.handle(context);
  }
}

export function buildAuthChain(auth, sessions) {
  const head = new SessionAuthenticationHandler(auth);
  head.setNext(new AccountStateHandler(sessions)).setNext(new PermissionHandler());
  return head;
}
