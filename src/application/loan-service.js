import { AppError, calculateDueDate, nextLoanStatus } from '../domain/loans.js';

export class LoanService {
  #repository;
  #events;
  #clock;

  constructor(repository, events, clock = () => new Date()) {
    this.#repository = repository;
    this.#events = events;
    this.#clock = clock;
  }

  getDemoUser(role) {
    return this.#repository.getDemoUser(role);
  }

  dashboard(user) {
    return {
      user,
      equipment: this.#repository.listEquipment(),
      loans: this.#repository.listLoans(user),
      notifications: this.#repository.listNotifications(user.id),
    };
  }

  requestLoan(user, input) {
    if (user.role !== 'student') throw new AppError(403, 'Chỉ sinh viên có thể gửi yêu cầu mượn.');
    const { equipmentId, purpose } = input;

    if (typeof equipmentId !== 'string' || typeof purpose !== 'string' || !purpose.trim() || purpose.trim().length > 240) {
      throw new AppError(400, 'Chọn thiết bị và nhập mục đích mượn từ 1 đến 240 ký tự.');
    }

    return this.#repository.transaction(() => {
      const equipment = this.#repository.findEquipment(equipmentId);
      if (!equipment) throw new AppError(404, 'Không tìm thấy thiết bị.');
      if (equipment.available < 1) throw new AppError(409, 'Thiết bị hiện đã hết.');

      return this.#repository.addLoan({
        equipmentId,
        borrowerId: user.id,
        purpose: purpose.trim(),
        createdAt: this.#clock().toISOString(),
      });
    });
  }

  changeLoan(user, id, action) {
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
      throw new AppError(404, 'Không tìm thấy phiếu mượn.');
    }

    return this.#repository.transaction(() => {
      const loan = this.#repository.findLoan(id);
      if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
        throw new AppError(404, 'Không tìm thấy phiếu mượn.');
      }

      const status = nextLoanStatus(loan, action, user);
      if (action === 'approve' && this.#repository.findEquipment(loan.equipmentId).available < 1) {
        throw new AppError(409, 'Thiết bị đã hết. Hãy kiểm tra lại khi có thiết bị được trả.');
      }

      const now = this.#clock();
      const occurredAt = now.toISOString();
      const dueAt = action === 'handover' ? calculateDueDate(loan.category, now) : loan.dueAt;
      this.#repository.updateLoan(id, status, occurredAt, dueAt);
      const changedLoan = this.#repository.findLoan(id);
      this.#events.publish({ type: status, loan: changedLoan, occurredAt });
      return changedLoan;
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
