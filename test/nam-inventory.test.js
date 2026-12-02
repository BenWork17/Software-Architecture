import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
import { SqliteRepository } from '../src/data/sqlite-repository.js';
import {
  AccountEvents,
  auditLogObserver,
  sessionRevocationObserver,
  userDirectorySyncObserver,
} from '../src/domain/account-events.js';
import { LoanEvents, NotificationObserver } from '../src/domain/loan-events.js';
import { COMMANDS, createInventoryModule, QUERIES } from '../src/inventory/cqrs/index.js';
import { buildAuthChain } from '../src/presentation/auth-middleware.js';
import { createHttpHandler } from '../src/presentation/http.js';

function createTempContext(initialNow = new Date('2026-12-02T10:00:00.000Z')) {
  const dir = mkdtempSync(join(tmpdir(), 'kho-thiet-bi-nam-'));
  const dbPath = join(dir, 'equipment.sqlite');
  let now = new Date(initialNow);
  const clock = () => new Date(now);

  const repository = new SqliteRepository(dbPath);
  const events = new LoanEvents();
  events.subscribe(new NotificationObserver(repository));
  const loanService = new LoanService(repository, events, clock);
  const inventory = createInventoryModule(repository, clock);

  return {
    dir,
    dbPath,
    repository,
    loanService,
    inventory,
    student: repository.getDemoUser('student'),
    staff: repository.getDemoUser('staff'),
    advanceMinutes(minutes) {
      now = new Date(now.getTime() + minutes * 60_000);
    },
    cleanup() {
      repository.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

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

describe('CQRS — Quản lý danh mục thiết bị (thêm, sửa, tạm ngừng cho mượn)', () => {
  it('cho phép thủ kho thêm loại thiết bị kèm vị trí lưu kho, sửa thông tin và tạm ngừng/mở lại cho mượn', async () => {
    const ctx = createTempContext();
    try {
      // Sinh viên bị từ chối thêm danh mục
      await assert.rejects(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.CREATE_EQUIPMENT,
          {
            name: 'Đèn LED Aputure',
            category: 'accessories',
            description: 'Đèn quay phim 120W',
            photo: 'gimbal',
            storageLocation: 'Kệ ánh sáng D1',
          },
          { user: ctx.student }
        ),
        { status: 403 }
      );

      // Thủ kho tạo loại mới kèm 2 thiết bị vật lý khởi tạo
      const created = await ctx.inventory.commandBus.dispatch(
        COMMANDS.CREATE_EQUIPMENT,
        {
          id: 'TB-010',
          name: 'Đèn LED Aputure 120D',
          category: 'accessories',
          description: 'Đèn quay phim kèm softbox và chân đèn.',
          photo: 'https://example.com/aputure.jpg',
          storageLocation: 'Kệ ánh sáng D1',
          initialUnits: 2,
        },
        { user: ctx.staff }
      );

      assert.equal(created.id, 'TB-010');
      assert.equal(created.storageLocation, 'Kệ ánh sáng D1');
      assert.equal(created.totalUnits, 2);
      assert.equal(created.available, 2);
      assert.equal(created.units.length, 2);
      assert.equal(created.isBorrowingPaused, false);

      // Không cho trùng mã loại
      await assert.rejects(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.CREATE_EQUIPMENT,
          {
            id: 'TB-010',
            name: 'Trùng mã',
            category: 'accessories',
            description: 'Mô tả',
            photo: 'gimbal',
            storageLocation: 'Kệ D2',
          },
          { user: ctx.staff }
        ),
        { status: 409 }
      );

      // Sửa thông tin danh mục
      const updated = await ctx.inventory.commandBus.dispatch(
        COMMANDS.UPDATE_EQUIPMENT,
        {
          id: 'TB-010',
          name: 'Đèn LED Aputure 120D Mark II',
          storageLocation: 'Tủ ánh sáng D2 · Ngăn trên',
        },
        { user: ctx.staff }
      );
      assert.equal(updated.name, 'Đèn LED Aputure 120D Mark II');
      assert.equal(updated.storageLocation, 'Tủ ánh sáng D2 · Ngăn trên');

      // Tạm ngừng cho mượn -> sinh viên không thể gửi phiếu mượn loại này
      const paused = await ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-010', paused: true },
        { user: ctx.staff }
      );
      assert.equal(paused.isBorrowingPaused, true);
      assert.equal(paused.canBorrow, false);

      await assert.rejects(
        () => ctx.loanService.requestLoan(ctx.student, { equipmentId: 'TB-010', purpose: 'Quay phỏng vấn' }),
        { status: 409 }
      );

      // Mở lại cho mượn -> sinh viên gửi phiếu bình thường
      const resumed = await ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-010', paused: false },
        { user: ctx.staff }
      );
      assert.equal(resumed.isBorrowingPaused, false);
      assert.equal(resumed.canBorrow, true);

      const loan = await ctx.loanService.requestLoan(ctx.student, { equipmentId: 'TB-010', purpose: 'Quay phỏng vấn' });
      assert.equal(loan.status, 'pending');

      // Nếu tạm ngừng trong khi phiếu đang chờ duyệt -> duyệt phiếu cũng bị chặn 409
      await ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-010', paused: true },
        { user: ctx.staff }
      );
      await assert.rejects(() => ctx.loanService.changeLoan(ctx.staff, loan.id, 'approve'), { status: 409 });
    } finally {
      ctx.cleanup();
    }
  });
});

describe('CQRS — Quản lý thiết bị vật lý, 5 trạng thái & migration nâng cấp', () => {
  it('gán mã duy nhất, ghi tình trạng riêng, tính tồn khả dụng động và chặn đổi tay trạng thái đang giữ chỗ/cho mượn', async () => {
    const ctx = createTempContext();
    try {
      const before = ctx.repository.findEquipment('TB-001');
      assert.equal(before.available, 2);
      assert.equal(before.totalUnits, 5);

      // Thêm chiếc vật lý mới với mã tự định nghĩa
      const added = await ctx.inventory.commandBus.dispatch(
        COMMANDS.ADD_EQUIPMENT_UNIT,
        {
          equipmentId: 'TB-001',
          code: 'CAM-099',
          status: 'available',
          conditionNote: 'Máy mới nhập, kèm thẻ nhớ 128 GB.',
        },
        { user: ctx.staff }
      );

      assert.equal(added.unit.code, 'CAM-099');
      assert.equal(added.unit.conditionNote, 'Máy mới nhập, kèm thẻ nhớ 128 GB.');
      assert.equal(added.equipment.available, 3);
      assert.equal(added.equipment.totalUnits, 6);

      // Chặn trùng mã vật lý
      await assert.rejects(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.ADD_EQUIPMENT_UNIT,
          { equipmentId: 'TB-001', code: 'cam-099' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );

      // Chuyển chiếc mới sang ngừng sử dụng -> tồn khả dụng giảm 1
      const retired = await ctx.inventory.commandBus.dispatch(
        COMMANDS.UPDATE_EQUIPMENT_UNIT,
        { unitRef: 'CAM-099', status: 'retired', conditionNote: 'Ngừng sử dụng chờ thanh lý.' },
        { user: ctx.staff }
      );
      assert.equal(retired.unit.status, 'retired');
      assert.equal(retired.equipment.available, 2);
      assert.equal(retired.equipment.retiredCount, 1);

      // Chặn đổi tay chiếc đang mượn (CAM-001) và chiếc đang giữ chỗ (CAM-003)
      await assert.rejects(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.UPDATE_EQUIPMENT_UNIT,
          { unitRef: 'CAM-001', status: 'available' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );
      await assert.rejects(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.UPDATE_EQUIPMENT_UNIT,
          { unitRef: 'CAM-003', status: 'retired' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );
    } finally {
      ctx.cleanup();
    }
  });

  it('nâng cấp dữ liệu cũ từ số lượng sang mã từng chiếc cùng cột lưu kho & bảo trì mới', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kho-thiet-bi-nam-mig-'));
    const dbPath = join(dir, 'legacy.sqlite');
    try {
      const legacyDb = new DatabaseSync(dbPath);
      legacyDb.exec(`
        CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL) STRICT;
        CREATE TABLE equipment (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL, photo TEXT NOT NULL, quantity INTEGER NOT NULL CHECK (quantity > 0)) STRICT;
        CREATE TABLE loans (id INTEGER PRIMARY KEY, equipment_id TEXT NOT NULL, borrower_id TEXT NOT NULL, purpose TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, due_at TEXT) STRICT;
        CREATE TABLE notifications (id INTEGER PRIMARY KEY, user_id TEXT NOT NULL, loan_id INTEGER NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, UNIQUE (loan_id, type)) STRICT;

        INSERT INTO users VALUES ('demo-student', 'Minh Anh', 'student');
        INSERT INTO users VALUES ('demo-staff', 'Thanh Hà', 'staff');
        INSERT INTO equipment VALUES ('TB-001', 'Máy ảnh Sony A6400', 'imaging', 'Mô tả', 'camera', 3);
      `);
      legacyDb.close();

      const repository = new SqliteRepository(dbPath);
      try {
        const inventory = createInventoryModule(repository);
        const detail = await inventory.queryBus.execute(QUERIES.GET_EQUIPMENT_DETAIL, { id: 'TB-001' }, {});
        assert.equal(detail.storageLocation, 'Tủ chống ẩm A1');
        assert.equal(detail.isBorrowingPaused, false);
        assert.equal(detail.available, 3);
        assert.deepEqual(
          detail.units.map((unit) => unit.code),
          ['CAM-001', 'CAM-002', 'CAM-003']
        );

        // Đảm bảo DB nâng cấp từ CHECK (quantity > 0) vẫn tạo được loại mới chưa nhập chiếc (initialUnits = 0)
        const emptyCatalog = await inventory.commandBus.dispatch(
          COMMANDS.CREATE_EQUIPMENT,
          {
            id: 'TB-050',
            name: 'Đèn quay dự kiến nhập',
            category: 'accessories',
            description: 'Tạo danh mục trước khi nhập thiết bị vật lý.',
            photo: 'gimbal',
            storageLocation: 'Kệ chờ D5',
            initialUnits: 0,
          },
          { user: repository.getDemoUser('staff') }
        );
        assert.equal(emptyCatalog.totalUnits, 0);
        assert.equal(emptyCatalog.available, 0);
      } finally {
        repository.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('CQRS — Read Model tra cứu nâng cao, lọc đa tiêu chí và phân trang', () => {
  it('tìm theo tên không dấu, mã loại, mã từng chiếc; lọc theo nhóm, tình trạng, khả dụng và phân trang chính xác', async () => {
    const ctx = createTempContext();
    try {
      // Tìm theo tên không dấu
      const byName = await ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { q: 'may anh sony', pageSize: 10 },
        { user: ctx.student }
      );
      assert.equal(byName.items.length, 1);
      assert.equal(byName.items[0].id, 'TB-001');

      // Tìm theo mã từng chiếc vật lý (CAM-002)
      const byUnitCode = await ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { q: 'CAM-002', pageSize: 10 },
        { user: ctx.staff }
      );
      assert.equal(byUnitCode.items.length, 1);
      assert.equal(byUnitCode.items[0].id, 'TB-001');
      assert.deepEqual(byUnitCode.items[0].matchedUnitCodes, ['CAM-002']);

      // Lọc theo tình trạng đang giữ chỗ (reserved -> TB-001 và TB-002)
      const reservedOnly = await ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { unitStatus: 'reserved', pageSize: 10 },
        { user: ctx.staff }
      );
      assert.deepEqual(
        reservedOnly.items.map((item) => item.id),
        ['TB-001', 'TB-002']
      );

      // Lọc theo khả dụng: đang hết (TB-003 chỉ có 1 chiếc đang mượn)
      const unavailableOnly = await ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { availability: 'unavailable', pageSize: 10 },
        { user: ctx.student }
      );
      assert.deepEqual(
        unavailableOnly.items.map((item) => item.id),
        ['TB-003']
      );

      // Tạm ngừng TB-005 -> lọc availability = 'paused'
      await ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-005', paused: true },
        { user: ctx.staff }
      );
      const pausedOnly = await ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { availability: 'paused', pageSize: 10 },
        { user: ctx.staff }
      );
      assert.deepEqual(
        pausedOnly.items.map((item) => item.id),
        ['TB-005']
      );

      // Phân trang: 6 loại thiết bị, pageSize = 2 -> 3 trang
      const page1 = await ctx.inventory.queryBus.execute(QUERIES.SEARCH_CATALOG, { page: 1, pageSize: 2 }, { user: ctx.student });
      const page2 = await ctx.inventory.queryBus.execute(QUERIES.SEARCH_CATALOG, { page: 2, pageSize: 2 }, { user: ctx.student });
      const page3 = await ctx.inventory.queryBus.execute(QUERIES.SEARCH_CATALOG, { page: 3, pageSize: 2 }, { user: ctx.student });

      assert.equal(page1.pagination.totalItems, 6);
      assert.equal(page1.pagination.totalPages, 3);
      assert.equal(page1.pagination.hasPrev, false);
      assert.equal(page1.pagination.hasNext, true);
      assert.equal(page1.items.length, 2);
      assert.equal(page2.items.length, 2);
      assert.equal(page3.items.length, 2);
      assert.equal(page3.pagination.hasNext, false);
      assert.notEqual(page1.items[0].id, page2.items[0].id);
      assert.notEqual(page2.items[0].id, page3.items[0].id);
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Tiêu chí nghiệm thu — Bảo trì thiết bị hỏng từ Bảo, đưa về kho (+1 tồn) và ghi lịch sử từng chiếc', () => {
  it('đưa một chiếc đang bảo trì về kho làm tồn khả dụng tăng đúng 1 chiếc và lịch sử của chiếc đó ghi nhận đầy đủ lượt mượn, hỏng và bảo trì', async () => {
    const ctx = createTempContext('2026-12-02T09:00:00.000Z');
    try {
      const loan1 = ctx.repository.findLoan(1);
      const cam2Item = loan1.items.find((item) => item.unitCode === 'CAM-002');
      assert.ok(cam2Item);

      // 1. Bảo nhận trả CAM-002 trong tình trạng hỏng -> chuyển sang hàng đợi bảo trì
      await ctx.loanService.returnLoanItems(ctx.staff, 1, {
        items: [
          {
            loanItemId: cam2Item.id,
            accessoriesStatus: 'complete',
            condition: 'damaged',
            note: 'Kẹt màn trập và lỏng ngàm ống kính.',
          },
        ],
      });

      const eqWhileMaintenance = ctx.repository.findEquipment('TB-001');
      assert.equal(eqWhileMaintenance.available, 2);
      assert.equal(eqWhileMaintenance.maintenanceCount, 1);

      // Chặn đổi tay trạng thái chiếc khi đang có phiếu bảo trì mở
      await assert.rejects(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.UPDATE_EQUIPMENT_UNIT,
          { unitRef: 'CAM-002', status: 'available' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );

      // 2. Nam xem danh sách thiết bị hỏng do Bảo ghi nhận
      const queue = await ctx.inventory.queryBus.execute(
        QUERIES.LIST_MAINTENANCE_RECORDS,
        { status: 'pending' },
        { user: ctx.staff }
      );
      assert.equal(queue.length, 1);
      assert.equal(queue[0].unitCode, 'CAM-002');
      const recordId = queue[0].id;

      // 3. Nam lập phiếu bảo trì (pending -> in_progress)
      ctx.advanceMinutes(30);
      const started = await ctx.inventory.commandBus.dispatch(
        COMMANDS.START_MAINTENANCE_TICKET,
        { id: recordId, resolutionNote: 'Đã tiếp nhận và kiểm tra cụm màn trập.' },
        { user: ctx.staff }
      );
      assert.equal(started.maintenance.status, 'in_progress');
      assert.equal(started.maintenance.ticketCode, `BT-${String(recordId).padStart(4, '0')}`);

      // 4. Nam ghi nội dung xử lý
      ctx.advanceMinutes(60);
      const updatedProgress = await ctx.inventory.commandBus.dispatch(
        COMMANDS.UPDATE_MAINTENANCE_PROGRESS,
        { id: recordId, resolutionNote: 'Thay bộ màn trập chính hãng và siết lại ngàm ống kính.' },
        { user: ctx.staff }
      );
      assert.equal(updatedProgress.maintenance.resolutionNote, 'Thay bộ màn trập chính hãng và siết lại ngàm ống kính.');

      // 5. Nam xác nhận đưa thiết bị về kho
      ctx.advanceMinutes(45);
      const completed = await ctx.inventory.commandBus.dispatch(
        COMMANDS.COMPLETE_MAINTENANCE,
        {
          id: recordId,
          resolutionNote: 'Thay bộ màn trập chính hãng, vệ sinh cảm biến và chạy thử 200 shot ổn định.',
          outcome: 'returned_to_stock',
        },
        { user: ctx.staff }
      );

      assert.equal(completed.maintenance.status, 'resolved');
      assert.equal(completed.maintenance.outcome, 'returned_to_stock');
      assert.equal(completed.unit.status, 'available');
      // Tiêu chí nghiệm thu #1: tồn khả dụng tăng ĐÚNG 1 chiếc (2 -> 3)!
      assert.equal(completed.equipment.available, eqWhileMaintenance.available + 1);
      assert.equal(completed.equipment.maintenanceCount, 0);

      // Không cho hoàn tất lại phiếu đã resolved
      await assert.rejects(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.COMPLETE_MAINTENANCE,
          { id: recordId, resolutionNote: 'Thử lại' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );

      // 6. Tiêu chí nghiệm thu #2: Lịch sử của CAM-002 ghi nhận đủ lượt mượn, lần ghi nhận hỏng và lần bảo trì
      await assert.rejects(
        () => ctx.inventory.queryBus.execute(QUERIES.GET_EQUIPMENT_UNIT_HISTORY, { unitRef: 'CAM-002' }, { user: ctx.student }),
        { status: 403 }
      );

      const history = await ctx.inventory.queryBus.execute(
        QUERIES.GET_EQUIPMENT_UNIT_HISTORY,
        { unitRef: 'CAM-002' },
        { user: ctx.staff }
      );
      assert.equal(history.unit.code, 'CAM-002');
      assert.equal(history.unit.status, 'available');
      assert.equal(history.stats.loanCount, 1);
      assert.equal(history.stats.damageReportCount, 1);
      assert.equal(history.stats.maintenanceCount, 1);
      assert.equal(history.stats.completedMaintenanceCount, 1);

      assert.equal(history.loans[0].loanId, 1);
      assert.equal(history.maintenanceRecords[0].ticketCode, `BT-${String(recordId).padStart(4, '0')}`);
      assert.equal(history.maintenanceRecords[0].status, 'resolved');
      assert.ok(history.timeline.some((entry) => entry.kind === 'loan_handover'));
      assert.ok(history.timeline.some((entry) => entry.kind === 'damage_reported'));
      assert.ok(history.timeline.some((entry) => entry.kind === 'maintenance_started'));
      assert.ok(history.timeline.some((entry) => entry.kind === 'maintenance_resolved'));
    } finally {
      ctx.cleanup();
    }
  });

  it('hỗ trợ lập phiếu bảo trì chủ động tại kho và chuyển ngừng sử dụng khi không thể khắc phục', async () => {
    const ctx = createTempContext();
    try {
      const before = ctx.repository.findEquipment('TB-004');
      assert.equal(before.available, 4);

      const opened = await ctx.inventory.commandBus.dispatch(
        COMMANDS.CREATE_MAINTENANCE_TICKET,
        {
          unitCode: 'SSD-004',
          issueType: 'damaged',
          description: 'Phát hiện bad sector khi kiểm kho định kỳ.',
        },
        { user: ctx.staff }
      );
      assert.equal(opened.unit.status, 'maintenance');
      assert.equal(opened.equipment.available, 3);
      assert.equal(opened.maintenance.status, 'in_progress');
      assert.equal(opened.maintenance.loanId, null);

      const retired = await ctx.inventory.commandBus.dispatch(
        COMMANDS.COMPLETE_MAINTENANCE,
        {
          id: opened.maintenance.id,
          resolutionNote: 'Chip nhớ hỏng hoàn toàn, đề xuất ngừng sử dụng.',
          outcome: 'retired',
        },
        { user: ctx.staff }
      );
      assert.equal(retired.unit.status, 'retired');
      assert.equal(retired.equipment.available, 3);
      assert.equal(retired.equipment.retiredCount, 1);
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Kiểm thử tích hợp HTTP API phân hệ Nam (CQRS)', () => {
  it('chạy thông suốt API danh mục, thiết bị vật lý, tra cứu phân trang, bảo trì và lịch sử từng chiếc', async () => {
    const ctx = createTempContext('2026-12-02T08:00:00.000Z');
    const server = createServer(createHttpHandler(ctx.loanService, ctx.inventory));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const request = async (path, { method = 'GET', role = 'staff', payload } = {}) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Demo-Role': role },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      return { status: response.status, body: await response.json() };
    };

    try {
      // 1. Tạo loại thiết bị mới
      const created = await request('/api/catalog', {
        method: 'POST',
        payload: {
          id: 'TB-020',
          name: 'Máy ảnh Canon R50',
          category: 'imaging',
          description: 'Máy ảnh mirrorless kèm ống kính kit.',
          photo: 'camera',
          storageLocation: 'Tủ chống ẩm A4',
          initialUnits: 1,
        },
      });
      assert.equal(created.status, 201);
      assert.equal(created.body.units.length, 1);

      // 2. Thêm chiếc vật lý mới cho TB-020
      const addedUnit = await request('/api/catalog/TB-020/units', {
        method: 'POST',
        payload: { code: 'R50-002', conditionNote: 'Đủ pin và sạc rời.' },
      });
      assert.equal(addedUnit.status, 201);
      assert.equal(addedUnit.body.unit.code, 'R50-002');
      assert.equal(addedUnit.body.equipment.available, 2);

      // 3. Tra cứu CQRS theo mã từng chiếc + phân trang
      const searchRes = await request('/api/catalog?q=R50-002&page=1&pageSize=2', { role: 'student' });
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.items.length, 1);
      assert.equal(searchRes.body.items[0].id, 'TB-020');
      assert.deepEqual(searchRes.body.items[0].matchedUnitCodes, ['R50-002']);

      // 4. Trả hỏng CAM-002 (phiếu #1) -> lập phiếu -> hoàn tất đưa về kho -> kiểm tra tồn +1 và lịch sử
      const beforeCatalog = await request('/api/catalog/TB-001');
      const availBefore = beforeCatalog.body.available;

      const ret = await request('/api/loans/1/returns', {
        method: 'POST',
        payload: {
          items: [{ unitCode: 'CAM-002', accessoriesStatus: 'complete', condition: 'damaged', note: 'Lỗi lấy nét tự động.' }],
        },
      });
      assert.equal(ret.status, 200);

      const maintList = await request('/api/maintenance?status=pending');
      assert.equal(maintList.status, 200);
      assert.equal(maintList.body.length, 1);
      const maintId = maintList.body[0].id;

      const started = await request(`/api/maintenance/${maintId}/start`, {
        method: 'POST',
        payload: { resolutionNote: 'Bắt đầu kiểm tra motor lấy nét.' },
      });
      assert.equal(started.status, 200);
      assert.equal(started.body.maintenance.status, 'in_progress');

      const completed = await request(`/api/maintenance/${maintId}/complete`, {
        method: 'POST',
        payload: {
          resolutionNote: 'Vệ sinh tiếp điểm ống kính và cân chỉnh lại lấy nét.',
          outcome: 'returned_to_stock',
        },
      });
      assert.equal(completed.status, 200);
      assert.equal(completed.body.equipment.available, availBefore + 1);

      const historyRes = await request('/api/units/CAM-002/history');
      assert.equal(historyRes.status, 200);
      assert.equal(historyRes.body.unit.status, 'available');
      assert.equal(historyRes.body.stats.completedMaintenanceCount, 1);
      assert.ok(historyRes.body.timeline.some((item) => item.kind === 'maintenance_resolved'));

      // Sinh viên không được xem lịch sử từng chiếc
      const studentHistory = await request('/api/units/CAM-002/history', { role: 'student' });
      assert.equal(studentHistory.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      ctx.cleanup();
    }
  });

  it('tích hợp phiên đăng nhập & phân quyền 3 vai trò (Minh Auth Chain + Nam CQRS)', async () => {
    const ctx = createTempContext('2026-12-02T08:00:00.000Z');
    const accountsRepo = new InMemoryAccountRepository();
    const sessions = new InMemorySessionRepository();
    const audit = new InMemoryAuditRepository();
    const accountEvents = new AccountEvents();
    accountEvents.subscribe(sessionRevocationObserver(sessions));
    accountEvents.subscribe(userDirectorySyncObserver(ctx.repository));
    accountEvents.subscribe(auditLogObserver(audit));

    const accounts = new AccountService(accountsRepo, accountEvents);
    await accounts.seedDemo();
    const facade = new AuthFacade(accountsRepo, sessions);
    const auth = { facade, accounts, chain: buildAuthChain(facade, sessions) };

    const server = createServer(createHttpHandler(ctx.loanService, auth, ctx.inventory));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const call = async (path, { method = 'GET', cookie, payload } = {}) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      return { status: response.status, body: await response.json(), setCookie: response.headers.get('set-cookie') };
    };
    const login = async (username, password) => {
      const res = await call('/api/auth/login', { method: 'POST', payload: { username, password } });
      assert.equal(res.status, 200);
      return res.setCookie.split(';')[0];
    };

    try {
      // Chưa đăng nhập bị chặn 401
      assert.equal((await call('/api/catalog')).status, 401);

      const studentCookie = await login('sv01', 'student123');
      const staffCookie = await login('thukho', 'staff123');
      const adminCookie = await login('admin', 'admin123');

      // Sinh viên: xem danh mục được, ghi danh mục & xem lịch sử từng chiếc bị 403
      assert.equal((await call('/api/catalog?q=CAM-001', { cookie: studentCookie })).status, 200);
      assert.equal((await call('/api/catalog', { method: 'POST', cookie: studentCookie, payload: {} })).status, 403);
      assert.equal((await call('/api/units/CAM-001/history', { cookie: studentCookie })).status, 403);

      // Quản trị viên: xem danh mục, bảo trì, lịch sử từng chiếc ở chế độ chỉ đọc; chặn ghi 403
      assert.equal((await call('/api/catalog', { cookie: adminCookie })).status, 200);
      assert.equal((await call('/api/units/CAM-001/history', { cookie: adminCookie })).status, 200);
      assert.equal((await call('/api/catalog', { method: 'POST', cookie: adminCookie, payload: {} })).status, 403);
      assert.equal((await call('/api/units/CAM-004', { method: 'PATCH', cookie: adminCookie, payload: { status: 'retired' } })).status, 403);

      // Thủ kho: toàn quyền Command & Query kho (kể cả PATCH)
      const created = await call('/api/catalog', {
        method: 'POST',
        cookie: staffCookie,
        payload: {
          id: 'TB-030',
          name: 'Đèn quay Godox SL60W',
          category: 'accessories',
          description: 'Đèn studio ánh sáng liên tục.',
          photo: 'gimbal',
          storageLocation: 'Kệ ánh sáng D3',
          initialUnits: 1,
        },
      });
      assert.equal(created.status, 201);

      const patched = await call('/api/catalog/TB-030', {
        method: 'PATCH',
        cookie: staffCookie,
        payload: { storageLocation: 'Tủ ánh sáng D4' },
      });
      assert.equal(patched.status, 200);
      assert.equal(patched.body.storageLocation, 'Tủ ánh sáng D4');

      const unitPatch = await call('/api/units/CAM-004', {
        method: 'PATCH',
        cookie: staffCookie,
        payload: { status: 'retired', conditionNote: 'Kiểm tra phân quyền PATCH' },
      });
      assert.equal(unitPatch.status, 200);
      assert.equal(unitPatch.body.unit.status, 'retired');
    } finally {
      await new Promise((resolve) => server.close(resolve));
      ctx.cleanup();
    }
  });
});

describe('MongoDB — Toàn bộ phân hệ Nam (CQRS) chạy trực tiếp trên MongoLoanRepository', () => {
  it('chạy đủ danh mục, thiết bị vật lý, tra cứu phân trang, nhiều phiếu bảo trì chủ động, đưa về kho (+1) và lịch sử từng chiếc trên MongoDB', async () => {
    const { client, db } = createFakeMongo();
    let now = new Date('2026-12-02T09:00:00.000Z');
    const clock = () => new Date(now);

    const mongoRepo = new MongoLoanRepository(client, db);
    await mongoRepo.init();

    const accountsRepo = new InMemoryAccountRepository();
    const sessions = new InMemorySessionRepository();
    const audit = new InMemoryAuditRepository();
    const accountEvents = new AccountEvents();
    accountEvents.subscribe(sessionRevocationObserver(sessions));
    accountEvents.subscribe(userDirectorySyncObserver(mongoRepo));
    accountEvents.subscribe(auditLogObserver(audit));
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
    await mongoRepo.seedDemo();

    const loanEvents = new LoanEvents();
    loanEvents.subscribe(new NotificationObserver(mongoRepo));
    const loanService = new LoanService(mongoRepo, loanEvents, clock);
    const inventory = createInventoryModule(mongoRepo, clock);
    const facade = new AuthFacade(accountsRepo, sessions, { clock, ttlMinutes: 240 });
    const auth = { facade, accounts, chain: buildAuthChain(facade, sessions) };

    const server = createServer(createHttpHandler(loanService, auth, inventory));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const call = async (path, { method = 'GET', cookie, payload } = {}) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      return { status: response.status, body: await response.json(), setCookie: response.headers.get('set-cookie') };
    };
    const login = async (username, password) => {
      const res = await call('/api/auth/login', { method: 'POST', payload: { username, password } });
      assert.equal(res.status, 200);
      return res.setCookie.split(';')[0];
    };

    try {
      const svCookie = await login('sv01', 'student123');
      const staffCookie = await login('thukho', 'staff123');
      const adminCookie = await login('admin', 'admin123');

      // 1. Tạo loại mới (initialUnits = 0) -> sửa -> thêm chiếc vật lý -> tạm ngừng -> chặn mượn -> mở lại
      const createEmpty = await call('/api/catalog', {
        method: 'POST',
        cookie: staffCookie,
        payload: {
          id: 'TB-090',
          name: 'Chân máy Manfrotto 190',
          category: 'accessories',
          description: 'Chân máy hợp kim nhôm 3 đoạn.',
          photo: 'gimbal',
          storageLocation: 'Kệ chân máy E1',
          initialUnits: 0,
        },
      });
      assert.equal(createEmpty.status, 201);
      assert.equal(createEmpty.body.totalUnits, 0);
      assert.equal(createEmpty.body.available, 0);

      const addUnit = await call('/api/catalog/TB-090/units', {
        method: 'POST',
        cookie: staffCookie,
        payload: { code: 'MFT-001', conditionNote: 'Mới nhập kho.' },
      });
      assert.equal(addUnit.status, 201);
      assert.equal(addUnit.body.equipment.available, 1);

      const pauseRes = await call('/api/catalog/TB-090/borrowing-status', {
        method: 'POST',
        cookie: staffCookie,
        payload: { paused: true },
      });
      assert.equal(pauseRes.status, 200);
      assert.equal(pauseRes.body.canBorrow, false);

      const blockedLoan = await call('/api/loans', {
        method: 'POST',
        cookie: svCookie,
        payload: { equipmentId: 'TB-090', purpose: 'Chụp ảnh ngoại cảnh' },
      });
      assert.equal(blockedLoan.status, 409);

      // 2. Tra cứu nâng cao trên MongoDB theo mã chiếc (MFT-001) & phân trang
      const searchRes = await call('/api/catalog?q=mft-001&page=1&pageSize=2', { cookie: svCookie });
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.items.length, 1);
      assert.equal(searchRes.body.items[0].id, 'TB-090');
      assert.deepEqual(searchRes.body.items[0].matchedUnitCodes, ['MFT-001']);

      // 3. Tạo 2 phiếu bảo trì chủ động liên tiếp (loanItemId = null) -> xác minh partial unique index trên MongoDB
      const proactive1 = await call('/api/maintenance', {
        method: 'POST',
        cookie: staffCookie,
        payload: { unitCode: 'SSD-001', issueType: 'preventive', description: 'Kiểm tra tốc độ đọc ghi định kỳ.' },
      });
      assert.equal(proactive1.status, 201);
      assert.equal(proactive1.body.maintenance.loanId, null);

      const proactive2 = await call('/api/maintenance', {
        method: 'POST',
        cookie: staffCookie,
        payload: { unitCode: 'SSD-002', issueType: 'preventive', description: 'Kiểm tra cổng USB-C.' },
      });
      assert.equal(proactive2.status, 201);
      assert.notEqual(proactive1.body.maintenance.ticketCode, proactive2.body.maintenance.ticketCode);

      // 4. Tiêu chí nghiệm thu trên MongoDB: trả hỏng CAM-002 (Bảo) -> lập phiếu -> đưa về kho (+1 tồn) -> xem lịch sử từng chiếc
      const beforeCam = await call('/api/catalog/TB-001', { cookie: staffCookie });
      const availBefore = beforeCam.body.available;

      const returnDamaged = await call('/api/loans/1/returns', {
        method: 'POST',
        cookie: staffCookie,
        payload: {
          items: [{ unitCode: 'CAM-002', accessoriesStatus: 'complete', condition: 'damaged', note: 'Mất chống rung ống kính.' }],
        },
      });
      assert.equal(returnDamaged.status, 200);

      const pendingMaint = await call('/api/maintenance?status=pending', { cookie: staffCookie });
      assert.equal(pendingMaint.status, 200);
      assert.equal(pendingMaint.body.length, 1);
      const maintId = pendingMaint.body[0].id;

      now = new Date(now.getTime() + 30 * 60_000);
      const started = await call(`/api/maintenance/${maintId}/start`, {
        method: 'POST',
        cookie: staffCookie,
        payload: { resolutionNote: 'Đã tiếp nhận và kiểm tra cụm chống rung.' },
      });
      assert.equal(started.status, 200);
      assert.equal(started.body.maintenance.status, 'in_progress');

      now = new Date(now.getTime() + 60 * 60_000);
      const completed = await call(`/api/maintenance/${maintId}/complete`, {
        method: 'POST',
        cookie: staffCookie,
        payload: {
          resolutionNote: 'Thay cáp chống rung ống kính và test lấy nét đạt chuẩn.',
          outcome: 'returned_to_stock',
        },
      });
      assert.equal(completed.status, 200);
      assert.equal(completed.body.unit.status, 'available');
      assert.equal(completed.body.equipment.available, availBefore + 1);

      // Admin đọc lịch sử chiếc CAM-002 (chỉ đọc), xác minh đầy đủ timeline từ MongoDB
      const historyRes = await call('/api/units/CAM-002/history', { cookie: adminCookie });
      assert.equal(historyRes.status, 200);
      assert.equal(historyRes.body.stats.loanCount, 1);
      assert.equal(historyRes.body.stats.damageReportCount, 1);
      assert.equal(historyRes.body.stats.completedMaintenanceCount, 1);
      assert.ok(historyRes.body.timeline.some((entry) => entry.kind === 'loan_handover'));
      assert.ok(historyRes.body.timeline.some((entry) => entry.kind === 'damage_reported'));
      assert.ok(historyRes.body.timeline.some((entry) => entry.kind === 'maintenance_started'));
      assert.ok(historyRes.body.timeline.some((entry) => entry.kind === 'maintenance_resolved'));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('kiểm chứng trực tiếp phân hệ Nam (CQRS) trên MongoDB Atlas thật (DB cô lập, tự bỏ qua nếu chưa kết nối được)', async (t) => {
    const envPath = fileURLToPath(new URL('../.env', import.meta.url));
    if (existsSync(envPath)) process.loadEnvFile(envPath);
    if (!process.env.MONGODB_URI) {
      t.skip('Chưa có MONGODB_URI trong .env');
      return;
    }

    const tempDbName = `kho_thiet_bi_nam_test_${Date.now()}`;
    let mongo;
    try {
      mongo = await connectMongo(process.env.MONGODB_URI, tempDbName);
    } catch (error) {
      t.skip(`Không thể kết nối MongoDB Atlas: ${error.message}`);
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
      const inventory = createInventoryModule(mongo.loans);
      const staff = await mongo.loans.getDemoUser('staff');

      // Tạo danh mục, 2 phiếu bảo trì chủ động (kiểm chứng partial unique index trên Atlas thật)
      const created = await inventory.commandBus.dispatch(
        COMMANDS.CREATE_EQUIPMENT,
        {
          id: 'TB-099',
          name: 'Micro không dây Rode Wireless GO II',
          category: 'audio',
          description: 'Bộ thu phát 2 kênh kèm hộp sạc.',
          photo: 'recorder',
          storageLocation: 'Tủ âm thanh A5',
          initialUnits: 2,
        },
        { user: staff }
      );
      assert.equal(created.available, 2);

      const m1 = await inventory.commandBus.dispatch(
        COMMANDS.CREATE_MAINTENANCE_TICKET,
        { unitCode: created.units[0].code, issueType: 'preventive', description: 'Kiểm tra pin định kỳ 1.' },
        { user: staff }
      );
      const m2 = await inventory.commandBus.dispatch(
        COMMANDS.CREATE_MAINTENANCE_TICKET,
        { unitCode: created.units[1].code, issueType: 'preventive', description: 'Kiểm tra pin định kỳ 2.' },
        { user: staff }
      );
      assert.equal(m1.maintenance.loanId, null);
      assert.equal(m2.maintenance.loanId, null);

      // Nghiệm thu +1 tồn & lịch sử chiếc trên Atlas thật
      await service.returnLoanItems(staff, 1, {
        items: [{ unitCode: 'CAM-002', accessoriesStatus: 'complete', condition: 'damaged', note: 'Lỗi cảm biến trên Atlas.' }],
      });
      const pending = await inventory.queryBus.execute(QUERIES.LIST_MAINTENANCE_RECORDS, { status: 'pending' }, { user: staff });
      assert.equal(pending.length, 1);
      const availBefore = (await mongo.loans.findEquipment('TB-001')).available;

      const completed = await inventory.commandBus.dispatch(
        COMMANDS.COMPLETE_MAINTENANCE,
        { id: pending[0].id, resolutionNote: 'Đã thay thế và kiểm thử ổn định trên Atlas.', outcome: 'returned_to_stock' },
        { user: staff }
      );
      assert.equal(completed.equipment.available, availBefore + 1);

      const history = await inventory.queryBus.execute(
        QUERIES.GET_EQUIPMENT_UNIT_HISTORY,
        { unitRef: 'CAM-002' },
        { user: staff }
      );
      assert.equal(history.stats.completedMaintenanceCount, 1);
      assert.ok(history.timeline.some((e) => e.kind === 'maintenance_resolved'));
    } finally {
      if (mongo) {
        await mongo.db.dropDatabase();
        await mongo.client.close();
      }
    }
  });
});
