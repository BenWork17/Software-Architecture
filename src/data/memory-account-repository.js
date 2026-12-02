// Cài đặt Repository trong bộ nhớ, cùng interface với bản MongoDB. Dùng cho kiểm thử.
import { Account } from '../domain/account.js';

const clone = (account) => new Account({ ...account.toPublic(), passwordHash: account.passwordHash });

export class InMemoryAccountRepository {
  #items = new Map();
  async findById(id) { const a = this.#items.get(id); return a ? clone(a) : null; }
  async findByUsername(username) {
    const a = [...this.#items.values()].find((x) => x.username === String(username).toLowerCase());
    return a ? clone(a) : null;
  }
  async search(query = '') {
    const q = String(query).trim().toLowerCase();
    return [...this.#items.values()]
      .filter((a) => !q || [a.name, a.studentCode ?? '', a.username].some((v) => v.toLowerCase().includes(q)))
      .map(clone);
  }
  async existsUsernameOrCode(username, studentCode) {
    return [...this.#items.values()].some((a) => a.username === username || (studentCode && a.studentCode === studentCode));
  }
  async count() { return this.#items.size; }
  async save(account) { this.#items.set(account.id, clone(account)); return account; }
}

export class InMemorySessionRepository {
  #items = new Map();
  async create(session) { this.#items.set(session.token, { ...session }); return session; }
  async find(token) { const s = this.#items.get(token); return s ? { ...s } : null; }
  async touch(token, expiresAt) { const s = this.#items.get(token); if (s) s.expiresAt = expiresAt; }
  async delete(token) { this.#items.delete(token); }
  async deleteByAccount(accountId) {
    for (const [token, s] of this.#items) if (s.accountId === accountId) this.#items.delete(token);
  }
}

export class InMemoryAuditRepository {
  entries = [];
  async add(entry) { this.entries.push(entry); }
}
