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
import { resolveDashboardStrategy } from '../src/domain/dashboard-strategies.js';
import { LoanEvents, notificationObserver, reminderEventKey } from '../src/domain/loan-events.js';
import { resolveReportExportStrategy } from '../src/domain/report-strategies.js';
import { buildAuthChain } from '../src/presentation/auth-middleware.js';
import { createHttpHandler } from '../src/presentation/http.js';

function createTempContext(initialNow = new Date('2026-12-02T09:00:00.000Z')) {
  const dir = mkdtempSync(join(tmpdir(), 'kho-thiet-bi-vu-'));
  const dbPath = join(dir, 'equipment.sqlite');
  let now = new Date(initialNow);

  const repository = new SqliteRepository(dbPath);
  const events = new LoanEvents();
  events.subscribe(notificationObserver(repository));
  const service = new LoanService(repository, events, () => new Date(now));

  return {
    dir,
    dbPath,
    repository,
    events,
    service,
    student: repository.getDemoUser('student'),
    staff: repository.getDemoUser('staff'),
    setNow(isoOrDate) {
      now = new Date(isoOrDate);
    },
    advanceHours(hours) {
      now = new Date(now.getTime() + hours * 3_600_000);
    },
    cleanup() {
      repository.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

function parseCsvRows(csvText) {
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/);
  return lines.map((line) => {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  });
}

describe('EDA + Observer — Mở rộng thông báo đầy đủ sự kiện nghiệp vụ', () => {
  it('phát sự kiện tới nhiều observer độc lập và ghi thông báo kèm loanId cho các thao tác duyệt, từ chối, bàn giao, gia hạn, trả', async () => {
    const ctx = createTempContext('2026-12-02T09:00:00.000Z');
    try {
      const observedTypes = [];
      const unsubscribeAll = ctx.events.subscribe((event) => observedTypes.push(event.type));
      const rejectedEvents = [];
      const unsubscribeRejected = ctx.events.on('rejected', (event) => rejectedEvents.push(event));

      // Từ chối phiếu #5 kèm lý do
      await ctx.service.changeLoan(ctx.staff, 5, 'reject', { note: 'Thiết bị đang ưu tiên sự kiện khoa.' });
      assert.equal(rejectedEvents.length, 1);

      // Tạo phiếu mới, duyệt -> bàn giao -> gia hạn -> trả hoàn tất
      const created = await ctx.service.requestLoan(ctx.student, {
        equipmentId: 'TB-004',
        purpose: 'Sao lưu dữ liệu thực hành.',
      });
      await ctx.service.changeLoan(ctx.staff, created.id, 'approve');
      const handed = await ctx.service.handoverLoan(ctx.staff, created.id, {});
      const extReq = await ctx.service.requestExtension(ctx.student, created.id, { reason: 'Cần thêm thời gian nộp bài.' });
      await ctx.service.reviewExtension(ctx.staff, created.id, extReq.summary.pendingExtension.id, {
        decision: 'approve',
        reviewNote: 'Đồng ý.',
      });
      await ctx.service.returnLoanItems(ctx.staff, created.id, {
        items: [{ loanItemId: handed.items[0].id, accessoriesStatus: 'complete', condition: 'good', note: '' }],
      });

      unsubscribeAll();
      unsubscribeRejected();

      assert.deepEqual(observedTypes, [
        'rejected',
        'approved',
        'borrowed',
        'extension_requested',
        'extension_approved',
        'returned',
      ]);

      const notices = ctx.repository.listNotifications(ctx.student.id);
      const rejectedNotice = notices.find((n) => n.loanId === 5 && n.type === 'rejected');
      assert.ok(rejectedNotice);
      assert.match(rejectedNotice.message, /Thiết bị đang ưu tiên sự kiện khoa/);

      for (const type of ['approved', 'borrowed', 'extension_approved', 'returned']) {
        assert.ok(
          notices.some((n) => n.loanId === created.id && n.type === type),
          `Thiếu thông báo loại ${type} cho phiếu #${created.id}`
        );
      }
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Tự động nhắc hạn (trước 24 giờ & quá hạn) — Tiêu chí nghiệm thu chống trùng', () => {
  it('nhắc trước hạn 24h và quá hạn đúng 1 lần cho cùng phiếu và cùng hạn trả; khi gia hạn sang hạn mới sẽ nhắc tiếp cho hạn mới', async () => {
    const ctx = createTempContext('2026-12-01T08:00:00.000Z');
    try {
      // Tạo phiếu mới, duyệt và bàn giao ngày 2026-12-01 08:00 -> hạn trả 2026-12-04 08:00 (3 ngày)
      const created = await ctx.service.requestLoan(ctx.student, {
        equipmentId: 'TB-001',
        purpose: 'Quay bài thực hành cuối kỳ.',
      });
      await ctx.service.changeLoan(ctx.staff, created.id, 'approve');
      const handed = await ctx.service.handoverLoan(ctx.staff, created.id, {});
      const firstDueAt = handed.dueAt; // 2026-12-04T08:00:00.000Z
      assert.equal(firstDueAt, '2026-12-04T08:00:00.000Z');

      // Trước hạn > 24h (còn 36h) -> chưa nhắc due_soon cho phiếu mới
      ctx.setNow('2026-12-02T20:00:00.000Z');
      const beforeWindow = await ctx.service.reminders.checkDueSoon();
      assert.equal(beforeWindow.loanIds.includes(created.id), false);

      // Còn 12h trước hạn đầu tiên -> gửi đúng 1 thông báo due_soon
      ctx.setNow('2026-12-03T20:00:00.000Z');
      const dueSoonRun1 = await ctx.service.reminders.checkDueSoon();
      assert.equal(dueSoonRun1.loanIds.includes(created.id), true);

      // Chạy lặp lại lần 2 liên tiếp -> không tạo thêm thông báo trùng cho cùng hạn
      const dueSoonRun2 = await ctx.service.reminders.checkDueSoon();
      assert.equal(dueSoonRun2.loanIds.includes(created.id), false);

      // Sinh viên xin gia hạn (+3 ngày -> hạn mới 2026-12-07T08:00:00.000Z) và thủ kho duyệt
      const extReq = await ctx.service.requestExtension(ctx.student, created.id, { reason: 'Cần quay bổ sung.' });
      const extended = await ctx.service.reviewExtension(ctx.staff, created.id, extReq.summary.pendingExtension.id, {
        decision: 'approve',
        reviewNote: 'OK',
      });
      const secondDueAt = extended.dueAt;
      assert.equal(secondDueAt, '2026-12-07T08:00:00.000Z');

      // Còn 6h trước hạn MỚI -> gửi nhắc due_soon lần nữa cho hạn trả mới!
      ctx.setNow('2026-12-07T02:00:00.000Z');
      const dueSoonNewDue1 = await ctx.service.reminders.checkDueSoon();
      assert.equal(dueSoonNewDue1.loanIds.includes(created.id), true);

      const dueSoonNewDue2 = await ctx.service.reminders.checkDueSoon();
      assert.equal(dueSoonNewDue2.loanIds.includes(created.id), false);

      // Quá hạn trả mới 2 giờ -> chạy kiểm tra quá hạn 2 lần liên tiếp chỉ tạo 1 thông báo
      ctx.setNow('2026-12-07T10:00:00.000Z');
      const overdueRun1 = await ctx.service.checkOverdue(ctx.staff);
      assert.ok(overdueRun1.count >= 1);

      const overdueRun2 = await ctx.service.checkOverdue(ctx.staff);
      assert.equal(overdueRun2.count, 0);

      // Kiểm tra bảng loan_reminders đã lưu đúng 3 dấu mốc (2 due_soon khác hạn + 1 overdue)
      const reminders = ctx.repository.listLoanReminders(created.id);
      assert.equal(reminders.length, 3);
      assert.deepEqual(
        reminders.map((r) => `${r.reminderType}:${r.dueAt}`),
        [
          reminderEventKey('due_soon', firstDueAt),
          reminderEventKey('due_soon', secondDueAt),
          reminderEventKey('overdue', secondDueAt),
        ]
      );

      const studentNotices = ctx.repository
        .listNotifications(ctx.student.id)
        .filter((n) => n.loanId === created.id);
      assert.equal(studentNotices.filter((n) => n.type === 'due_soon').length, 2);
      assert.equal(studentNotices.filter((n) => n.type === 'overdue').length, 1);
    } finally {
      ctx.cleanup();
    }
  });

  it('nâng cấp DB cũ có sẵn thông báo overdue không gửi trùng thông báo quá hạn', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kho-thiet-bi-vu-mig-'));
    const dbPath = join(dir, 'legacy-reminders.sqlite');

    try {
      const legacyDb = new DatabaseSync(dbPath);
      legacyDb.exec(`
        CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('student', 'staff'))) STRICT;
        CREATE TABLE equipment (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL, photo TEXT NOT NULL, quantity INTEGER NOT NULL) STRICT;
        CREATE TABLE loans (id INTEGER PRIMARY KEY, equipment_id TEXT NOT NULL, borrower_id TEXT NOT NULL, purpose TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, due_at TEXT) STRICT;
        CREATE TABLE notifications (id INTEGER PRIMARY KEY, user_id TEXT NOT NULL, loan_id INTEGER NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, UNIQUE (loan_id, type)) STRICT;

        INSERT INTO users VALUES ('demo-student', 'Minh Anh', 'student');
        INSERT INTO users VALUES ('demo-staff', 'Thanh Hà', 'staff');
        INSERT INTO equipment VALUES ('TB-001', 'Máy ảnh Sony A6400', 'imaging', 'Mô tả', 'camera', 2);
        INSERT INTO loans VALUES (1, 'TB-001', 'demo-student', 'Quay phim', 'borrowed', '2026-11-25T00:00:00.000Z', '2026-11-25T01:00:00.000Z', '2026-11-28T01:00:00.000Z');
        INSERT INTO notifications VALUES (1, 'demo-student', 1, 'overdue', 'Quá hạn', 'Đã nhắc từ phiên bản cũ', '2026-11-29T00:00:00.000Z', NULL);
      `);
      legacyDb.close();

      const repository = new SqliteRepository(dbPath);
      const events = new LoanEvents();
      events.subscribe(notificationObserver(repository));
      const service = new LoanService(repository, events, () => new Date('2026-12-02T09:00:00.000Z'));

      try {
        const result = await service.checkOverdue(await service.getDemoUser('staff'));
        assert.equal(result.count, 0);
        assert.equal(repository.listLoanReminders(1).length, 1);
      } finally {
        repository.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Hộp thông báo — Số chưa đọc, lọc chưa đọc và đánh dấu từng mục', () => {
  it('đếm đúng số chưa đọc, lọc unreadOnly, đánh dấu từng thông báo và chặn đọc thông báo người khác', async () => {
    const ctx = createTempContext();
    try {
      // Sinh thêm thông báo quá hạn cho demo-student (ngoài thông báo borrowed có sẵn từ seed)
      await ctx.service.checkOverdue(ctx.staff);
      const all = await ctx.service.listNotifications(ctx.student);
      assert.ok(all.items.length >= 2);
      assert.equal(all.unreadCount, all.items.length);

      const firstId = all.items[0].id;
      const marked = await ctx.service.markNotificationRead(ctx.student, firstId);
      assert.ok(marked.notification.readAt);
      assert.equal(marked.unreadCount, all.unreadCount - 1);

      const unreadOnly = await ctx.service.listNotifications(ctx.student, { unreadOnly: true });
      assert.equal(unreadOnly.items.length, all.unreadCount - 1);
      assert.equal(unreadOnly.items.some((n) => n.id === firstId), false);

      // Thủ kho không thể đánh dấu đọc thông báo của sinh viên
      await assert.rejects(() => ctx.service.markNotificationRead(ctx.staff, firstId), { status: 404 });

      // Đánh dấu đọc tất cả phần còn lại
      const readAll = await ctx.service.markAllRead(ctx.student);
      assert.equal(readAll.count, all.unreadCount - 1);
      assert.equal((await ctx.service.listNotifications(ctx.student)).unreadCount, 0);
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Strategy Dashboard theo vai trò', () => {
  it('trả dữ liệu riêng cho sinh viên, thủ kho và sẵn sàng cho quản trị viên', async () => {
    const ctx = createTempContext();
    try {
      const studentDash = await ctx.service.dashboard(ctx.student);
      assert.equal(studentDash.roleDashboard.role, 'student');
      assert.equal(studentDash.roleDashboard.canViewReports, false);
      // Seed: demo-student đang mượn 2 chiếc CAM-001, CAM-002 (phiếu #1) và 1 chiếc AUD-001 quá hạn (phiếu #2)
      assert.equal(studentDash.roleDashboard.metrics.activeBorrowedUnits, 3);
      assert.equal(studentDash.roleDashboard.metrics.overdueCount, 1);
      assert.equal(studentDash.roleDashboard.borrowedItems.length, 3);
      assert.equal(studentDash.roleDashboard.upcomingDueLoans[0].loanId, 2); // Quá hạn xếp đầu

      const staffDash = await ctx.service.dashboard(ctx.staff);
      assert.equal(staffDash.roleDashboard.role, 'staff');
      assert.equal(staffDash.roleDashboard.canViewReports, true);
      assert.equal(staffDash.roleDashboard.metrics.pendingApprovalCount, 1); // Phiếu #5
      assert.equal(staffDash.roleDashboard.metrics.overdueCount, 1); // Phiếu #2
      assert.equal(staffDash.roleDashboard.metrics.pendingExtensionCount, 1); // Phiếu #4

      // Kiểm tra AdminDashboardStrategy sẵn sàng tích hợp
      const adminStrategy = resolveDashboardStrategy('admin');
      const adminView = adminStrategy.build({
        equipment: staffDash.equipment,
        loans: staffDash.loans,
        maintenance: staffDash.maintenance,
        now: new Date(),
      });
      assert.equal(adminView.role, 'admin');
      assert.equal(adminView.canViewReports, true);
      assert.equal(adminView.metrics.totalLoans, staffDash.loans.length);
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Strategy Báo cáo & Xuất CSV + Kiểm thử HTTP API đầu cuối', () => {
  it('từ chối định dạng/bộ lọc không hợp lệ và bảo vệ công thức CSV', () => {
    assert.throws(() => resolveReportExportStrategy('xml'), { status: 400 });
    const csvStrategy = resolveReportExportStrategy('csv');
    const exported = csvStrategy.export({
      generatedAt: '2026-12-02T09:00:00.000Z',
      filter: { from: '2026-12-01', to: '2026-12-02', category: 'all', categoryLabel: 'Tất cả nhóm' },
      summary: { totalLoans: 1, totalUnitsRequested: 1, activeLoans: 1, returnedLoans: 0, overdueLoans: 0, overdueRate: 0 },
      topEquipment: [],
      loans: [{
        id: 99,
        borrowerName: '=SUM(A1:A2)',
        equipmentSummary: 'Máy ảnh, ống kính "kit"',
        categoryLabels: ['Ghi hình'],
        statusLabel: 'Đang mượn',
        createdAt: '2026-12-02T08:00:00.000Z',
        dueAt: '2026-12-05T08:00:00.000Z',
        isOverdue: false,
      }],
    });
    assert.ok(exported.body.startsWith('\uFEFF'));
    assert.ok(exported.body.includes("'=SUM(A1:A2)"));
    assert.ok(exported.body.includes('"Máy ảnh, ống kính ""kit"""'));
  });

  it('tiêu chí nghiệm thu: báo cáo trên màn hình (JSON) và tệp CSV áp dụng cùng bộ lọc và cho cùng số liệu', async () => {
    const ctx = createTempContext();
    const server = createServer(createHttpHandler(ctx.service));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // Sinh viên không được xem hoặc xuất báo cáo
      const studentReport = await fetch(`${baseUrl}/api/reports`, { headers: { 'X-Demo-Role': 'student' } });
      assert.equal(studentReport.status, 403);
      const studentCsv = await fetch(`${baseUrl}/api/reports/export.csv`, { headers: { 'X-Demo-Role': 'student' } });
      assert.equal(studentCsv.status, 403);

      // Lọc sai khoảng ngày (from > to) trả về 400
      const badDate = await fetch(`${baseUrl}/api/reports?from=2026-12-10&to=2026-12-01`, {
        headers: { 'X-Demo-Role': 'staff' },
      });
      assert.equal(badDate.status, 400);

      // So khớp JSON và CSV với bộ lọc nhóm imaging
      const query = '?category=imaging';
      const jsonRes = await fetch(`${baseUrl}/api/reports${query}`, { headers: { 'X-Demo-Role': 'staff' } });
      assert.equal(jsonRes.status, 200);
      const reportJson = await jsonRes.json();

      const csvRes = await fetch(`${baseUrl}/api/reports/export.csv${query}`, { headers: { 'X-Demo-Role': 'staff' } });
      assert.equal(csvRes.status, 200);
      assert.match(csvRes.headers.get('content-type') ?? '', /text\/csv/);
      assert.match(csvRes.headers.get('content-disposition') ?? '', /attachment; filename="bao-cao-muon-tra-imaging-/);

      const csvBytes = Buffer.from(await csvRes.arrayBuffer());
      assert.deepEqual(
        [csvBytes[0], csvBytes[1], csvBytes[2]],
        [0xef, 0xbb, 0xbf],
        'CSV phải bắt đầu bằng UTF-8 BOM (EF BB BF) để mở Excel đúng tiếng Việt'
      );
      const csvText = csvBytes.toString('utf8');
      const rows = parseCsvRows(csvText);

      // Đối chiếu số liệu tổng hợp giữa JSON và CSV
      const metricValue = (label) => rows.find((row) => row[0] === label)?.[1];
      assert.equal(metricValue('Nhóm thiết bị'), reportJson.filter.categoryLabel);
      assert.equal(Number(metricValue('Tổng lượt mượn')), reportJson.summary.totalLoans);
      assert.equal(Number(metricValue('Tổng thiết bị đăng ký mượn')), reportJson.summary.totalUnitsRequested);
      assert.equal(Number(metricValue('Phiếu đang mượn')), reportJson.summary.activeLoans);
      assert.equal(Number(metricValue('Phiếu đã hoàn tất trả')), reportJson.summary.returnedLoans);
      assert.equal(Number(metricValue('Số phiếu quá hạn')), reportJson.summary.overdueLoans);
      assert.equal(Number(metricValue('Tỷ lệ quá hạn (%)')), reportJson.summary.overdueRate);

      // Đối chiếu Top thiết bị trong CSV khớp hoàn toàn JSON
      const topHeaderIdx = rows.findIndex((row) => row[0] === 'Mã thiết bị');
      const loansSectionIdx = rows.findIndex((row) => row[0] === 'DANH SÁCH PHIẾU TRONG BỘ LỌC');
      const csvTopRows = rows.slice(topHeaderIdx + 1, loansSectionIdx).filter((row) => row[0]);
      assert.equal(csvTopRows.length, reportJson.topEquipment.length);
      for (let i = 0; i < reportJson.topEquipment.length; i += 1) {
        assert.equal(csvTopRows[i][0], reportJson.topEquipment[i].equipmentId);
        assert.equal(Number(csvTopRows[i][3]), reportJson.topEquipment[i].loanCount);
        assert.equal(Number(csvTopRows[i][4]), reportJson.topEquipment[i].totalQuantity);
      }

      // Đối chiếu danh sách phiếu trong CSV khớp hoàn toàn JSON
      const loanHeaderIdx = rows.findIndex((row) => row[0] === 'Mã phiếu');
      const csvLoanRows = rows.slice(loanHeaderIdx + 1).filter((row) => row[0]);
      assert.equal(csvLoanRows.length, reportJson.loans.length);
      for (let i = 0; i < reportJson.loans.length; i += 1) {
        assert.equal(csvLoanRows[i][0], `#${reportJson.loans[i].id}`);
        assert.equal(csvLoanRows[i][1], reportJson.loans[i].borrowerName);
        assert.equal(csvLoanRows[i][7], reportJson.loans[i].isOverdue ? 'Có' : 'Không');
      }

      // Kiểm tra HTTP API nhắc hạn, thông báo & static UI kit
      const reminderRun1 = await fetch(`${baseUrl}/api/loans/reminders/check`, {
        method: 'POST',
        headers: { 'X-Demo-Role': 'staff' },
      });
      assert.equal(reminderRun1.status, 200);
      const body1 = await reminderRun1.json();
      assert.equal(body1.overdueCount, 1);

      const reminderRun2 = await fetch(`${baseUrl}/api/loans/reminders/check`, {
        method: 'POST',
        headers: { 'X-Demo-Role': 'staff' },
      });
      const body2 = await reminderRun2.json();
      assert.equal(body2.totalCount, 0);

      const noticesRes = await fetch(`${baseUrl}/api/notifications?unreadOnly=true`, {
        headers: { 'X-Demo-Role': 'student' },
      });
      assert.equal(noticesRes.status, 200);
      const noticesBody = await noticesRes.json();
      assert.ok(noticesBody.unreadCount >= 2);

      const singleRead = await fetch(`${baseUrl}/api/notifications/${noticesBody.items[0].id}/read`, {
        method: 'POST',
        headers: { 'X-Demo-Role': 'student' },
      });
      assert.equal(singleRead.status, 200);
      assert.equal((await singleRead.json()).unreadCount, noticesBody.unreadCount - 1);

      const uiKitRes = await fetch(`${baseUrl}/ui-kit.js`);
      assert.equal(uiKitRes.status, 200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      ctx.cleanup();
    }
  });

  it('tích hợp với chuỗi phân quyền 3 vai trò (Minh): sv01 bị chặn báo cáo (403), thukho & admin xem/xuất CSV thành công (200)', async () => {
    const ctx = createTempContext();
    const accountRepo = new InMemoryAccountRepository();
    const sessionRepo = new InMemorySessionRepository();
    const auditRepo = new InMemoryAuditRepository();
    const accountEvents = new AccountEvents();
    accountEvents.subscribe(sessionRevocationObserver(sessionRepo));
    accountEvents.subscribe(userDirectorySyncObserver(ctx.repository));
    accountEvents.subscribe(auditLogObserver(auditRepo));

    const accounts = new AccountService(accountRepo, accountEvents);
    await accounts.seedDemo();
    for (const acc of await accountRepo.search('')) ctx.repository.upsertUser(acc);

    const facade = new AuthFacade(accountRepo, sessionRepo, { ttlMinutes: 30 });
    const auth = { facade, accounts, chain: buildAuthChain(facade, sessionRepo) };
    const server = createServer(createHttpHandler(ctx.service, auth));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const login = async (username, password) => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      assert.equal(res.status, 200);
      return (res.headers.get('set-cookie') ?? '').split(';')[0];
    };

    try {
      const svCookie = await login('sv01', 'student123');
      const staffCookie = await login('thukho', 'staff123');
      const adminCookie = await login('admin', 'admin123');

      // Sinh viên không được xem/xuất báo cáo hay quét nhắc hạn
      assert.equal((await fetch(`${baseUrl}/api/reports`, { headers: { Cookie: svCookie } })).status, 403);
      assert.equal((await fetch(`${baseUrl}/api/reports/export.csv`, { headers: { Cookie: svCookie } })).status, 403);
      assert.equal((await fetch(`${baseUrl}/api/loans/reminders/check`, { method: 'POST', headers: { Cookie: svCookie } })).status, 403);

      // Sinh viên lấy thông báo của chính mình qua cookie phiên
      const svNoticesRes = await fetch(`${baseUrl}/api/notifications`, { headers: { Cookie: svCookie } });
      assert.equal(svNoticesRes.status, 200);
      const svNotices = await svNoticesRes.json();
      assert.ok(svNotices.items.length >= 1);
      const markOne = await fetch(`${baseUrl}/api/notifications/${svNotices.items[0].id}/read`, {
        method: 'POST',
        headers: { Cookie: svCookie },
      });
      assert.equal(markOne.status, 200);

      // Thủ kho quét nhắc hạn và xem báo cáo thành công
      const staffReminders = await fetch(`${baseUrl}/api/loans/reminders/check`, {
        method: 'POST',
        headers: { Cookie: staffCookie },
      });
      assert.equal(staffReminders.status, 200);
      assert.equal((await fetch(`${baseUrl}/api/reports`, { headers: { Cookie: staffCookie } })).status, 200);

      // Quản trị viên thấy roleDashboard.role === 'admin' và xuất CSV báo cáo toàn hệ thống thành công
      const adminDash = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { Cookie: adminCookie } })).json();
      assert.equal(adminDash.roleDashboard.role, 'admin');
      assert.equal(adminDash.roleDashboard.canViewReports, true);

      const adminCsv = await fetch(`${baseUrl}/api/reports/export.csv`, { headers: { Cookie: adminCookie } });
      assert.equal(adminCsv.status, 200);
      assert.match(adminCsv.headers.get('content-type') ?? '', /text\/csv/);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      ctx.cleanup();
    }
  });
});
