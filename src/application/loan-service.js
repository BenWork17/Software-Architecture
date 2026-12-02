import { resolveDashboardStrategy } from '../domain/dashboard-strategies.js';
import {
  AppError,
  LoanRequestAdapter,
  LoanStateFactory,
  MAX_NOTE_LENGTH,
  availableLoanActions,
  calculateDueDate,
  loanCategories,
  nextLoanStatus,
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
  if (note != null && (typeof note !== 'string' || note.trim().length > MAX_NOTE_LENGTH)) {
    throw new AppError(400, `Ghi chú tối đa ${MAX_NOTE_LENGTH} ký tự.`);
  }
  const trimmed = note?.trim() || null;
  if (action === 'reject' && !trimmed) {
    throw new AppError(400, 'Vui lòng nhập lý do từ chối.');
  }
  return trimmed;
}

/**
 * Facade Pattern - Cung cấp giao diện nghiệp vụ đơn giản, thống nhất cho tầng HTTP (Controller),
 * che giấu sự phối hợp giữa State, Strategy, Adapter, Factory Method, Observer và kho dữ liệu (MongoDB / SQLite).
 * Dependency Injection - Nhận các phụ thuộc (repository, events, clock) qua constructor.
 */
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

  // ---- Các hàm trợ giúp nội bộ ngắn gọn, tách bạch trách nhiệm ----

  #requireRole(user, allowedRoles, message) {
    if (!allowedRoles.includes(user.role)) throw new AppError(403, message);
  }

  #enrichLoan(loan, user) {
    return {
      ...loan,
      summary: summarizeLoan(loan, this.#clock()),
      actions: user ? availableLoanActions(loan, user) : [],
    };
  }

  async #visibleLoan(user, id) {
    assertPositiveId(id, 'Không tìm thấy phiếu mượn.');
    const loan = await this.#repository.findLoan(id);
    if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
      throw new AppError(404, 'Không tìm thấy phiếu mượn.');
    }
    return loan;
  }

  async #recordHistory({ id, actorId, action, fromStatus = null, toStatus, note = null, occurredAt }) {
    await this.#repository.addLoanHistory({ id, actorId, action, fromStatus, toStatus, note, occurredAt });
  }

  async #allocateAvailableUnits(loan) {
    const lines = loan.lines.length
      ? loan.lines
      : [{ equipmentId: loan.equipmentId, equipmentName: loan.equipmentName, quantity: 1 }];
    const allocations = [];

    for (const line of lines) {
      const equipment = await this.#repository.findEquipment(line.equipmentId);
      if (equipment?.isBorrowingPaused) {
        throw new AppError(409, `Thiết bị ${equipment.name} hiện đang tạm ngừng cho mượn nên không thể duyệt phiếu.`);
      }
      const availableUnits = await this.#repository.findAvailableUnits(line.equipmentId, line.quantity);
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
    return allocations;
  }

  // ---- 1. Tra cứu tổng quan, chi tiết phiếu và hàng đợi bảo trì ----

  async getLoan(user, id) {
    const loan = await this.#visibleLoan(user, id);
    const history = await this.#repository.listLoanHistory(id);
    return { ...this.#enrichLoan(loan, user), history };
  }

  async getDemoUser(role) {
    return this.#repository.getDemoUser(role);
  }

  async dashboard(user) {
    const [equipment, rawLoans, notifications, unreadNotifications, maintenance] = await Promise.all([
      this.#repository.listEquipment(),
      this.#repository.listLoans(user),
      this.#repository.listNotifications(user.id),
      this.#repository.countUnreadNotifications(user.id),
      ['staff', 'admin'].includes(user.role) ? this.#repository.listMaintenanceRecords() : [],
    ]);

    const loans = rawLoans.map((loan) => this.#enrichLoan(loan, user));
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

  async listMaintenance(user) {
    this.#requireRole(
      user,
      ['staff', 'admin'],
      'Chỉ thủ kho và quản trị viên có quyền xem danh sách thiết bị chờ bảo trì.'
    );
    return this.#repository.listMaintenanceRecords();
  }

  // ---- 2. Tạo phiếu và chuyển trạng thái cơ bản (duyệt, từ chối, hủy) ----

  async requestLoan(user, input) {
    this.#requireRole(user, ['student'], 'Chỉ sinh viên có thể gửi yêu cầu mượn.');
    const { purpose, lines } = LoanRequestAdapter.adapt(input);

    return this.#repository.transaction(async () => {
      for (const line of lines) {
        const equipment = await this.#repository.findEquipment(line.equipmentId);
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
      const created = await this.#repository.addLoan({
        borrowerId: user.id,
        purpose,
        lines,
        createdAt: occurredAt,
      });
      await this.#recordHistory({
        id: created.id,
        actorId: user.id,
        action: 'request',
        toStatus: 'pending',
        occurredAt,
      });
      return this.#enrichLoan(created, user);
    });
  }

  async changeLoan(user, id, action, payload = {}) {
    if (action === 'handover') return this.handoverLoan(user, id, payload);
    if (action === 'return') return this.returnLoanItems(user, id, payload);

    return this.#repository.transaction(async () => {
      const loan = await this.#visibleLoan(user, id);
      const nextStatus = nextLoanStatus(loan, action, user);
      const note = readActionNote(action, payload.note ?? payload.reason);
      const occurredAt = this.#clock().toISOString();

      if (action === 'approve') {
        const allocations = await this.#allocateAvailableUnits(loan);
        await this.#repository.reserveLoanUnits(id, allocations, occurredAt);
      }
      if (action === 'cancel' && loan.status === 'approved') {
        await this.#repository.releaseReservedUnits(id, occurredAt);
      }

      await this.#repository.updateLoan(id, nextStatus, occurredAt, loan.dueAt);
      await this.#recordHistory({
        id,
        actorId: user.id,
        action,
        fromStatus: loan.status,
        toStatus: nextStatus,
        note,
        occurredAt,
      });

      const changedLoan = await this.#repository.findLoan(id);
      if (action !== 'cancel' || loan.status === 'approved') {
        await this.#events.publish({
          type: nextStatus,
          loan: changedLoan,
          reason: note ?? '',
          occurredAt,
        });
      }
      return this.#enrichLoan(changedLoan, user);
    });
  }

  // ---- 3. Nghiệp vụ phân hệ Bảo: bàn giao, nhận trả từng chiếc và gia hạn ----

  async handoverLoan(user, id, payload = {}) {
    return this.#repository.transaction(async () => {
      const loan = await this.#visibleLoan(user, id);
      LoanStateFactory.create(loan.status).handover(loan, user);

      const inspections = validateHandoverInput(loan, payload);
      const now = this.#clock();
      const occurredAt = now.toISOString();
      const dueAt = calculateDueDate(loanCategories(loan), now);

      await this.#repository.recordHandover(id, inspections, user.id, dueAt, occurredAt);
      await this.#recordHistory({
        id,
        actorId: user.id,
        action: 'handover',
        fromStatus: loan.status,
        toStatus: 'borrowed',
        note: readActionNote('handover', payload.note),
        occurredAt,
      });

      const changedLoan = await this.#repository.findLoan(id);
      await this.#events.publish({ type: 'borrowed', loan: changedLoan, occurredAt });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  async returnLoanItems(user, id, payload = {}) {
    return this.#repository.transaction(async () => {
      const loan = await this.#visibleLoan(user, id);
      LoanStateFactory.create(loan.status).returnItems(loan, user);

      const entries = validateReturnInput(loan, payload);
      const occurredAt = this.#clock().toISOString();
      const { remaining } = await this.#repository.recordItemReturns(id, entries, user.id, occurredAt);

      const changedLoan = await this.#repository.findLoan(id);
      await this.#recordHistory({
        id,
        actorId: user.id,
        action: remaining === 0 ? 'return' : 'partial_return',
        fromStatus: loan.status,
        toStatus: changedLoan.status,
        note: readActionNote('return', payload.note),
        occurredAt,
      });

      await this.#events.publish({
        type: remaining === 0 ? 'returned' : 'item_returned',
        loan: changedLoan,
        returnedItems: entries,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  async requestExtension(user, loanId, input = {}) {
    return this.#repository.transaction(async () => {
      const loan = await this.#visibleLoan(user, loanId);
      const now = this.#clock();
      const occurredAt = now.toISOString();
      const validated = validateExtensionRequest(loan, input?.reason, user, now);

      const extension = await this.#repository.addExtensionRequest({
        loanId,
        requestedBy: user.id,
        reason: validated.reason,
        extraDays: validated.extraDays,
        previousDueAt: validated.previousDueAt,
        proposedDueAt: validated.proposedDueAt,
        createdAt: occurredAt,
      });

      const changedLoan = await this.#repository.findLoan(loanId);
      await this.#recordHistory({
        id: loanId,
        actorId: user.id,
        action: 'extension_request',
        fromStatus: loan.status,
        toStatus: changedLoan.status,
        note: validated.reason,
        occurredAt,
      });
      await this.#events.publish({
        type: 'extension_requested',
        loan: changedLoan,
        extension,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  async reviewExtension(user, loanId, extensionId, input = {}) {
    assertPositiveId(loanId, 'Không tìm thấy phiếu mượn.');
    assertPositiveId(extensionId, 'Không tìm thấy yêu cầu gia hạn.');
    this.#requireRole(user, ['staff'], 'Chỉ thủ kho có quyền duyệt hoặc từ chối yêu cầu gia hạn.');

    return this.#repository.transaction(async () => {
      const loan = await this.#repository.findLoan(loanId);
      if (!loan) throw new AppError(404, 'Không tìm thấy phiếu mượn.');

      const extension = await this.#repository.findExtension(loanId, extensionId);
      const { status, reviewNote } = validateExtensionReview(
        loan,
        extension,
        input?.decision,
        input?.reviewNote,
        user
      );

      const occurredAt = this.#clock().toISOString();
      const updatedExtension = await this.#repository.reviewExtension({
        loanId,
        extensionId,
        status,
        reviewedBy: user.id,
        reviewNote,
        reviewedAt: occurredAt,
        newDueAt: extension.proposedDueAt,
      });

      const changedLoan = await this.#repository.findLoan(loanId);
      await this.#recordHistory({
        id: loanId,
        actorId: user.id,
        action: status === 'approved' ? 'extension_approve' : 'extension_reject',
        fromStatus: loan.status,
        toStatus: changedLoan.status,
        note: reviewNote || null,
        occurredAt,
      });
      await this.#events.publish({
        type: status === 'approved' ? 'extension_approved' : 'extension_rejected',
        loan: changedLoan,
        extension: updatedExtension,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan, user);
    });
  }

  // ---- 4. Nhắc hạn, thông báo và báo cáo (phân hệ Vũ) ----

  async checkOverdue(user) {
    this.#requireRole(user, ['staff', 'admin'], 'Chỉ nhân viên có thể kiểm tra quá hạn.');
    const { count } = await this.#reminders.checkOverdue();
    return { count };
  }

  async checkReminders(user) {
    this.#requireRole(user, ['staff', 'admin'], 'Chỉ thủ kho hoặc quản trị viên có thể kiểm tra nhắc hạn.');
    return this.#reminders.runAllChecks();
  }

  async listNotifications(user, { unreadOnly = false } = {}) {
    const [items, unreadCount] = await Promise.all([
      this.#repository.listNotifications(user.id, { unreadOnly }),
      this.#repository.countUnreadNotifications(user.id),
    ]);
    return { items, unreadCount };
  }

  async markNotificationRead(user, notificationId) {
    assertPositiveId(notificationId, 'Không tìm thấy thông báo.');
    const notification = await this.#repository.markNotificationRead(
      user.id,
      notificationId,
      this.#clock().toISOString()
    );
    if (!notification) {
      throw new AppError(404, 'Không tìm thấy thông báo.');
    }
    return {
      notification,
      unreadCount: await this.#repository.countUnreadNotifications(user.id),
    };
  }

  async markAllRead(user) {
    return { count: await this.#repository.markAllRead(user.id, this.#clock().toISOString()) };
  }

  async generateReport(user, filter = {}, format = 'json') {
    return this.#reports.generateReport(user, filter, format);
  }
}
