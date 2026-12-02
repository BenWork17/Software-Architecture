import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';

import { LoanService } from '../src/application/loan-service.js';
import { SqliteRepository } from '../src/data/sqlite-repository.js';
import {
  DueDateCalculator,
  DueDateStrategyFactory,
  ShortLoanStrategy,
  StandardLoanStrategy,
  calculateDueDate,
  calculateLoanDurationDays,
  resolveLoanDueDateStrategy,
} from '../src/domain/due-date-strategy.js';
import { LoanEvents, NotificationFactory, NotificationObserver } from '../src/domain/loan-events.js';
import {
  HandoverPayloadAdapter,
  LoanRequestAdapter,
  ReturnPayloadAdapter,
} from '../src/domain/loan-request-adapter.js';
import {
  ApprovedState,
  BorrowedState,
  LoanStateFactory,
  PendingState,
  ReturnedState,
} from '../src/domain/loan-state.js';
import { createHttpHandler } from '../src/presentation/http.js';

function createTempContext(initialNow = new Date('2026-12-02T09:00:00.000Z')) {
  const dir = mkdtempSync(join(tmpdir(), 'kho-thiet-bi-test-'));
  const dbPath = join(dir, 'equipment.sqlite');
  let now = new Date(initialNow);

  const repository = new SqliteRepository(dbPath);
  const events = new LoanEvents();
  events.subscribe(new NotificationObserver(repository));
  const service = new LoanService(repository, events, () => new Date(now));

  return {
    dir,
    dbPath,
    repository,
    events,
    service,
    student: service.getDemoUser('student'),
    staff: service.getDemoUser('staff'),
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

describe('Strategy tính hạn trả đa nhóm thiết bị', () => {
  it('áp dụng 3 ngày cho ghi hình/âm thanh và 7 ngày cho phụ kiện/lưu trữ', () => {
    const start = new Date('2026-12-01T08:00:00.000Z');
    assert.equal(calculateLoanDurationDays('imaging'), 3);
    assert.equal(calculateLoanDurationDays('audio'), 3);
    assert.equal(calculateLoanDurationDays('accessories'), 7);
    assert.equal(calculateLoanDurationDays('storage'), 7);
    assert.equal(calculateDueDate('imaging', start), '2026-12-04T08:00:00.000Z');
    assert.equal(calculateDueDate('storage', start), '2026-12-08T08:00:00.000Z');
  });

  it('chọn hạn ngắn nhất khi phiếu gồm nhiều nhóm thiết bị', () => {
    const start = new Date('2026-12-01T08:00:00.000Z');
    assert.equal(calculateLoanDurationDays(['accessories', 'storage']), 7);
    assert.equal(calculateLoanDurationDays(['accessories', 'imaging']), 3);
    assert.equal(calculateLoanDurationDays(['storage', 'audio', 'accessories']), 3);
    assert.equal(calculateDueDate(['accessories', 'imaging'], start), '2026-12-04T08:00:00.000Z');
    assert.equal(resolveLoanDueDateStrategy(['storage', 'imaging']).getDays(), 3);
  });

  it('từ chối nhóm thiết bị không hợp lệ', () => {
    assert.throws(() => resolveLoanDueDateStrategy(['unknown']), { status: 400 });
    assert.throws(() => resolveLoanDueDateStrategy([]), { status: 400 });
  });
});

describe('Kiểm thử trực tiếp các lớp Design Patterns chuẩn OOP (Factory Method, State, Strategy, Adapter, Observer)', () => {
  it('DueDateStrategyFactory và DueDateCalculator tạo đúng lớp Concrete Strategy', () => {
    assert.ok(DueDateStrategyFactory.create('imaging') instanceof ShortLoanStrategy);
    assert.ok(DueDateStrategyFactory.create('storage') instanceof StandardLoanStrategy);

    const calculator = new DueDateCalculator();
    const strategy = calculator.resolveStrategy(['accessories', 'audio']);
    assert.ok(strategy instanceof ShortLoanStrategy);
    assert.equal(strategy.getDays(), 3);
  });

  it('LoanStateFactory trả về đúng lớp Concrete State và kiểm soát chuyển trạng thái', () => {
    const staff = { id: 'demo-staff', role: 'staff' };
    const student = { id: 'demo-student', role: 'student' };
    const sampleLoan = { id: 1, borrowerId: 'demo-student', status: 'pending' };

    const pending = LoanStateFactory.create('pending');
    assert.ok(pending instanceof PendingState);
    assert.equal(pending.approve(sampleLoan, staff), 'approved');
    assert.equal(pending.cancel(sampleLoan, student), 'cancelled');
    assert.throws(() => pending.handover(sampleLoan, staff), { status: 409 });

    const approved = LoanStateFactory.create('approved');
    assert.ok(approved instanceof ApprovedState);
    assert.equal(approved.handover(sampleLoan, staff), 'borrowed');
    assert.throws(() => approved.returnItems(sampleLoan, staff), { status: 409 });

    const borrowed = LoanStateFactory.create('borrowed');
    assert.ok(borrowed instanceof BorrowedState);
    assert.equal(borrowed.returnItems(sampleLoan, staff), 'returned');
    assert.equal(borrowed.requestExtension(sampleLoan, student), 'borrowed');

    const returned = LoanStateFactory.create('returned');
    assert.ok(returned instanceof ReturnedState);
    assert.throws(() => returned.returnItems(sampleLoan, staff), { status: 409 });
  });

  it('Adapter chuyển đổi payload kiểu cũ sang định dạng nhiều thiết bị và kiểm tra từng chiếc', () => {
    const adaptedRequest = LoanRequestAdapter.adapt({ equipmentId: 'TB-001', purpose: 'Quay bài tập' });
    assert.deepEqual(adaptedRequest, {
      purpose: 'Quay bài tập',
      lines: [{ equipmentId: 'TB-001', quantity: 1 }],
    });

    const reserved = [{ id: 10 }, { id: 11 }];
    const adaptedHandover = HandoverPayloadAdapter.adapt(reserved, {});
    assert.equal(adaptedHandover.length, 2);
    assert.equal(adaptedHandover[0].accessoriesOk, true);
    assert.equal(adaptedHandover[0].condition, 'good');

    const adaptedReturn = ReturnPayloadAdapter.adapt(reserved, {});
    assert.equal(adaptedReturn.length, 2);
    assert.equal(adaptedReturn[1].accessoriesStatus, 'complete');
    assert.equal(adaptedReturn[1].condition, 'good');
  });

  it('LoanEvents hỗ trợ Observer object có phương thức update() và unsubscribe()', () => {
    const subject = new LoanEvents();
    const received = [];
    const customObserver = {
      update(event) {
        received.push(event.type);
      },
    };

    subject.subscribe(customObserver);
    subject.publish({ type: 'borrowed' });
    subject.unsubscribe(customObserver);
    subject.publish({ type: 'returned' });

    assert.deepEqual(received, ['borrowed']);

    const notice = NotificationFactory.create({
      type: 'overdue',
      loan: { id: 9, borrowerId: 'demo-student', equipmentName: 'Zoom H5', dueAt: '2026-12-01T08:00:00.000Z' },
    });
    assert.equal(notice.eventKey, 'overdue');
    assert.equal(notice.userId, 'demo-student');
  });
});

describe('Nâng cấp cơ sở dữ liệu từ bộ khung cũ (main)', () => {
  it('tự động migrate bảng thiết bị vật lý, loan_lines, loan_items và notifications mà không mất dữ liệu', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kho-thiet-bi-legacy-'));
    const dbPath = join(dir, 'legacy.sqlite');

    try {
      const legacyDb = new DatabaseSync(dbPath);
      legacyDb.exec(`
        CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('student', 'staff'))) STRICT;
        CREATE TABLE equipment (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL, photo TEXT NOT NULL, quantity INTEGER NOT NULL) STRICT;
        CREATE TABLE loans (id INTEGER PRIMARY KEY, equipment_id TEXT NOT NULL, borrower_id TEXT NOT NULL, purpose TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, due_at TEXT) STRICT;
        CREATE TABLE notifications (id INTEGER PRIMARY KEY, user_id TEXT NOT NULL, loan_id INTEGER NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, UNIQUE (loan_id, type)) STRICT;

        INSERT INTO users VALUES ('demo-student', 'Minh Anh', 'student');
        INSERT INTO users VALUES ('demo-staff', 'Thanh Hà', 'staff');
        INSERT INTO equipment VALUES ('TB-001', 'Máy ảnh Sony A6400', 'imaging', 'Mô tả', 'camera', 5);
        INSERT INTO equipment VALUES ('TB-002', 'Gimbal DJI', 'accessories', 'Mô tả', 'gimbal', 2);
        INSERT INTO loans VALUES (1, 'TB-001', 'demo-student', 'Quay phim', 'borrowed', '2026-12-01T00:00:00.000Z', '2026-12-01T01:00:00.000Z', '2026-12-04T01:00:00.000Z');
        INSERT INTO loans VALUES (2, 'TB-001', 'demo-student', 'Chụp ảnh', 'approved', '2026-12-01T02:00:00.000Z', '2026-12-01T02:00:00.000Z', NULL);
        INSERT INTO notifications VALUES (1, 'demo-student', 1, 'borrowed', 'Đã bàn giao', 'Nội dung cũ', '2026-12-01T01:00:00.000Z', NULL);
      `);
      legacyDb.close();

      const repository = new SqliteRepository(dbPath);
      try {
        const tb1 = repository.findEquipment('TB-001');
        assert.equal(tb1.quantity, 5);
        assert.equal(tb1.available, 3);
        assert.equal(tb1.borrowedCount, 1);
        assert.equal(tb1.reservedCount, 1);

        const loan1 = repository.findLoan(1);
        assert.equal(loan1.lines.length, 1);
        assert.equal(loan1.items.length, 1);
        assert.equal(loan1.items[0].unitCode, 'CAM-001');
        assert.equal(loan1.items[0].status, 'borrowed');

        const loan2 = repository.findLoan(2);
        assert.equal(loan2.items.length, 1);
        assert.equal(loan2.items[0].unitCode, 'CAM-002');
        assert.equal(loan2.items[0].status, 'reserved');

        const notices = repository.listNotifications('demo-student');
        assert.equal(notices.length, 1);
        assert.equal(notices[0].title, 'Đã bàn giao');
      } finally {
        repository.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Luồng bàn giao thiết bị & tranh chấp tồn kho', () => {
  it('hiển thị mã thiết bị giữ chỗ, kiểm tra phụ kiện/tình trạng và tính hạn ngắn nhất cho phiếu đa nhóm', () => {
    const ctx = createTempContext('2026-12-02T09:00:00.000Z');
    try {
      const before = ctx.repository.findLoan(3);
      assert.equal(before.status, 'approved');
      assert.deepEqual(
        before.items.map((item) => item.unitCode),
        ['CAM-003', 'GMB-001']
      );

      // Sinh viên không được bàn giao
      assert.throws(() => ctx.service.handoverLoan(ctx.student, 3, {}), { status: 404 });

      // Thiếu ghi chú khi trầy xước nhẹ bị từ chối
      assert.throws(
        () => ctx.service.handoverLoan(ctx.staff, 3, {
          items: [
            { loanItemId: before.items[0].id, accessoriesOk: true, condition: 'good', note: '' },
            { loanItemId: before.items[1].id, accessoriesOk: true, condition: 'minor_wear', note: '' },
          ],
        }),
        { status: 400 }
      );

      // Bàn giao hợp lệ
      const handedOver = ctx.service.handoverLoan(ctx.staff, 3, {
        items: [
          { loanItemId: before.items[0].id, accessoriesOk: true, condition: 'good', note: 'Đủ pin, sạc, nắp ống kính.' },
          { loanItemId: before.items[1].id, accessoriesOk: true, condition: 'minor_wear', note: 'Trầy nhẹ phần tay cầm.' },
        ],
      });

      assert.equal(handedOver.status, 'borrowed');
      assert.equal(handedOver.dueAt, '2026-12-05T09:00:00.000Z'); // 3 ngày (ngắn nhất giữa imaging 3d và accessories 7d)
      assert.equal(handedOver.summary.policyDays, 3);
      assert.equal(handedOver.items[0].status, 'borrowed');
      assert.equal(handedOver.items[1].handoverCondition, 'minor_wear');
      assert.equal(handedOver.items[1].handoverNote, 'Trầy nhẹ phần tay cầm.');

      // Gọi bàn giao lại bị chặn 409
      assert.throws(() => ctx.service.handoverLoan(ctx.staff, 3, {}), { status: 409 });
    } finally {
      ctx.cleanup();
    }
  });

  it('khi hai phiếu cạnh tranh chiếc cuối cùng, chỉ một phiếu được duyệt', () => {
    const ctx = createTempContext();
    try {
      // TB-002 trong dữ liệu mẫu chỉ còn 1 chiếc sẵn (GMB-003)
      const first = ctx.service.requestLoan(ctx.student, { equipmentId: 'TB-002', purpose: 'Phiếu 1 tranh chiếc cuối' });
      const second = ctx.service.requestLoan(ctx.student, { equipmentId: 'TB-002', purpose: 'Phiếu 2 tranh chiếc cuối' });

      const approved = ctx.service.changeLoan(ctx.staff, first.id, 'approve');
      assert.equal(approved.status, 'approved');
      assert.equal(approved.items[0].unitCode, 'GMB-003');
      assert.equal(ctx.repository.findEquipment('TB-002').available, 0);

      assert.throws(() => ctx.service.changeLoan(ctx.staff, second.id, 'approve'), { status: 409 });
      assert.equal(ctx.repository.findLoan(second.id).status, 'pending');
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Luồng gia hạn phiếu mượn (trước hạn, tối đa 1 lần duyệt)', () => {
  it('chặn xin gia hạn khi đã quá hạn; cho gửi lại sau khi bị từ chối; cộng ngày theo Strategy khi duyệt và chặn lần duyệt thứ 2', () => {
    const ctx = createTempContext();
    try {
      // Phiếu #2 đã quá hạn -> không cho gia hạn
      assert.throws(
        () => ctx.service.requestExtension(ctx.student, 2, { reason: 'Xin thêm ngày' }),
        { status: 409 }
      );

      // Phiếu #1 đang mượn 2 chiếc TB-001 (imaging = 3 ngày) và còn hạn
      const before = ctx.repository.findLoan(1);
      const originalDue = before.dueAt;

      // Thủ kho không được gọi xin gia hạn
      assert.throws(
        () => ctx.service.requestExtension(ctx.staff, 1, { reason: 'Test' }),
        { status: 403 }
      );

      // Sinh viên gửi yêu cầu gia hạn lần 1
      const req1Loan = ctx.service.requestExtension(ctx.student, 1, { reason: 'Cần quay thêm cảnh buổi sáng.' });
      const ext1 = req1Loan.summary.pendingExtension;
      assert.ok(ext1);
      assert.equal(ext1.extraDays, 3);
      assert.equal(ext1.status, 'pending');

      // Không cho gửi trùng khi đang có yêu cầu chờ duyệt
      assert.throws(
        () => ctx.service.requestExtension(ctx.student, 1, { reason: 'Gửi thêm' }),
        { status: 409 }
      );

      // Sinh viên không được tự duyệt
      assert.throws(
        () => ctx.service.reviewExtension(ctx.student, 1, ext1.id, { decision: 'approve' }),
        { status: 403 }
      );

      // Thủ kho từ chối yêu cầu lần 1
      const rejectedLoan = ctx.service.reviewExtension(ctx.staff, 1, ext1.id, {
        decision: 'reject',
        reviewNote: 'Vui lòng bổ sung lịch quay cụ thể.',
      });
      assert.equal(rejectedLoan.dueAt, originalDue);
      assert.equal(rejectedLoan.originalDueAt, null);
      assert.equal(rejectedLoan.summary.extensionCountApproved, 0);
      assert.equal(rejectedLoan.summary.canRequestExtension, true);

      // Bị từ chối nên sinh viên vẫn được gửi lại trước hạn
      const req2Loan = ctx.service.requestExtension(ctx.student, 1, { reason: 'Đã chốt lịch quay 8h sáng mai tại phòng lab.' });
      const ext2 = req2Loan.summary.pendingExtension;
      assert.ok(ext2);
      assert.notEqual(ext2.id, ext1.id);

      // Thủ kho duyệt yêu cầu lần 2
      const approvedLoan = ctx.service.reviewExtension(ctx.staff, 1, ext2.id, {
        decision: 'approve',
        reviewNote: 'Đồng ý gia hạn 3 ngày.',
      });
      assert.equal(approvedLoan.originalDueAt, originalDue);
      assert.equal(
        Date.parse(approvedLoan.dueAt) - Date.parse(originalDue),
        3 * 86_400_000
      );
      assert.equal(approvedLoan.summary.extensionCountApproved, 1);
      assert.equal(approvedLoan.summary.canRequestExtension, false);

      // Đã được duyệt 1 lần -> chặn yêu cầu tiếp theo
      assert.throws(
        () => ctx.service.requestExtension(ctx.student, 1, { reason: 'Xin gia hạn lần nữa' }),
        { status: 409 }
      );

      // Kiểm tra thông báo Observer cho cả thủ kho và sinh viên
      const studentNotices = ctx.repository.listNotifications(ctx.student.id);
      assert.ok(studentNotices.some((n) => n.type === 'extension_rejected'));
      assert.ok(studentNotices.some((n) => n.type === 'extension_approved'));
      const staffNotices = ctx.repository.listNotifications(ctx.staff.id);
      assert.ok(staffNotices.some((n) => n.type === 'extension_requested' && n.loanId === 1));
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Tiêu chí nghiệm thu — Nhận trả từng thiết bị & chuyển bảo trì cho Nam', () => {
  it('phiếu mượn 2 chiếc: trả 1 chiếc tốt làm tồn +1; trả chiếc còn lại hỏng làm phiếu hoàn tất và đưa vào danh sách bảo trì', () => {
    const ctx = createTempContext();
    try {
      const initialEq = ctx.repository.findEquipment('TB-001');
      assert.equal(initialEq.available, 2);
      assert.equal(initialEq.maintenanceCount, 0);

      const loanBefore = ctx.repository.findLoan(1);
      assert.deepEqual(
        loanBefore.items.map((item) => item.unitCode),
        ['CAM-001', 'CAM-002']
      );

      // Bước 1: Trả trước CAM-001 trong tình trạng tốt & đủ phụ kiện
      const afterFirstReturn = ctx.service.returnLoanItems(ctx.staff, 1, {
        items: [
          {
            loanItemId: loanBefore.items[0].id,
            accessoriesStatus: 'complete',
            condition: 'good',
            note: 'Kiểm tra tốt, đủ phụ kiện.',
          },
        ],
      });

      assert.equal(afterFirstReturn.status, 'borrowed');
      assert.equal(afterFirstReturn.summary.returnedUnits, 1);
      assert.equal(afterFirstReturn.summary.unreturnedUnits, 1);

      const eqAfterFirst = ctx.repository.findEquipment('TB-001');
      assert.equal(eqAfterFirst.available, 3); // Tồn khả dụng tăng đúng +1!
      assert.equal(eqAfterFirst.maintenanceCount, 0);

      // Trả lại chiếc CAM-001 đã trả -> lỗi xung đột 409
      assert.throws(
        () => ctx.service.returnLoanItems(ctx.staff, 1, {
          items: [{ loanItemId: loanBefore.items[0].id, accessoriesStatus: 'complete', condition: 'good', note: '' }],
        }),
        { status: 409 }
      );

      // Trả chiếc hỏng nhưng không ghi mô tả -> lỗi 400
      assert.throws(
        () => ctx.service.returnLoanItems(ctx.staff, 1, {
          items: [{ loanItemId: loanBefore.items[1].id, accessoriesStatus: 'complete', condition: 'damaged', note: '   ' }],
        }),
        { status: 400 }
      );

      // Bước 2: Trả chiếc còn lại CAM-002 trong tình trạng hỏng
      const afterSecondReturn = ctx.service.returnLoanItems(ctx.staff, 1, {
        items: [
          {
            loanItemId: loanBefore.items[1].id,
            accessoriesStatus: 'complete',
            condition: 'damaged',
            note: 'Kẹt màn trập và lỏng ngàm ống kính.',
          },
        ],
      });

      assert.equal(afterSecondReturn.status, 'returned'); // Phiếu hoàn tất!
      assert.ok(afterSecondReturn.returnedAt);
      assert.equal(afterSecondReturn.summary.returnedUnits, 2);
      assert.equal(afterSecondReturn.summary.unreturnedUnits, 0);
      assert.equal(afterSecondReturn.summary.damagedUnits, 1);

      const eqAfterSecond = ctx.repository.findEquipment('TB-001');
      assert.equal(eqAfterSecond.available, 3); // Tồn KHÔNG tăng thêm!
      assert.equal(eqAfterSecond.maintenanceCount, 1); // Tăng 1 chiếc bảo trì!

      // Kiểm tra danh sách bảo trì đầu ra cho Nam
      const maintenance = ctx.service.listMaintenance(ctx.staff);
      assert.equal(maintenance.length, 1);
      assert.equal(maintenance[0].unitCode, 'CAM-002');
      assert.equal(maintenance[0].loanId, 1);
      assert.equal(maintenance[0].issueType, 'damaged');
      assert.equal(maintenance[0].status, 'pending');
      assert.equal(maintenance[0].description, 'Kẹt màn trập và lỏng ngàm ống kính.');

      // Sinh viên không được xem danh sách bảo trì thủ kho
      assert.throws(() => ctx.service.listMaintenance(ctx.student), { status: 403 });
    } finally {
      ctx.cleanup();
    }
  });

  it('chiếc thiếu phụ kiện (dù không hỏng) vẫn chuyển bảo trì và tự đóng yêu cầu gia hạn đang chờ khi phiếu hoàn tất', () => {
    const ctx = createTempContext();
    try {
      const tb2Before = ctx.repository.findEquipment('TB-002');
      const loan4 = ctx.repository.findLoan(4);
      assert.equal(loan4.extensions[0].status, 'pending');

      const completed = ctx.service.returnLoanItems(ctx.staff, 4, {
        items: [
          {
            unitCode: 'GMB-002',
            accessoriesStatus: 'missing',
            condition: 'good',
            note: 'Thiếu cáp USB-C và chân đế mini.',
          },
        ],
      });

      assert.equal(completed.status, 'returned');
      assert.equal(completed.extensions[0].status, 'rejected');
      assert.equal(ctx.repository.findEquipment('TB-002').available, tb2Before.available);
      assert.equal(ctx.repository.findEquipment('TB-002').maintenanceCount, 1);

      const maintenance = ctx.service.listMaintenance(ctx.staff);
      assert.equal(maintenance[0].unitCode, 'GMB-002');
      assert.equal(maintenance[0].issueType, 'missing_accessories');
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Theo dõi quá hạn với phiếu trả một phần & kiểm tra quá hạn idempotent', () => {
  it('phiếu đã trả một phần nhưng còn chiếc chưa trả quá hạn vẫn báo quá hạn và chỉ gửi thông báo 1 lần', () => {
    const ctx = createTempContext();
    try {
      const loan1 = ctx.repository.findLoan(1);
      ctx.service.returnLoanItems(ctx.staff, 1, {
        items: [{ loanItemId: loan1.items[0].id, accessoriesStatus: 'complete', condition: 'good', note: '' }],
      });

      // Dịch đồng hồ sang quá hạn của phiếu #1 (và phiếu #2 vẫn đang quá hạn)
      ctx.setNow(new Date(Date.parse(loan1.dueAt) + 3_600_000));

      const dashboardStudent = ctx.service.dashboard(ctx.student);
      const updatedLoan1 = dashboardStudent.loans.find((item) => item.id === 1);
      assert.equal(updatedLoan1.summary.isOverdue, true);
      assert.equal(updatedLoan1.summary.unreturnedUnits, 1);

      const firstRun = ctx.service.checkOverdue(ctx.staff);
      assert.equal(firstRun.count, 2); // Phiếu #1 và #2

      // Chạy lần 2 liên tiếp -> không tạo thêm thông báo trùng
      const secondRun = ctx.service.checkOverdue(ctx.staff);
      assert.equal(secondRun.count, 0);
    } finally {
      ctx.cleanup();
    }
  });
});

describe('Kiểm thử tích hợp HTTP API toàn luồng', () => {
  it('thực thi đầy đủ tạo phiếu nhiều chiếc -> duyệt -> bàn giao -> gia hạn -> trả từng chiếc -> GET /api/maintenance', async () => {
    const ctx = createTempContext('2026-12-01T08:00:00.000Z');
    const server = createServer(createHttpHandler(ctx.service));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const request = async (path, { method = 'GET', role = 'student', payload } = {}) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Demo-Role': role },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      return { status: response.status, body: await response.json() };
    };

    try {
      // 1. Tạo phiếu nhiều thiết bị & đa nhóm (1 TB-001 imaging + 1 TB-004 storage)
      const created = await request('/api/loans', {
        method: 'POST',
        role: 'student',
        payload: {
          items: [
            { equipmentId: 'TB-001', quantity: 1 },
            { equipmentId: 'TB-004', quantity: 1 },
          ],
          purpose: 'Quay và sao lưu video báo cáo.',
        },
      });
      assert.equal(created.status, 201);
      const loanId = created.body.id;
      assert.equal(created.body.lines.length, 2);
      assert.equal(created.body.summary.policyDays, 3);

      // 2. Thủ kho duyệt phiếu
      const approved = await request(`/api/loans/${loanId}/actions`, {
        method: 'POST',
        role: 'staff',
        payload: { action: 'approve' },
      });
      assert.equal(approved.status, 200);
      assert.equal(approved.body.items.length, 2);

      // 3. Thủ kho xác nhận bàn giao từng chiếc
      const handed = await request(`/api/loans/${loanId}/handover`, {
        method: 'POST',
        role: 'staff',
        payload: {
          items: approved.body.items.map((item) => ({
            loanItemId: item.id,
            accessoriesOk: true,
            condition: 'good',
            note: 'Đủ phụ kiện.',
          })),
        },
      });
      assert.equal(handed.status, 200);
      assert.equal(handed.body.status, 'borrowed');
      assert.equal(handed.body.dueAt, '2026-12-04T08:00:00.000Z'); // 3 ngày!

      // 4. Sinh viên gửi gia hạn & thủ kho duyệt (+3 ngày -> 2026-12-07)
      const extReq = await request(`/api/loans/${loanId}/extensions`, {
        method: 'POST',
        role: 'student',
        payload: { reason: 'Cần thêm thời gian dựng phim.' },
      });
      assert.equal(extReq.status, 201);
      const extId = extReq.body.summary.pendingExtension.id;

      const extApproved = await request(`/api/loans/${loanId}/extensions/${extId}/review`, {
        method: 'POST',
        role: 'staff',
        payload: { decision: 'approve', reviewNote: 'OK' },
      });
      assert.equal(extApproved.status, 200);
      assert.equal(extApproved.body.dueAt, '2026-12-07T08:00:00.000Z');

      // 5. Nhận trả từng chiếc: chiếc 1 tốt, chiếc 2 hỏng
      const ret1 = await request(`/api/loans/${loanId}/returns`, {
        method: 'POST',
        role: 'staff',
        payload: {
          items: [{ loanItemId: handed.body.items[0].id, accessoriesStatus: 'complete', condition: 'good', note: '' }],
        },
      });
      assert.equal(ret1.status, 200);
      assert.equal(ret1.body.status, 'borrowed');

      const ret2 = await request(`/api/loans/${loanId}/returns`, {
        method: 'POST',
        role: 'staff',
        payload: {
          items: [{
            loanItemId: handed.body.items[1].id,
            accessoriesStatus: 'missing',
            condition: 'damaged',
            note: 'Cổng USB-C lỏng và thiếu cáp kết nối.',
          }],
        },
      });
      assert.equal(ret2.status, 200);
      assert.equal(ret2.body.status, 'returned');

      // 6. Kiểm tra API GET /api/maintenance
      const forbiddenMaint = await request('/api/maintenance', { role: 'student' });
      assert.equal(forbiddenMaint.status, 403);

      const maint = await request('/api/maintenance', { role: 'staff' });
      assert.equal(maint.status, 200);
      assert.equal(maint.body.length, 1);
      assert.equal(maint.body[0].issueType, 'both');
      assert.equal(maint.body[0].loanId, loanId);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      ctx.cleanup();
    }
  });
});
