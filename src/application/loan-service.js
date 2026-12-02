import { resolveDashboardStrategy } from '../domain/dashboard-strategies.js';
import {
  AppError,
  availableLoanActions,
  calculateDueDate,
  loanCategories,
  nextLoanStatus,
  normalizeLoanRequestInput,
  summarizeLoan,
  validateExtensionRequest,
  validateExtensionReview,
  validateHandoverInput,
  validateReturnInput,
} from '../domain/loans.js';
import { ReminderService } from './reminder-service.js';
import { ReportService } from './report-service.js';

function assertPositiveId(id, notFoundMessage) {
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
    throw new AppError(404, notFoundMessage);
  }
}

function readActionNote(action, note) {
  if (note != null && (typeof note !== 'string' || note.trim().length > 240)) {
    throw new AppError(400, 'Ghi chú tối đa 240 ký tự.');
  }
  const trimmed = note?.trim() || null;
  if (action === 'reject' && !trimmed) throw new AppError(400, 'Vui lòng nhập lý do từ chối.');
  return trimmed;
}

export class LoanService {
  #repository;
  #events;
  #clock;
  #reminders;
  #reports;

  constructor(repository, events, clock = () => new Date()) {
    this.#repository = repository;
    this.#events = events;
    this.#clock = clock;
    this.#reminders = new ReminderService(repository, events, clock);
    this.#reports = new ReportService(repository, clock);
  }

  get reminders() {
    return this.#reminders;
  }

  get reports() {
    return this.#reports;
  }

  get repository() {
    return this.#repository;
  }

  get clock() {
    return this.#clock;
  }

  #enrichLoan(loan, user) {
    return {
      ...loan,
      summary: summarizeLoan(loan, this.#clock()),
      actions: availableLoanActions(loan, user),
    };
  }

  #visibleLoan(user, id) {
    assertPositiveId(id, 'Không tìm thấy phiếu mượn.');
    const loan = this.#repository.findLoan(id);
    if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
      throw new AppError(404, 'Không tìm thấy phiếu mượn.');
    }
    return loan;
  }

  getLoan(user, id) {
    const loan = this.#visibleLoan(user, id);
    return { ...this.#enrichLoan(loan, user), history: this.#repository.listLoanHistory(id) };
  }

  getDemoUser(role) {
    return this.#repository.getDemoUser(role);
  }

  dashboard(user) {
    const equipment = this.#repository.listEquipment();
    const loans = this.#repository.listLoans(user).map((loan) => this.#enrichLoan(loan, user));
    const notifications = this.#repository.listNotifications(user.id);
    const unreadNotifications = this.#repository.countUnreadNotifications(user.id);
    const maintenance = ['staff', 'admin'].includes(user.role)
      ? this.#repository.listMaintenanceRecords()
      : [];
    const roleDashboard = resolveDashboardStrategy(user.role).build({
      user,
      equipment,
      loans,
      notifications,
      maintenance,
      now: this.#clock(),
    });

    return {
      user,
      equipment,
      loans,
      notifications,
      unreadNotifications,
      maintenance,
      roleDashboard,
    };
  }

  listMaintenance(user) {
    if (!['staff', 'admin'].includes(user.role)) {
      throw new AppError(403, 'Chỉ thủ kho và quản trị viên có quyền xem danh sách thiết bị chờ bảo trì.');
    }
    return this.#repository.listMaintenanceRecords();
  }

  requestLoan(user, input) {
    if (user.role !== 'student') {
      throw new AppError(403, 'Chỉ sinh viên có thể gửi yêu cầu mượn.');
    }

    const { purpose, lines } = normalizeLoanRequestInput(input);

    return this.#repository.transaction(() => {
      for (const line of lines) {
        const equipment = this.#repository.findEquipment(line.equipmentId);
        if (!equipment) throw new AppError(404, `Không tìm thấy thiết bị ${line.equipmentId}.`);
        if (equipment.isBorrowingPaused) {
          throw new AppError(409, `Thiết bị ${equipment.name} hiện đang tạm ngừng cho mượn.`);
        }
        if (equipment.available < line.quantity) {
          throw new AppError(
            409,
            equipment.available < 1
              ? `Thiết bị ${equipment.name} hiện đã hết.`
              : `Thiết bị ${equipment.name} chỉ còn ${equipment.available} chiếc khả dụng.`
          );
        }
      }

      const occurredAt = this.#clock().toISOString();
      const created = this.#repository.addLoan({
        borrowerId: user.id,
        purpose,
        lines,
        createdAt: occurredAt,
      });
      this.#repository.addLoanHistory({
        id: created.id, actorId: user.id, action: 'request', toStatus: 'pending', occurredAt,
      });
      return this.#enrichLoan(created, user);
    });
  }

  changeLoan(user, id, action, payload = {}) {
    if (action === 'handover') return this.handoverLoan(user, id, payload);
    if (action === 'return') return this.returnLoanItems(user, id, payload);

    return this.#repository.transaction(() => {
      const loan = this.#visibleLoan(user, id);
      const status = nextLoanStatus(loan, action, user);
      const note = readActionNote(action, payload.note ?? payload.reason);
      const now = this.#clock();
      const occurredAt = now.toISOString();

      if (action === 'approve') {
        const lines = loan.lines.length
          ? loan.lines
          : [{ equipmentId: loan.equipmentId, equipmentName: loan.equipmentName, quantity: 1 }];
        const allocations = [];

        for (const line of lines) {
          const equipment = this.#repository.findEquipment(line.equipmentId);
          if (equipment?.isBorrowingPaused) {
            throw new AppError(409, `Thiết bị ${equipment.name} hiện đang tạm ngừng cho mượn nên không thể duyệt phiếu.`);
          }
          const availableUnits = this.#repository.findAvailableUnits(line.equipmentId, line.quantity);
          if (availableUnits.length < line.quantity) {
            throw new AppError(
              409,
              `Thiết bị ${line.equipmentName} (${line.equipmentId}) không đủ tồn khả dụng (cần ${line.quantity}, hiện còn ${availableUnits.length}).`
            );
          }
          for (const unit of availableUnits) {
            allocations.push({ equipmentId: line.equipmentId, unitId: unit.id });
          }
        }

        this.#repository.reserveLoanUnits(id, allocations, occurredAt);
      }

      if (action === 'cancel' && loan.status === 'approved') this.#repository.releaseReservedUnits(id, occurredAt);
      this.#repository.updateLoan(id, status, occurredAt, loan.dueAt);
      this.#repository.addLoanHistory({
        id, actorId: user.id, action, fromStatus: loan.status, toStatus: status, note, occurredAt,
      });
      const changedLoan = this.#repository.findLoan(id);
      if (action !== 'cancel' || loan.status === 'approved') {
        this.#events.publish({
          type: status,
          loan: changedLoan,
          reason: note ?? '',
          occurredAt,
        });
      }
      return this.#enrichLoan(changedLoan, user);
    });
  }

  handoverLoan(user, id, payload = {}) {
    assertPositiveId(id, 'Không tìm thấy phiếu mượn.');

    return this.#repository.transaction(() => {
      const loan = this.#repository.findLoan(id);
      if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
        throw new AppError(404, 'Không tìm thấy phiếu mượn.');
      }

      nextLoanStatus(loan, 'handover', user);
      const inspections = validateHandoverInput(loan, payload);

      const now = this.#clock();
      const occurredAt = now.toISOString();
      const dueAt = calculateDueDate(loanCategories(loan), now);

      this.#repository.recordHandover(id, inspections, user.id, dueAt, occurredAt);
      this.#repository.addLoanHistory({
        id, actorId: user.id, action: 'handover', fromStatus: loan.status, toStatus: 'borrowed',
        note: readActionNote('handover', payload.note), occurredAt,
      });
      const changedLoan = this.#repository.findLoan(id);
      this.#events.publish({ type: 'borrowed', loan: changedLoan, occurredAt });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  returnLoanItems(user, id, payload = {}) {
    assertPositiveId(id, 'Không tìm thấy phiếu mượn.');

    return this.#repository.transaction(() => {
      const loan = this.#repository.findLoan(id);
      if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
        throw new AppError(404, 'Không tìm thấy phiếu mượn.');
      }

      nextLoanStatus(loan, 'return', user);
      const entries = validateReturnInput(loan, payload);

      const occurredAt = this.#clock().toISOString();
      const { remaining } = this.#repository.recordItemReturns(id, entries, user.id, occurredAt);
      const changedLoan = this.#repository.findLoan(id);
      this.#repository.addLoanHistory({
        id, actorId: user.id, action: remaining === 0 ? 'return' : 'partial_return', fromStatus: loan.status,
        toStatus: changedLoan.status, note: readActionNote('return', payload.note), occurredAt,
      });

      this.#events.publish({
        type: remaining === 0 ? 'returned' : 'item_returned',
        loan: changedLoan,
        returnedItems: entries,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  requestExtension(user, loanId, input = {}) {
    assertPositiveId(loanId, 'Không tìm thấy phiếu mượn.');

    return this.#repository.transaction(() => {
      const loan = this.#repository.findLoan(loanId);
      if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
        throw new AppError(404, 'Không tìm thấy phiếu mượn.');
      }

      const now = this.#clock();
      const occurredAt = now.toISOString();
      const validated = validateExtensionRequest(loan, input?.reason, user, now);

      const extension = this.#repository.addExtensionRequest({
        loanId,
        requestedBy: user.id,
        reason: validated.reason,
        extraDays: validated.extraDays,
        previousDueAt: validated.previousDueAt,
        proposedDueAt: validated.proposedDueAt,
        createdAt: occurredAt,
      });

      const changedLoan = this.#repository.findLoan(loanId);
      this.#repository.addLoanHistory({
        id: loanId, actorId: user.id, action: 'extension_request', fromStatus: loan.status,
        toStatus: changedLoan.status, note: validated.reason, occurredAt,
      });
      this.#events.publish({
        type: 'extension_requested',
        loan: changedLoan,
        extension,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  reviewExtension(user, loanId, extensionId, input = {}) {
    assertPositiveId(loanId, 'Không tìm thấy phiếu mượn.');
    assertPositiveId(extensionId, 'Không tìm thấy yêu cầu gia hạn.');

    if (user.role !== 'staff') {
      throw new AppError(403, 'Chỉ thủ kho có quyền duyệt hoặc từ chối yêu cầu gia hạn.');
    }

    return this.#repository.transaction(() => {
      const loan = this.#repository.findLoan(loanId);
      if (!loan) throw new AppError(404, 'Không tìm thấy phiếu mượn.');

      const extension = this.#repository.findExtension(loanId, extensionId);
      const { status, reviewNote } = validateExtensionReview(
        loan,
        extension,
        input?.decision,
        input?.reviewNote,
        user
      );

      const occurredAt = this.#clock().toISOString();
      const updatedExtension = this.#repository.reviewExtension({
        loanId,
        extensionId,
        status,
        reviewedBy: user.id,
        reviewNote,
        reviewedAt: occurredAt,
        newDueAt: extension.proposedDueAt,
      });

      const changedLoan = this.#repository.findLoan(loanId);
      this.#repository.addLoanHistory({
        id: loanId, actorId: user.id, action: status === 'approved' ? 'extension_approve' : 'extension_reject',
        fromStatus: loan.status, toStatus: changedLoan.status, note: reviewNote || null, occurredAt,
      });
      this.#events.publish({
        type: status === 'approved' ? 'extension_approved' : 'extension_rejected',
        loan: changedLoan,
        extension: updatedExtension,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  checkOverdue(user) {
    if (!['staff', 'admin'].includes(user.role)) {
      throw new AppError(403, 'Chỉ nhân viên có thể kiểm tra quá hạn.');
    }
    const { count } = this.#reminders.checkOverdue();
    return { count };
  }

  checkReminders(user) {
    if (!['staff', 'admin'].includes(user.role)) {
      throw new AppError(403, 'Chỉ thủ kho hoặc quản trị viên có thể kiểm tra nhắc hạn.');
    }
    return this.#reminders.runAllChecks();
  }

  listNotifications(user, { unreadOnly = false } = {}) {
    return {
      items: this.#repository.listNotifications(user.id, { unreadOnly }),
      unreadCount: this.#repository.countUnreadNotifications(user.id),
    };
  }

  markNotificationRead(user, notificationId) {
    assertPositiveId(notificationId, 'Không tìm thấy thông báo.');
    const notification = this.#repository.markNotificationRead(
      user.id,
      notificationId,
      this.#clock().toISOString()
    );
    if (!notification) {
      throw new AppError(404, 'Không tìm thấy thông báo.');
    }
    return {
      notification,
      unreadCount: this.#repository.countUnreadNotifications(user.id),
    };
  }

  markAllRead(user) {
    return { count: this.#repository.markAllRead(user.id, this.#clock().toISOString()) };
  }

  generateReport(user, filter = {}, format = 'json') {
    return this.#reports.generateReport(user, filter, format);
  }
}
