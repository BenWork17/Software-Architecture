import {
  AppError,
  LoanRequestAdapter,
  LoanStateFactory,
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

/**
 * Facade Pattern - Cung cấp giao diện nghiệp vụ đơn giản, thống nhất cho tầng HTTP (Controller),
 * che giấu sự phối hợp giữa State, Strategy, Adapter, Factory Method, Observer và kho dữ liệu (MongoDB / SQLite).
 * Dependency Injection - Nhận các phụ thuộc (repository, events, clock) qua constructor.
 */
export class LoanService {
  #repository;
  #events;
  #clock;

  constructor(repository, events, clock = () => new Date()) {
    this.#repository = repository;
    this.#events = events;
    this.#clock = clock;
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

  async getLoan(user, id) {
    const loan = await this.#visibleLoan(user, id);
    const history = await this.#repository.listLoanHistory(id);
    return { ...this.#enrichLoan(loan, user), history };
  }

  async getDemoUser(role) {
    return this.#repository.getDemoUser(role);
  }

  async dashboard(user) {
    const [equipment, loans, notifications, maintenance] = await Promise.all([
      this.#repository.listEquipment(),
      this.#repository.listLoans(user),
      this.#repository.listNotifications(user.id),
      ['staff', 'admin'].includes(user.role) ? this.#repository.listMaintenanceRecords() : [],
    ]);

    return {
      user,
      equipment,
      loans: loans.map((loan) => this.#enrichLoan(loan, user)),
      notifications,
      maintenance,
    };
  }

  async listMaintenance(user) {
    if (!['staff', 'admin'].includes(user.role)) {
      throw new AppError(403, 'Chỉ thủ kho và quản trị viên có quyền xem danh sách thiết bị chờ bảo trì.');
    }
    return this.#repository.listMaintenanceRecords();
  }

  async requestLoan(user, input) {
    if (user.role !== 'student') {
      throw new AppError(403, 'Chỉ sinh viên có thể gửi yêu cầu mượn.');
    }

    const { purpose, lines } = LoanRequestAdapter.adapt(input);

    return this.#repository.transaction(async () => {
      for (const line of lines) {
        const equipment = await this.#repository.findEquipment(line.equipmentId);
        if (!equipment) throw new AppError(404, `Không tìm thấy thiết bị ${line.equipmentId}.`);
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
      await this.#repository.addLoanHistory({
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
      const status = nextLoanStatus(loan, action, user);
      const note = readActionNote(action, payload.note);
      const now = this.#clock();
      const occurredAt = now.toISOString();

      if (action === 'approve') {
        const lines = loan.lines.length
          ? loan.lines
          : [{ equipmentId: loan.equipmentId, equipmentName: loan.equipmentName, quantity: 1 }];
        const allocations = [];

        for (const line of lines) {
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

        await this.#repository.reserveLoanUnits(id, allocations, occurredAt);
      }

      if (action === 'cancel' && loan.status === 'approved') {
        await this.#repository.releaseReservedUnits(id, occurredAt);
      }

      await this.#repository.updateLoan(id, status, occurredAt, loan.dueAt);
      await this.#repository.addLoanHistory({
        id,
        actorId: user.id,
        action,
        fromStatus: loan.status,
        toStatus: status,
        note,
        occurredAt,
      });
      const changedLoan = await this.#repository.findLoan(id);
      if (action !== 'cancel' || loan.status === 'approved') {
        await this.#events.publish({ type: status, loan: changedLoan, occurredAt });
      }
      return this.#enrichLoan(changedLoan, user);
    });
  }

  async handoverLoan(user, id, payload = {}) {
    return this.#repository.transaction(async () => {
      const loan = await this.#visibleLoan(user, id);

      LoanStateFactory.create(loan.status).handover(loan, user);
      const inspections = validateHandoverInput(loan, payload);

      const now = this.#clock();
      const occurredAt = now.toISOString();
      const dueAt = calculateDueDate(loanCategories(loan), now);

      await this.#repository.recordHandover(id, inspections, user.id, dueAt, occurredAt);
      await this.#repository.addLoanHistory({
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
      await this.#repository.addLoanHistory({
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
      await this.#repository.addLoanHistory({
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

    if (user.role !== 'staff') {
      throw new AppError(403, 'Chỉ thủ kho có quyền duyệt hoặc từ chối yêu cầu gia hạn.');
    }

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
      await this.#repository.addLoanHistory({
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

  async checkOverdue(user) {
    if (user.role !== 'staff') throw new AppError(403, 'Chỉ nhân viên có thể kiểm tra quá hạn.');

    const occurredAt = this.#clock().toISOString();
    return this.#repository.transaction(async () => {
      const loans = await this.#repository.findOverdueWithoutNotice(occurredAt);
      for (const loan of loans) await this.#events.publish({ type: 'overdue', loan, occurredAt });
      return { count: loans.length };
    });
  }

  async markAllRead(user) {
    return { count: await this.#repository.markAllRead(user.id, this.#clock().toISOString()) };
  }
}
