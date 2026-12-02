import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { AccountService } from '../src/application/account-service.js';
import { AuthFacade } from '../src/application/auth-facade.js';
import { LoanService } from '../src/application/loan-service.js';
import {
  InMemoryAccountRepository,
  InMemoryAuditRepository,
  InMemorySessionRepository,
} from '../src/data/memory-account-repository.js';
import { SqliteRepository } from '../src/data/sqlite-repository.js';
import { Account } from '../src/domain/account.js';
import {
  AccountEvents,
  auditLogObserver,
  sessionRevocationObserver,
  userDirectorySyncObserver,
} from '../src/domain/account-events.js';
import { LoanEvents, notificationObserver } from '../src/domain/loan-events.js';
import { buildAuthChain } from '../src/presentation/auth-middleware.js';
import { createHttpHandler } from '../src/presentation/http.js';

async function createApp() {
  const dir = mkdtempSync(join(tmpdir(), 'kho-minh-'));
  let now = new Date('2026-12-02T09:00:00.000Z');
  const clock = () => new Date(now);
  const repository = new SqliteRepository(join(dir, 'db.sqlite'));
  const loanEvents = new LoanEvents();
  loanEvents.subscribe(notificationObserver(repository));

  const accountsRepo = new InMemoryAccountRepository();
  const sessions = new InMemorySessionRepository();
  const audit = new InMemoryAuditRepository();
  const accountEvents = new AccountEvents();
  accountEvents.subscribe(sessionRevocationObserver(sessions));
  accountEvents.subscribe(userDirectorySyncObserver(repository));
  accountEvents.subscribe(auditLogObserver(audit));

  const accounts = new AccountService(accountsRepo, accountEvents, clock);
  await accounts.seedDemo();
  const facade = new AuthFacade(accountsRepo, sessions, { clock, ttlMinutes: 30 });
  const handler = createHttpHandler(new LoanService(repository, loanEvents, clock), {
    facade, accounts, chain: buildAuthChain(facade, sessions),
  });

  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(path, { method = 'GET', body, cookie } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json(), setCookie: response.headers.get('set-cookie') };
  }

  async function login(username, password) {
    const result = await call('/api/auth/login', { method: 'POST', body: { username, password } });
    assert.equal(result.status, 200, result.body.message);
    return result.setCookie.split(';')[0];
  }

  return {
    call, login, audit, accountsRepo, sessions,
    advanceMinutes(m) { now = new Date(now.getTime() + m * 60_000); },
    async close() {
      await new Promise((resolve) => server.close(resolve));
      repository.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

describe('State: trạng thái tài khoản', () => {
  it('Active -> Locked -> Active và chặn chuyển trạng thái không hợp lệ', () => {
    const acc = Account.create({ id: 'x', username: 'abc', name: 'Test User', role: 'staff', passwordHash: 'h' });
    assert.equal(acc.status, 'active');
    assert.equal(acc.canLogin(), true);
    acc.lock();
    assert.equal(acc.status, 'locked');
    assert.equal(acc.canUseSession(), false);
    assert.throws(() => acc.lock(), { status: 409 });
    acc.unlock();
    assert.equal(acc.status, 'active');
    assert.throws(() => acc.unlock(), { status: 409 });
  });
});

describe('Facade + Chain: đăng nhập, phiên và phân quyền', () => {
  it('sai mật khẩu trả 401, chưa đăng nhập trả 401', async () => {
    const app = await createApp();
    try {
      const wrong = await app.call('/api/auth/login', { method: 'POST', body: { username: 'sv01', password: 'sai' } });
      assert.equal(wrong.status, 401);
      assert.equal(wrong.body.code, 'UNAUTHENTICATED');
      assert.equal((await app.call('/api/dashboard')).status, 401);
    } finally { await app.close(); }
  });

  it('nghiệm thu: API từ chối khi sinh viên gọi thao tác duyệt phiếu', async () => {
    const app = await createApp();
    try {
      const student = await app.login('sv01', 'student123');
      const created = await app.call('/api/loans', {
        method: 'POST', cookie: student,
        body: { items: [{ equipmentId: 'TB-001', quantity: 1 }], purpose: 'Quay phim bài tập nhóm' },
      });
      assert.equal(created.status, 201);
      const loanId = created.body.id;
      const approve = await app.call(`/api/loans/${loanId}/actions`, { method: 'POST', cookie: student, body: { action: 'approve' } });
      assert.equal(approve.status, 403);
      const staff = await app.login('thukho', 'staff123');
      assert.equal((await app.call('/api/accounts', { cookie: staff })).status, 403);
      assert.equal((await app.call('/api/accounts', { cookie: student })).status, 403);
    } finally { await app.close(); }
  });

  it('xem chi tiết và lịch sử phiếu theo quyền của phiên đăng nhập', async () => {
    const app = await createApp();
    try {
      const student = await app.login('sv01', 'student123');
      const otherStudent = await app.login('sv02', 'student123');
      const staff = await app.login('thukho', 'staff123');
      const admin = await app.login('admin', 'admin123');
      const path = '/api/loans/5';

      assert.equal((await app.call(path)).status, 401);
      assert.equal((await app.call(path, { cookie: otherStudent })).status, 404);
      const own = await app.call(path, { cookie: student });
      assert.equal(own.status, 200);
      assert.deepEqual(own.body.actions, ['cancel']);

      const approved = await app.call(`${path}/actions`, {
        method: 'POST', cookie: staff, body: { action: 'approve' },
      });
      assert.equal(approved.status, 200);
      for (const cookie of [student, staff, admin]) {
        const detail = await app.call(path, { cookie });
        assert.equal(detail.status, 200);
        assert.equal(detail.body.history[0].action, 'approve');
        assert.ok(detail.body.items[0].unitCode);
        if (cookie === admin) assert.deepEqual(detail.body.actions, []);
      }

      const cancel = await app.call(`${path}/actions`, {
        method: 'POST', cookie: admin, body: { action: 'cancel' },
      });
      assert.equal(cancel.status, 403);
    } finally { await app.close(); }
  });

  it('phiên hết hạn sau thời gian không hoạt động', async () => {
    const app = await createApp();
    try {
      const cookie = await app.login('sv01', 'student123');
      assert.equal((await app.call('/api/dashboard', { cookie })).status, 200);
      app.advanceMinutes(31);
      const expired = await app.call('/api/dashboard', { cookie });
      assert.equal(expired.status, 401);
      assert.match(expired.body.message, /hết hạn/);
    } finally { await app.close(); }
  });

  it('đăng xuất hủy phiên', async () => {
    const app = await createApp();
    try {
      const cookie = await app.login('sv01', 'student123');
      await app.call('/api/auth/logout', { method: 'POST', cookie });
      assert.equal((await app.call('/api/dashboard', { cookie })).status, 401);
    } finally { await app.close(); }
  });
});

describe('Observer + quản lý tài khoản', () => {
  it('nghiệm thu: khóa tài khoản khiến phiên đang mở mất quyền truy cập', async () => {
    const app = await createApp();
    try {
      const admin = await app.login('admin', 'admin123');
      const student = await app.login('sv01', 'student123');
      assert.equal((await app.call('/api/dashboard', { cookie: student })).status, 200);

      const locked = await app.call('/api/accounts/demo-student/lock', { method: 'POST', cookie: admin });
      assert.equal(locked.status, 200);
      assert.equal(locked.body.status, 'locked');
      assert.equal((await app.call('/api/dashboard', { cookie: student })).status, 401);

      const relogin = await app.call('/api/auth/login', { method: 'POST', body: { username: 'sv01', password: 'student123' } });
      assert.equal(relogin.status, 403);
      assert.ok(app.audit.entries.some((e) => e.type === 'account_locked' && e.accountId === 'demo-student'));

      await app.call('/api/accounts/demo-student/unlock', { method: 'POST', cookie: admin });
      await app.login('sv01', 'student123');
    } finally { await app.close(); }
  });

  it('Chain chặn tài khoản bị khóa kể cả khi phiên còn sót lại', async () => {
    const app = await createApp();
    try {
      const student = await app.login('sv01', 'student123');
      const acc = await app.accountsRepo.findById('demo-student');
      acc.lock();
      await app.accountsRepo.save(acc); // khóa trực tiếp, không qua Observer
      const result = await app.call('/api/dashboard', { cookie: student });
      assert.equal(result.status, 403);
    } finally { await app.close(); }
  });

  it('tạo, tìm theo tên / mã sinh viên và đổi vai trò', async () => {
    const app = await createApp();
    try {
      const admin = await app.login('admin', 'admin123');
      const created = await app.call('/api/accounts', {
        method: 'POST', cookie: admin,
        body: { username: 'sv03', name: 'Trần Bình', studentCode: 'SV003', role: 'student', password: 'matkhau1' },
      });
      assert.equal(created.status, 201);
      assert.equal(created.body.passwordHash, undefined);
      const dup = await app.call('/api/accounts', {
        method: 'POST', cookie: admin,
        body: { username: 'sv03', name: 'Khác', studentCode: 'SV009', role: 'student', password: 'matkhau1' },
      });
      assert.equal(dup.status, 409);

      const byCode = await app.call('/api/accounts?q=SV003', { cookie: admin });
      assert.deepEqual(byCode.body.map((a) => a.username), ['sv03']);
      const byName = await app.call(`/api/accounts?q=${encodeURIComponent('bình')}`, { cookie: admin });
      assert.equal(byName.body.length, 1);

      const studentCookie = await app.login('sv03', 'matkhau1');
      const changed = await app.call(`/api/accounts/${created.body.id}/role`, { method: 'POST', cookie: admin, body: { role: 'staff' } });
      assert.equal(changed.body.role, 'staff');
      // Observer thu hồi phiên cũ khi đổi vai trò
      assert.equal((await app.call('/api/dashboard', { cookie: studentCookie })).status, 401);
      assert.ok(app.audit.entries.some((e) => e.type === 'account_role_changed'));

      assert.equal((await app.call('/api/accounts/demo-admin/lock', { method: 'POST', cookie: admin })).status, 409);
    } finally { await app.close(); }
  });
});
