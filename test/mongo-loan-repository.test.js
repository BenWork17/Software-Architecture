import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { AccountService } from '../src/application/account-service.js';
import { AuthFacade } from '../src/application/auth-facade.js';
import { LoanService } from '../src/application/loan-service.js';
import {
  InMemoryAccountRepository,
  InMemoryAuditRepository,
  InMemorySessionRepository,
} from '../src/data/memory-account-repository.js';
import { connectMongo } from '../src/data/mongo-account-repository.js';
import { MongoLoanRepository } from '../src/data/mongo-loan-repository.js';
import {
  AccountEvents,
  auditLogObserver,
  sessionRevocationObserver,
  userDirectorySyncObserver,
} from '../src/domain/account-events.js';
import { LoanEvents, NotificationObserver } from '../src/domain/loan-events.js';
import { buildAuthChain } from '../src/presentation/auth-middleware.js';
import { createHttpHandler } from '../src/presentation/http.js';

/**
 * Harness MongoDB trong bộ nhớ hỗ trợ đủ truy vấn ($in, $ne, $lt, $set, $setOnInsert, $inc, $max),
 * unique + partialFilterExpression index và transaction snapshot/rollback
 * để kiểm thử toàn bộ MongoLoanRepository ngay cả khi không có mạng tới Atlas.
 */
function createFakeMongo() {
  const collections = new Map();
  let txLock = Promise.resolve();

  function matchesFilter(doc, filter = {}) {
    for (const [key, expected] of Object.entries(filter)) {
      const value = doc[key];
      if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
        if ('$in' in expected && !expected.$in.includes(value)) return false;
        if ('$ne' in expected && value === expected.$ne) return false;
        if ('$lt' in expected && !(value !== null && value !== undefined && value < expected.$lt)) return false;
        if ('$gte' in expected && !(value !== null && value !== undefined && value >= expected.$gte)) return false;
        if ('$lte' in expected && !(value !== null && value !== undefined && value <= expected.$lte)) return false;
      } else if (value !== expected) {
        return false;
      }
    }
    return true;
  }

  function compareDocs(a, b, spec) {
    for (const [field, dir] of Object.entries(spec)) {
      if (a[field] === b[field]) continue;
      if (a[field] === null || a[field] === undefined) return -1 * dir;
      if (b[field] === null || b[field] === undefined) return 1 * dir;
      return (a[field] < b[field] ? -1 : 1) * dir;
    }
    return 0;
  }

  function applyUpdate(doc, update, isInsert) {
    if (update.$set) Object.assign(doc, structuredClone(update.$set));
    if (isInsert && update.$setOnInsert) {
      for (const [k, v] of Object.entries(update.$setOnInsert)) {
        if (!(k in doc)) doc[k] = structuredClone(v);
      }
    }
    if (update.$inc) {
      for (const [k, delta] of Object.entries(update.$inc)) {
        doc[k] = (doc[k] ?? 0) + delta;
      }
    }
    if (update.$max) {
      for (const [k, val] of Object.entries(update.$max)) {
        if (doc[k] === undefined || val > doc[k]) doc[k] = val;
      }
    }
  }

  function getStore(name) {
    if (!collections.has(name)) collections.set(name, { docs: [], indexes: [] });
    return collections.get(name);
  }

  function checkUniqueIndexes(store, candidate, skipDoc = null) {
    for (const idx of store.indexes) {
      if (!idx.unique) continue;
      if (idx.partialFilterExpression && !matchesFilter(candidate, idx.partialFilterExpression)) continue;
      const keys = Object.keys(idx.spec);
      const conflict = store.docs.find((existing) => {
        if (existing === skipDoc) return false;
        if (idx.partialFilterExpression && !matchesFilter(existing, idx.partialFilterExpression)) return false;
        return keys.every((k) => existing[k] === candidate[k]);
      });
      if (conflict) {
        const err = new Error(`E11000 duplicate key error on ${keys.join(',')}`);
        err.code = 11000;
        throw err;
      }
    }
  }

  function makeCollection(name) {
    const store = getStore(name);
    return {
      async createIndex(spec, options = {}) {
        store.indexes.push({ spec, unique: Boolean(options.unique), partialFilterExpression: options.partialFilterExpression });
      },
      find(filter = {}) {
        let sortSpec = null;
        let limitCount = null;
        const cursor = {
          sort(spec) { sortSpec = spec; return cursor; },
          limit(n) { limitCount = n; return cursor; },
          async toArray() {
            let rows = store.docs.filter((doc) => matchesFilter(doc, filter)).map((doc) => structuredClone(doc));
            if (sortSpec) rows.sort((a, b) => compareDocs(a, b, sortSpec));
            if (limitCount != null) rows = rows.slice(0, limitCount);
            return rows;
          },
        };
        return cursor;
      },
      async findOne(filter = {}) {
        const found = store.docs.find((doc) => matchesFilter(doc, filter));
        return found ? structuredClone(found) : null;
      },
      async countDocuments(filter = {}) {
        return store.docs.filter((doc) => matchesFilter(doc, filter)).length;
      },
      async insertOne(doc) {
        const copy = structuredClone(doc);
        if (store.docs.some((existing) => existing._id === copy._id)) {
          const err = new Error('E11000 duplicate _id');
          err.code = 11000;
          throw err;
        }
        checkUniqueIndexes(store, copy);
        store.docs.push(copy);
        return { insertedId: copy._id };
      },
      async insertMany(docs) {
        for (const doc of docs) await this.insertOne(doc);
        return { insertedCount: docs.length };
      },
      async updateOne(filter, update, options = {}) {
        const target = store.docs.find((doc) => matchesFilter(doc, filter));
        if (!target) {
          if (!options.upsert) return { matchedCount: 0, modifiedCount: 0 };
          const created = {};
          for (const [k, v] of Object.entries(filter)) {
            if (!v || typeof v !== 'object') created[k] = structuredClone(v);
          }
          applyUpdate(created, update, true);
          checkUniqueIndexes(store, created);
          store.docs.push(created);
          return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
        }
        const clone = structuredClone(target);
        applyUpdate(clone, update, false);
        checkUniqueIndexes(store, clone, target);
        Object.keys(target).forEach((k) => delete target[k]);
        Object.assign(target, clone);
        return { matchedCount: 1, modifiedCount: 1 };
      },
      async updateMany(filter, update) {
        let count = 0;
        for (const target of store.docs) {
          if (!matchesFilter(target, filter)) continue;
          const clone = structuredClone(target);
          applyUpdate(clone, update, false);
          checkUniqueIndexes(store, clone, target);
          Object.keys(target).forEach((k) => delete target[k]);
          Object.assign(target, clone);
          count += 1;
        }
        return { matchedCount: count, modifiedCount: count };
      },
      async findOneAndUpdate(filter, update, options = {}) {
        const target = store.docs.find((doc) => matchesFilter(doc, filter));
        if (!target) {
          if (!options.upsert) return null;
          const created = {};
          for (const [k, v] of Object.entries(filter)) {
            if (!v || typeof v !== 'object') created[k] = structuredClone(v);
          }
          applyUpdate(created, update, true);
          checkUniqueIndexes(store, created);
          store.docs.push(created);
          return options.returnDocument === 'after' ? structuredClone(created) : null;
        }
        const before = structuredClone(target);
        const clone = structuredClone(target);
        applyUpdate(clone, update, false);
        checkUniqueIndexes(store, clone, target);
        Object.keys(target).forEach((k) => delete target[k]);
        Object.assign(target, clone);
        return options.returnDocument === 'after' ? structuredClone(target) : before;
      },
    };
  }

  const db = {
    async createCollection(name) { getStore(name); },
    collection(name) { return makeCollection(name); },
  };

  const client = {
    async withSession(fn) {
      const session = {
        async withTransaction(work) {
          const run = async () => {
            const snapshot = new Map();
            for (const [name, store] of collections.entries()) {
              if (name === 'counters') continue;
              snapshot.set(name, structuredClone(store.docs));
            }
            try {
              return await work();
            } catch (error) {
              for (const [name, docs] of snapshot.entries()) {
                collections.get(name).docs = docs;
              }
              throw error;
            }
          };
          const next = txLock.then(run, run);
          txLock = next.catch(() => {});
          return next;
        },
      };
      return fn(session);
    },
  };

  return { client, db };
}

async function createMongoTestApp(initialNow = '2026-12-02T09:00:00.000Z') {
  const { client, db } = createFakeMongo();
  let now = new Date(initialNow);
  const clock = () => new Date(now);

  const loansRepo = new MongoLoanRepository(client, db);
  await loansRepo.init();

  const accountsRepo = new InMemoryAccountRepository();
  const sessionsRepo = new InMemorySessionRepository();
  const auditRepo = new InMemoryAuditRepository();
  const accountEvents = new AccountEvents();
  accountEvents.subscribe(sessionRevocationObserver(sessionsRepo));
  accountEvents.subscribe(userDirectorySyncObserver(loansRepo));
  accountEvents.subscribe(auditLogObserver(auditRepo));

  // Đồng bộ tài khoản sang collection accounts trong Mongo giả lập để kiểm thử đọc trực tiếp accounts.
  accountEvents.subscribe(async (event) => {
    const a = event.account;
    await db.collection('accounts').updateOne(
      { _id: a.id },
      { $set: { username: a.username, name: a.name, role: a.role, status: a.status } },
      { upsert: true }
    );
  });

  const accounts = new AccountService(accountsRepo, accountEvents, clock);
  await accounts.seedDemo();
  await loansRepo.seedDemo();

  const loanEvents = new LoanEvents();
  loanEvents.subscribe(new NotificationObserver(loansRepo));
  const loanService = new LoanService(loansRepo, loanEvents, clock);

  const facade = new AuthFacade(accountsRepo, sessionsRepo, { clock, ttlMinutes: 30 });
  const handler = createHttpHandler(loanService, {
    facade,
    accounts,
    chain: buildAuthChain(facade, sessionsRepo),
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
    const res = await call('/api/auth/login', { method: 'POST', body: { username, password } });
    assert.equal(res.status, 200, res.body.message);
    return res.setCookie.split(';')[0];
  }

  return {
    base,
    db,
    loansRepo,
    loanService,
    call,
    login,
    setNow(iso) { now = new Date(iso); },
    close() { return new Promise((resolve) => server.close(resolve)); },
  };
}

describe('MongoLoanRepository: toàn bộ chức năng Bảo, Chương, Minh trên cấu trúc MongoDB', () => {
  it('seedDemo idempotent, đọc tên trực tiếp từ collection accounts (kể cả khi tài khoản bị khóa)', async () => {
    const app = await createMongoTestApp();
    try {
      // Gọi seedDemo lần 2 không ghi đè hay nhân đôi dữ liệu
      assert.equal(await app.loansRepo.seedDemo(), false);
      const equipment = await app.loansRepo.listEquipment();
      assert.equal(equipment.length, 4);
      assert.equal(equipment.find((e) => e.id === 'TB-001').available, 2);

      // Admin khóa tài khoản sv01 -> phiếu & lịch sử vẫn giữ tên "Minh Anh" từ collection accounts
      const admin = await app.login('admin', 'admin123');
      const lockRes = await app.call('/api/accounts/demo-student/lock', { method: 'POST', cookie: admin });
      assert.equal(lockRes.status, 200);

      const loan1 = await app.call('/api/loans/1', { cookie: admin });
      assert.equal(loan1.status, 200);
      assert.equal(loan1.body.borrowerName, 'Minh Anh');
      assert.ok(loan1.body.history.length >= 2);
    } finally {
      await app.close();
    }
  });

  it('nghiệm thu Bảo trên MongoDB: bàn giao đa nhóm (3 ngày) -> gia hạn -> trả 1 tốt (+1 tồn) & 1 hỏng (vào maintenance_records)', async () => {
    const app = await createMongoTestApp('2026-12-02T09:00:00.000Z');
    try {
      const student = await app.login('sv01', 'student123');
      const staff = await app.login('thukho', 'staff123');
      const admin = await app.login('admin', 'admin123');

      // 1. Bàn giao phiếu đa nhóm #3 (CAM-003 imaging + GMB-001 accessories) -> hạn 3 ngày
      const detail3 = await app.call('/api/loans/3', { cookie: staff });
      assert.deepEqual(detail3.body.items.map((i) => i.unitCode), ['CAM-003', 'GMB-001']);

      const handover3 = await app.call('/api/loans/3/handover', {
        method: 'POST',
        cookie: staff,
        body: {
          items: [
            { loanItemId: detail3.body.items[0].id, accessoriesOk: true, condition: 'good', note: 'Đủ pin, sạc.' },
            { loanItemId: detail3.body.items[1].id, accessoriesOk: true, condition: 'minor_wear', note: 'Trầy nhẹ tay cầm.' },
          ],
        },
      });
      assert.equal(handover3.status, 200);
      assert.equal(handover3.body.status, 'borrowed');
      assert.equal(handover3.body.dueAt, '2026-12-05T09:00:00.000Z');

      // 2. Sinh viên gửi gia hạn phiếu #1 -> thủ kho từ chối -> sinh viên gửi lại -> thủ kho duyệt (+3 ngày) -> chặn lần 2
      const before1 = (await app.call('/api/loans/1', { cookie: student })).body;
      const originalDue = before1.dueAt;

      const ext1 = await app.call('/api/loans/1/extensions', {
        method: 'POST',
        cookie: student,
        body: { reason: 'Cần quay bổ sung cảnh sáng.' },
      });
      assert.equal(ext1.status, 201);

      const rej1 = await app.call(`/api/loans/1/extensions/${ext1.body.summary.pendingExtension.id}/review`, {
        method: 'POST',
        cookie: staff,
        body: { decision: 'reject', reviewNote: 'Ghi rõ lịch quay.' },
      });
      assert.equal(rej1.status, 200);
      assert.equal(rej1.body.dueAt, originalDue);

      const ext2 = await app.call('/api/loans/1/extensions', {
        method: 'POST',
        cookie: student,
        body: { reason: 'Quay 8h sáng mai tại phòng lab.' },
      });
      assert.equal(ext2.status, 201);

      const app2 = await app.call(`/api/loans/1/extensions/${ext2.body.summary.pendingExtension.id}/review`, {
        method: 'POST',
        cookie: staff,
        body: { decision: 'approve', reviewNote: 'Đồng ý gia hạn.' },
      });
      assert.equal(app2.status, 200);
      assert.equal(app2.body.originalDueAt, originalDue);
      assert.equal(Date.parse(app2.body.dueAt) - Date.parse(originalDue), 3 * 86_400_000);

      const ext3 = await app.call('/api/loans/1/extensions', {
        method: 'POST',
        cookie: student,
        body: { reason: 'Xin lần nữa' },
      });
      assert.equal(ext3.status, 409);

      // 3. Tiêu chí nghiệm thu trả từng chiếc trên phiếu #1 (CAM-001 tốt, CAM-002 hỏng)
      const retGood = await app.call('/api/loans/1/returns', {
        method: 'POST',
        cookie: staff,
        body: {
          items: [{ unitCode: 'CAM-001', accessoriesStatus: 'complete', condition: 'good', note: 'Tốt' }],
        },
      });
      assert.equal(retGood.status, 200);
      assert.equal(retGood.body.status, 'borrowed');
      assert.equal(retGood.body.summary.returnedUnits, 1);
      assert.equal((await app.loansRepo.findEquipment('TB-001')).available, 3);

      // Trả trùng CAM-001 -> 409
      const dupRet = await app.call('/api/loans/1/returns', {
        method: 'POST',
        cookie: staff,
        body: { items: [{ unitCode: 'CAM-001', accessoriesStatus: 'complete', condition: 'good', note: '' }] },
      });
      assert.equal(dupRet.status, 409);

      // Trả CAM-002 hỏng -> phiếu hoàn tất, tồn không tăng, vào maintenance_records
      const retDamaged = await app.call('/api/loans/1/returns', {
        method: 'POST',
        cookie: staff,
        body: {
          items: [{ unitCode: 'CAM-002', accessoriesStatus: 'complete', condition: 'damaged', note: 'Kẹt màn trập' }],
        },
      });
      assert.equal(retDamaged.status, 200);
      assert.equal(retDamaged.body.status, 'returned');
      assert.equal((await app.loansRepo.findEquipment('TB-001')).available, 3);
      assert.equal((await app.loansRepo.findEquipment('TB-001')).maintenanceCount, 1);

      // Cả thủ kho và admin đều xem được GET /api/maintenance, sinh viên bị 403
      assert.equal((await app.call('/api/maintenance', { cookie: student })).status, 403);
      const maintStaff = await app.call('/api/maintenance', { cookie: staff });
      assert.equal(maintStaff.status, 200);
      assert.equal(maintStaff.body.length, 1);
      assert.equal(maintStaff.body[0].unitCode, 'CAM-002');
      assert.equal(maintStaff.body[0].borrowerName, 'Minh Anh');
      assert.equal(maintStaff.body[0].reportedByName, 'Thanh Hà');
      assert.equal((await app.call('/api/maintenance', { cookie: admin })).status, 200);
    } finally {
      await app.close();
    }
  });

  it('transaction MongoDB: tranh chấp chiếc cuối cùng rollback sạch, hủy phiếu đã duyệt trả lại kho & overdue-check idempotent', async () => {
    const app = await createMongoTestApp();
    try {
      const student = await app.login('sv01', 'student123');
      const staff = await app.login('thukho', 'staff123');

      // TB-002 chỉ còn 1 chiếc GMB-003 -> tạo 2 phiếu đa dòng cùng đòi TB-001 + TB-002
      const reqA = await app.call('/api/loans', {
        method: 'POST',
        cookie: student,
        body: { purpose: 'Phiếu A', items: [{ equipmentId: 'TB-001', quantity: 1 }, { equipmentId: 'TB-002', quantity: 1 }] },
      });
      const reqB = await app.call('/api/loans', {
        method: 'POST',
        cookie: student,
        body: { purpose: 'Phiếu B', items: [{ equipmentId: 'TB-001', quantity: 1 }, { equipmentId: 'TB-002', quantity: 1 }] },
      });

      const [resA, resB] = await Promise.all([
        app.call(`/api/loans/${reqA.body.id}/actions`, { method: 'POST', cookie: staff, body: { action: 'approve' } }),
        app.call(`/api/loans/${reqB.body.id}/actions`, { method: 'POST', cookie: staff, body: { action: 'approve' } }),
      ]);
      assert.deepEqual([resA.status, resB.status].sort(), [200, 409]);

      const winnerId = resA.status === 200 ? reqA.body.id : reqB.body.id;
      const loserId = resA.status === 200 ? reqB.body.id : reqA.body.id;
      assert.equal((await app.loansRepo.findLoan(loserId)).status, 'pending');
      assert.equal((await app.loansRepo.findEquipment('TB-001')).available, 1); // chỉ trừ 1 chiếc của phiếu thắng!
      assert.equal((await app.loansRepo.findEquipment('TB-002')).available, 0);

      // Thủ kho hủy phiếu đã duyệt -> giải phóng cả 2 chiếc về lại available
      const cancelled = await app.call(`/api/loans/${winnerId}/actions`, {
        method: 'POST',
        cookie: staff,
        body: { action: 'cancel', note: 'Đổi lịch khoa' },
      });
      assert.equal(cancelled.status, 200);
      assert.equal((await app.loansRepo.findEquipment('TB-001')).available, 2);
      assert.equal((await app.loansRepo.findEquipment('TB-002')).available, 1);

      // Kiểm tra quá hạn 2 lần liên tiếp chỉ gửi 1 thông báo (idempotent qua unique index eventKey)
      const firstOverdue = await app.call('/api/loans/overdue-check', { method: 'POST', cookie: staff });
      assert.equal(firstOverdue.status, 200);
      assert.equal(firstOverdue.body.count, 1);

      const secondOverdue = await app.call('/api/loans/overdue-check', { method: 'POST', cookie: staff });
      assert.equal(secondOverdue.status, 200);
      assert.equal(secondOverdue.body.count, 0);
    } finally {
      await app.close();
    }
  });

  it('tích hợp phần nhắc hạn, thông báo và báo cáo CSV của Vũ trên MongoLoanRepository + phục vụ /bao-workflows.js', async () => {
    const app = await createMongoTestApp('2026-12-02T09:00:00.000Z');
    try {
      const sv = await app.login('sv01', 'student123');
      const staff = await app.login('thukho', 'staff123');
      const admin = await app.login('admin', 'admin123');

      // Kiểm tra phục vụ tệp mô-đun giao diện mới của Bảo
      const baoModuleRes = await fetch(app.base + '/bao-workflows.js');
      assert.equal(baoModuleRes.status, 200);
      assert.match(await baoModuleRes.text(), /export function initBaoWorkflows/);

      // Quét nhắc hạn tổng hợp 2 lần liên tiếp trên MongoDB (idempotent qua collection loan_reminders)
      const check1 = await app.call('/api/loans/reminders/check', { method: 'POST', cookie: staff });
      assert.equal(check1.status, 200);
      assert.equal(check1.body.overdueCount, 1);

      const check2 = await app.call('/api/loans/reminders/check', { method: 'POST', cookie: staff });
      assert.equal(check2.status, 200);
      assert.equal(check2.body.totalCount, 0);

      // Lọc thông báo chưa đọc & đánh dấu đọc từng thông báo trên MongoDB
      const unread = await app.call('/api/notifications?unreadOnly=true', { cookie: sv });
      assert.equal(unread.status, 200);
      assert.ok(unread.body.unreadCount >= 2);

      const markOne = await app.call(`/api/notifications/${unread.body.items[0].id}/read`, {
        method: 'POST',
        cookie: sv,
      });
      assert.equal(markOne.status, 200);
      assert.equal(markOne.body.unreadCount, unread.body.unreadCount - 1);

      // Báo cáo JSON và xuất CSV trên MongoDB khớp số liệu
      const reportJson = await app.call('/api/reports?category=imaging', { cookie: admin });
      assert.equal(reportJson.status, 200);
      assert.ok(reportJson.body.summary.totalLoans >= 2);

      const csvRes = await fetch(app.base + '/api/reports/export.csv?category=imaging', {
        headers: { Cookie: admin },
      });
      assert.equal(csvRes.status, 200);
      assert.match(csvRes.headers.get('content-type') ?? '', /text\/csv/);
    } finally {
      await app.close();
    }
  });

  it('kết nối trực tiếp MongoDB Atlas (.env) trên DB kiểm thử cô lập (tự bỏ qua nếu IP chưa whitelist)', async (t) => {
    const envPath = fileURLToPath(new URL('../.env', import.meta.url));
    if (existsSync(envPath)) process.loadEnvFile(envPath);
    if (!process.env.MONGODB_URI) {
      t.skip('Chưa có MONGODB_URI trong .env');
      return;
    }

    const tempDbName = `kho_thiet_bi_test_${Date.now()}`;
    let mongo;
    try {
      mongo = await connectMongo(process.env.MONGODB_URI, tempDbName);
    } catch (error) {
      t.skip(`Không thể kết nối MongoDB Atlas (kiểm tra IP Whitelist / Network Access trên Atlas): ${error.message}`);
      return;
    }

    try {
      const accountEvents = new AccountEvents();
      const accounts = new AccountService(mongo.accounts, accountEvents);
      await accounts.seedDemo();
      await mongo.loans.seedDemo();

      const loanEvents = new LoanEvents();
      loanEvents.subscribe(new NotificationObserver(mongo.loans));
      const service = new LoanService(mongo.loans, loanEvents);
      const staff = await mongo.loans.getDemoUser('staff');

      // Kiểm chứng trực tiếp tiêu chí nghiệm thu trên MongoDB Atlas thật
      const afterGood = await service.returnLoanItems(staff, 1, {
        items: [{ unitCode: 'CAM-001', accessoriesStatus: 'complete', condition: 'good', note: 'Tốt' }],
      });
      assert.equal(afterGood.status, 'borrowed');
      assert.equal((await mongo.loans.findEquipment('TB-001')).available, 3);

      const afterDamaged = await service.returnLoanItems(staff, 1, {
        items: [{ unitCode: 'CAM-002', accessoriesStatus: 'complete', condition: 'damaged', note: 'Hỏng cảm biến' }],
      });
      assert.equal(afterDamaged.status, 'returned');
      assert.equal((await mongo.loans.findEquipment('TB-001')).available, 3);
      const maint = await service.listMaintenance(staff);
      assert.equal(maint.length, 1);
      assert.equal(maint[0].unitCode, 'CAM-002');
    } finally {
      if (mongo) {
        await mongo.db.dropDatabase();
        await mongo.client.close();
      }
    }
  });
});
