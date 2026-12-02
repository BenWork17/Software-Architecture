import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
import {
  AccountEvents,
  auditLogObserver,
  sessionRevocationObserver,
  userDirectorySyncObserver,
} from '../src/domain/account-events.js';
import { LoanEvents, notificationObserver } from '../src/domain/loan-events.js';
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
  events.subscribe(notificationObserver(repository));
  const loanService = new LoanService(repository, events, clock);
  const inventory = createInventoryModule(repository, clock);

  return {
    dir,
    dbPath,
    repository,
    loanService,
    inventory,
    student: loanService.getDemoUser('student'),
    staff: loanService.getDemoUser('staff'),
    advanceMinutes(minutes) {
      now = new Date(now.getTime() + minutes * 60_000);
    },
    cleanup() {
      repository.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

describe('CQRS — Quản lý danh mục thiết bị (thêm, sửa, tạm ngừng cho mượn)', () => {
  it('cho phép thủ kho thêm loại thiết bị kèm vị trí lưu kho, sửa thông tin và tạm ngừng/mở lại cho mượn', () => {
    const ctx = createTempContext();
    try {
      // Sinh viên bị từ chối thêm danh mục
      assert.throws(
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
      const created = ctx.inventory.commandBus.dispatch(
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
      assert.throws(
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
      const updated = ctx.inventory.commandBus.dispatch(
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
      const paused = ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-010', paused: true },
        { user: ctx.staff }
      );
      assert.equal(paused.isBorrowingPaused, true);
      assert.equal(paused.canBorrow, false);

      assert.throws(
        () => ctx.loanService.requestLoan(ctx.student, { equipmentId: 'TB-010', purpose: 'Quay phỏng vấn' }),
        { status: 409 }
      );

      // Mở lại cho mượn -> sinh viên gửi phiếu bình thường
      const resumed = ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-010', paused: false },
        { user: ctx.staff }
      );
      assert.equal(resumed.isBorrowingPaused, false);
      assert.equal(resumed.canBorrow, true);

      const loan = ctx.loanService.requestLoan(ctx.student, { equipmentId: 'TB-010', purpose: 'Quay phỏng vấn' });
      assert.equal(loan.status, 'pending');

      // Nếu tạm ngừng trong khi phiếu đang chờ duyệt -> duyệt phiếu cũng bị chặn 409
      ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-010', paused: true },
        { user: ctx.staff }
      );
      assert.throws(() => ctx.loanService.changeLoan(ctx.staff, loan.id, 'approve'), { status: 409 });
    } finally {
      ctx.cleanup();
    }
  });
});

describe('CQRS — Quản lý thiết bị vật lý, 5 trạng thái & migration nâng cấp', () => {
  it('gán mã duy nhất, ghi tình trạng riêng, tính tồn khả dụng động và chặn đổi tay trạng thái đang giữ chỗ/cho mượn', () => {
    const ctx = createTempContext();
    try {
      const before = ctx.repository.findEquipment('TB-001');
      assert.equal(before.available, 2);
      assert.equal(before.totalUnits, 5);

      // Thêm chiếc vật lý mới với mã tự định nghĩa
      const added = ctx.inventory.commandBus.dispatch(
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
      assert.throws(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.ADD_EQUIPMENT_UNIT,
          { equipmentId: 'TB-001', code: 'cam-099' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );

      // Chuyển chiếc mới sang ngừng sử dụng -> tồn khả dụng giảm 1
      const retired = ctx.inventory.commandBus.dispatch(
        COMMANDS.UPDATE_EQUIPMENT_UNIT,
        { unitRef: 'CAM-099', status: 'retired', conditionNote: 'Ngừng sử dụng chờ thanh lý.' },
        { user: ctx.staff }
      );
      assert.equal(retired.unit.status, 'retired');
      assert.equal(retired.equipment.available, 2);
      assert.equal(retired.equipment.retiredCount, 1);

      // Chặn đổi tay chiếc đang mượn (CAM-001) và chiếc đang giữ chỗ (CAM-003)
      assert.throws(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.UPDATE_EQUIPMENT_UNIT,
          { unitRef: 'CAM-001', status: 'available' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );
      assert.throws(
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

  it('nâng cấp dữ liệu cũ từ số lượng sang mã từng chiếc cùng cột lưu kho & bảo trì mới', () => {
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
        const detail = inventory.queryBus.execute(QUERIES.GET_EQUIPMENT_DETAIL, { id: 'TB-001' }, {});
        assert.equal(detail.storageLocation, 'Tủ chống ẩm A1');
        assert.equal(detail.isBorrowingPaused, false);
        assert.equal(detail.available, 3);
        assert.deepEqual(
          detail.units.map((unit) => unit.code),
          ['CAM-001', 'CAM-002', 'CAM-003']
        );

        // Đảm bảo DB nâng cấp từ CHECK (quantity > 0) vẫn tạo được loại mới chưa nhập chiếc (initialUnits = 0)
        const emptyCatalog = inventory.commandBus.dispatch(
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
  it('tìm theo tên không dấu, mã loại, mã từng chiếc; lọc theo nhóm, tình trạng, khả dụng và phân trang chính xác', () => {
    const ctx = createTempContext();
    try {
      // Tìm theo tên không dấu
      const byName = ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { q: 'may anh sony', pageSize: 10 },
        { user: ctx.student }
      );
      assert.equal(byName.items.length, 1);
      assert.equal(byName.items[0].id, 'TB-001');

      // Tìm theo mã từng chiếc vật lý (CAM-002)
      const byUnitCode = ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { q: 'CAM-002', pageSize: 10 },
        { user: ctx.staff }
      );
      assert.equal(byUnitCode.items.length, 1);
      assert.equal(byUnitCode.items[0].id, 'TB-001');
      assert.deepEqual(byUnitCode.items[0].matchedUnitCodes, ['CAM-002']);

      // Lọc theo tình trạng đang giữ chỗ (reserved -> TB-001 và TB-002)
      const reservedOnly = ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { unitStatus: 'reserved', pageSize: 10 },
        { user: ctx.staff }
      );
      assert.deepEqual(
        reservedOnly.items.map((item) => item.id),
        ['TB-001', 'TB-002']
      );

      // Lọc theo khả dụng: đang hết (TB-003 chỉ có 1 chiếc đang mượn)
      const unavailableOnly = ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { availability: 'unavailable', pageSize: 10 },
        { user: ctx.student }
      );
      assert.deepEqual(
        unavailableOnly.items.map((item) => item.id),
        ['TB-003']
      );

      // Tạm ngừng TB-005 -> lọc availability = 'paused'
      ctx.inventory.commandBus.dispatch(
        COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
        { id: 'TB-005', paused: true },
        { user: ctx.staff }
      );
      const pausedOnly = ctx.inventory.queryBus.execute(
        QUERIES.SEARCH_CATALOG,
        { availability: 'paused', pageSize: 10 },
        { user: ctx.staff }
      );
      assert.deepEqual(
        pausedOnly.items.map((item) => item.id),
        ['TB-005']
      );

      // Phân trang: 6 loại thiết bị, pageSize = 2 -> 3 trang
      const page1 = ctx.inventory.queryBus.execute(QUERIES.SEARCH_CATALOG, { page: 1, pageSize: 2 }, { user: ctx.student });
      const page2 = ctx.inventory.queryBus.execute(QUERIES.SEARCH_CATALOG, { page: 2, pageSize: 2 }, { user: ctx.student });
      const page3 = ctx.inventory.queryBus.execute(QUERIES.SEARCH_CATALOG, { page: 3, pageSize: 2 }, { user: ctx.student });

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
  it('đưa một chiếc đang bảo trì về kho làm tồn khả dụng tăng đúng 1 chiếc và lịch sử của chiếc đó ghi nhận đầy đủ lượt mượn, hỏng và bảo trì', () => {
    const ctx = createTempContext('2026-12-02T09:00:00.000Z');
    try {
      const loan1 = ctx.repository.findLoan(1);
      const cam2Item = loan1.items.find((item) => item.unitCode === 'CAM-002');
      assert.ok(cam2Item);

      // 1. Bảo nhận trả CAM-002 trong tình trạng hỏng -> chuyển sang hàng đợi bảo trì
      ctx.loanService.returnLoanItems(ctx.staff, 1, {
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
      assert.throws(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.UPDATE_EQUIPMENT_UNIT,
          { unitRef: 'CAM-002', status: 'available' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );

      // 2. Nam xem danh sách thiết bị hỏng do Bảo ghi nhận
      const queue = ctx.inventory.queryBus.execute(
        QUERIES.LIST_MAINTENANCE_RECORDS,
        { status: 'pending' },
        { user: ctx.staff }
      );
      assert.equal(queue.length, 1);
      assert.equal(queue[0].unitCode, 'CAM-002');
      const recordId = queue[0].id;

      // 3. Nam lập phiếu bảo trì (pending -> in_progress)
      ctx.advanceMinutes(30);
      const started = ctx.inventory.commandBus.dispatch(
        COMMANDS.START_MAINTENANCE_TICKET,
        { id: recordId, resolutionNote: 'Đã tiếp nhận và kiểm tra cụm màn trập.' },
        { user: ctx.staff }
      );
      assert.equal(started.maintenance.status, 'in_progress');
      assert.equal(started.maintenance.ticketCode, `BT-${String(recordId).padStart(4, '0')}`);

      // 4. Nam ghi nội dung xử lý
      ctx.advanceMinutes(60);
      const updatedProgress = ctx.inventory.commandBus.dispatch(
        COMMANDS.UPDATE_MAINTENANCE_PROGRESS,
        { id: recordId, resolutionNote: 'Thay bộ màn trập chính hãng và siết lại ngàm ống kính.' },
        { user: ctx.staff }
      );
      assert.equal(updatedProgress.maintenance.resolutionNote, 'Thay bộ màn trập chính hãng và siết lại ngàm ống kính.');

      // 5. Nam xác nhận đưa thiết bị về kho
      ctx.advanceMinutes(45);
      const completed = ctx.inventory.commandBus.dispatch(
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
      assert.throws(
        () => ctx.inventory.commandBus.dispatch(
          COMMANDS.COMPLETE_MAINTENANCE,
          { id: recordId, resolutionNote: 'Thử lại' },
          { user: ctx.staff }
        ),
        { status: 409 }
      );

      // 6. Tiêu chí nghiệm thu #2: Lịch sử của CAM-002 ghi nhận đủ lượt mượn, lần ghi nhận hỏng và lần bảo trì
      assert.throws(
        () => ctx.inventory.queryBus.execute(QUERIES.GET_EQUIPMENT_UNIT_HISTORY, { unitRef: 'CAM-002' }, { user: ctx.student }),
        { status: 403 }
      );

      const history = ctx.inventory.queryBus.execute(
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

  it('hỗ trợ lập phiếu bảo trì chủ động tại kho và chuyển ngừng sử dụng khi không thể khắc phục', () => {
    const ctx = createTempContext();
    try {
      const before = ctx.repository.findEquipment('TB-004');
      assert.equal(before.available, 4);

      const opened = ctx.inventory.commandBus.dispatch(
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

      const retired = ctx.inventory.commandBus.dispatch(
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
