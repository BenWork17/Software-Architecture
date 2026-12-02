import {
  AppError,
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

function assertPositiveId(id, notFoundMessage) {
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
    throw new AppError(404, notFoundMessage);
  }
}

export class LoanService {
  #repository;
  #events;
  #clock;

  constructor(repository, events, clock = () => new Date()) {
    this.#repository = repository;
    this.#events = events;
    this.#clock = clock;
  }

  get repository() {
    return this.#repository;
  }

  get clock() {
    return this.#clock;
  }

  #enrichLoan(loan) {
    return {
      ...loan,
      summary: summarizeLoan(loan, this.#clock()),
    };
  }

  getDemoUser(role) {
    return this.#repository.getDemoUser(role);
  }

  dashboard(user) {
    return {
      user,
      equipment: this.#repository.listEquipment(),
      loans: this.#repository.listLoans(user).map((loan) => this.#enrichLoan(loan)),
      notifications: this.#repository.listNotifications(user.id),
      maintenance: user.role === 'staff' ? this.#repository.listMaintenanceRecords() : [],
    };
  }

  listMaintenance(user) {
    if (user.role !== 'staff') {
      throw new AppError(403, 'Chỉ thủ kho có quyền xem danh sách thiết bị chờ bảo trì.');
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

      const created = this.#repository.addLoan({
        borrowerId: user.id,
        purpose,
        lines,
        createdAt: this.#clock().toISOString(),
      });
      return this.#enrichLoan(created);
    });
  }

  changeLoan(user, id, action, payload = {}) {
    if (action === 'handover') return this.handoverLoan(user, id, payload);
    if (action === 'return') return this.returnLoanItems(user, id, payload);

    assertPositiveId(id, 'Không tìm thấy phiếu mượn.');

    return this.#repository.transaction(() => {
      const loan = this.#repository.findLoan(id);
      if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
        throw new AppError(404, 'Không tìm thấy phiếu mượn.');
      }

      const status = nextLoanStatus(loan, action, user);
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
              `Thiết bị ${line.equipmentName} không đủ tồn khả dụng (cần ${line.quantity}, hiện còn ${availableUnits.length}).`
            );
          }
          for (const unit of availableUnits) {
            allocations.push({ equipmentId: line.equipmentId, unitId: unit.id });
          }
        }

        this.#repository.reserveLoanUnits(id, allocations, occurredAt);
      }

      this.#repository.updateLoan(id, status, occurredAt, loan.dueAt);
      const changedLoan = this.#repository.findLoan(id);
      this.#events.publish({ type: status, loan: changedLoan, occurredAt });
      return this.#enrichLoan(changedLoan);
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
      const changedLoan = this.#repository.findLoan(id);
      this.#events.publish({ type: 'borrowed', loan: changedLoan, occurredAt });
      return this.#enrichLoan(changedLoan);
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

      this.#events.publish({
        type: remaining === 0 ? 'returned' : 'item_returned',
        loan: changedLoan,
        returnedItems: entries,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan);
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
      this.#events.publish({
        type: 'extension_requested',
        loan: changedLoan,
        extension,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan);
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
      this.#events.publish({
        type: status === 'approved' ? 'extension_approved' : 'extension_rejected',
        loan: changedLoan,
        extension: updatedExtension,
        occurredAt,
      });
      return this.#enrichLoan(changedLoan);
    });
  }

  checkOverdue(user) {
    if (user.role !== 'staff') throw new AppError(403, 'Chỉ nhân viên có thể kiểm tra quá hạn.');

    const occurredAt = this.#clock().toISOString();
    return this.#repository.transaction(() => {
      const loans = this.#repository.findOverdueWithoutNotice(occurredAt);
      for (const loan of loans) this.#events.publish({ type: 'overdue', loan, occurredAt });
      return { count: loans.length };
    });
  }

  markAllRead(user) {
    return { count: this.#repository.markAllRead(user.id, this.#clock().toISOString()) };
  }
}
