// Pattern Facade: gom quy trình đăng nhập, đăng xuất và xác thực phiên
// (Repository tài khoản + Repository phiên + băm mật khẩu + kiểm tra State) sau một giao diện đơn giản.
import { AppError } from '../domain/errors.js';
import { newSessionToken, verifyPassword } from '../infrastructure/password-hasher.js';

export const SESSION_COOKIE = 'kho_session';

export class AuthFacade {
  #accounts;
  #sessions;
  #clock;
  #ttlMs;

  constructor(accounts, sessions, { clock = () => new Date(), ttlMinutes = 30 } = {}) {
    this.#accounts = accounts;
    this.#sessions = sessions;
    this.#clock = clock;
    this.#ttlMs = ttlMinutes * 60_000;
  }

  get ttlSeconds() { return Math.floor(this.#ttlMs / 1000); }

  async login(username, password) {
    if (!username || !password) throw new AppError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu.');
    const account = await this.#accounts.findByUsername(String(username).trim());
    const ok = account && (await verifyPassword(password, account.passwordHash));
    if (!ok) throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng.');
    if (!account.canLogin()) throw new AppError(403, 'Tài khoản đã bị khóa. Liên hệ quản trị viên.');

    const now = this.#clock();
    const session = {
      token: newSessionToken(),
      accountId: account.id,
      createdAt: now,
      expiresAt: new Date(now.getTime() + this.#ttlMs),
    };
    await this.#sessions.create(session);
    return { token: session.token, account: account.toPublic(), expiresAt: session.expiresAt };
  }

  async logout(token) {
    if (token) await this.#sessions.delete(token);
  }

  /** Trả về tài khoản ứng với phiên, hoặc ném lỗi 401/403. Gia hạn phiên trượt (sliding). */
  async authenticate(token) {
    if (!token) throw new AppError(401, 'Bạn chưa đăng nhập.');
    const session = await this.#sessions.find(token);
    const now = this.#clock();
    if (!session) throw new AppError(401, 'Phiên đăng nhập không tồn tại hoặc đã kết thúc.');
    if (new Date(session.expiresAt) <= now) {
      await this.#sessions.delete(token);
      throw new AppError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    const account = await this.#accounts.findById(session.accountId);
    if (!account) {
      await this.#sessions.delete(token);
      throw new AppError(401, 'Tài khoản không còn tồn tại.');
    }
    await this.#sessions.touch(token, new Date(now.getTime() + this.#ttlMs));
    return account;
  }
}
