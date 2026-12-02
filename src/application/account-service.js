import { randomUUID } from 'node:crypto';
import { AppError } from '../domain/errors.js';
import { Account, ROLES } from '../domain/account.js';
import { AccountEventTypes } from '../domain/account-events.js';
import { hashPassword } from '../infrastructure/password-hasher.js';

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
    throw new AppError(400, 'Mật khẩu cần từ 6 đến 72 ký tự.');
  }
}

/** Nghiệp vụ quản lý tài khoản (dành cho quản trị viên). Chỉ phụ thuộc vào Repository và AccountEvents. */
export class AccountService {
  #accounts;
  #events;
  #clock;

  constructor(accounts, events, clock = () => new Date()) {
    this.#accounts = accounts;
    this.#events = events;
    this.#clock = clock;
  }

  async search(query) {
    return (await this.#accounts.search(query)).map((a) => a.toPublic());
  }

  async create(actor, input, { id = `acc-${randomUUID()}` } = {}) {
    validatePassword(input?.password);
    const now = this.#clock().toISOString();
    const account = Account.create({
      ...input,
      id,
      passwordHash: await hashPassword(input.password),
      createdAt: now,
      updatedAt: now,
    });
    if (await this.#accounts.existsUsernameOrCode(account.username, account.studentCode)) {
      throw new AppError(409, 'Tên đăng nhập hoặc mã sinh viên đã tồn tại.');
    }
    await this.#accounts.save(account);
    await this.#events.publish({ type: AccountEventTypes.CREATED, account, actor, occurredAt: now });
    return account.toPublic();
  }

  async #load(id) {
    const account = await this.#accounts.findById(id);
    if (!account) throw new AppError(404, 'Không tìm thấy tài khoản.');
    return account;
  }

  async changeRole(actor, id, role) {
    if (actor.id === id) throw new AppError(409, 'Không thể tự đổi vai trò của chính mình.');
    const account = await this.#load(id);
    const previous = account.changeRole(role);
    account.updatedAt = this.#clock().toISOString();
    await this.#accounts.save(account);
    await this.#events.publish({
      type: AccountEventTypes.ROLE_CHANGED, account, actor, occurredAt: account.updatedAt, detail: { from: previous, to: role },
    });
    return account.toPublic();
  }

  async lock(actor, id) {
    if (actor.id === id) throw new AppError(409, 'Không thể tự khóa tài khoản của chính mình.');
    const account = await this.#load(id);
    account.lock();
    account.updatedAt = this.#clock().toISOString();
    await this.#accounts.save(account);
    await this.#events.publish({ type: AccountEventTypes.LOCKED, account, actor, occurredAt: account.updatedAt });
    return account.toPublic();
  }

  async unlock(actor, id) {
    const account = await this.#load(id);
    account.unlock();
    account.updatedAt = this.#clock().toISOString();
    await this.#accounts.save(account);
    await this.#events.publish({ type: AccountEventTypes.UNLOCKED, account, actor, occurredAt: account.updatedAt });
    return account.toPublic();
  }

  /** Dữ liệu demo cho ba vai trò. id trùng với users trong SQLite để giữ lịch sử phiếu. */
  async seedDemo() {
    const system = { id: 'system' };
    const demo = [
      ['demo-student', { username: 'sv01', name: 'Minh Anh', studentCode: 'SV001', role: ROLES.STUDENT, password: 'student123' }],
      ['sample-student', { username: 'sv02', name: 'Hoàng Nam', studentCode: 'SV002', role: ROLES.STUDENT, password: 'student123' }],
      ['demo-staff', { username: 'thukho', name: 'Thanh Hà', role: ROLES.STAFF, password: 'staff123' }],
      ['demo-admin', { username: 'admin', name: 'Quản Trị', role: ROLES.ADMIN, password: 'admin123' }],
    ];
    let created = 0;
    for (const [id, input] of demo) {
      if (await this.#accounts.findById(id)) continue;
      await this.create(system, input, { id });
      created += 1;
    }
    return created > 0;
  }
}
