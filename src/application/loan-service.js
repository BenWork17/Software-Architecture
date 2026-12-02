import { AppError, availableLoanActions, calculateDueDate, nextLoanStatus } from '../domain/loans.js';

function readItems(input) {
  const items = input.items === undefined ? [{ equipmentId: input.equipmentId, quantity: 1 }] : input.items;
  if (!Array.isArray(items) || items.length === 0) throw new AppError(400, 'Chọn ít nhất một loại thiết bị.');

  const seen = new Set();
  return items.map((item) => {
    const equipmentId = typeof item?.equipmentId === 'string' ? item.equipmentId.trim() : '';
    const quantity = item?.quantity;
    if (!equipmentId || !Number.isSafeInteger(quantity) || quantity < 1) {
      throw new AppError(400, 'Mỗi dòng cần có mã thiết bị và số lượng nguyên lớn hơn 0.');
    }
    if (seen.has(equipmentId)) throw new AppError(400, 'Mỗi loại thiết bị chỉ xuất hiện một lần trên phiếu.');
    seen.add(equipmentId);
    return { equipmentId, quantity };
  });
}

function insufficientStock(item, available) {
  return new AppError(409, `${item.equipmentName} (${item.equipmentId}): cần ${item.quantity}, còn ${available}.`);
}

function readNote(action, note) {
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
      loans: this.#repository.listLoans(user).map((loan) => this.#withActions(loan, user)),
      notifications: this.#repository.listNotifications(user.id),
    };
  }

  requestLoan(user, input) {
    if (user.role !== 'student') throw new AppError(403, 'Chỉ sinh viên có thể gửi yêu cầu mượn.');
    const { purpose } = input;

    if (typeof purpose !== 'string' || !purpose.trim() || purpose.trim().length > 240) {
      throw new AppError(400, 'Nhập mục đích mượn từ 1 đến 240 ký tự.');
    }
    const items = readItems(input);

    return this.#repository.transaction(() => {
      for (const item of items) {
        const equipment = this.#repository.findEquipment(item.equipmentId);
        if (!equipment) throw new AppError(404, `Không tìm thấy thiết bị ${item.equipmentId}.`);
        if (equipment.available < item.quantity) {
          throw insufficientStock({ ...item, equipmentName: equipment.name }, equipment.available);
        }
      }

      const occurredAt = this.#clock().toISOString();
      const id = this.#repository.addLoan({ items, borrowerId: user.id, purpose: purpose.trim(), createdAt: occurredAt });
      this.#repository.addLoanHistory({
        id, actorId: user.id, action: 'request', toStatus: 'pending', occurredAt,
      });
      return this.#withActions(this.#repository.findLoan(id), user);
    });
  }

  #withActions(loan, user) {
    return { ...loan, actions: availableLoanActions(loan, user) };
  }

  #visibleLoan(user, id) {
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
      throw new AppError(404, 'Không tìm thấy phiếu mượn.');
    }

    const loan = this.#repository.findLoan(id);
    if (!loan || (user.role === 'student' && loan.borrowerId !== user.id)) {
      throw new AppError(404, 'Không tìm thấy phiếu mượn.');
    }
    return loan;
  }

  getLoan(user, id) {
    const loan = this.#visibleLoan(user, id);
    return { ...this.#withActions(loan, user), history: this.#repository.listLoanHistory(id) };
  }

  changeLoan(user, id, action, note) {
    return this.#repository.transaction(() => {
      const loan = this.#visibleLoan(user, id);
      const status = nextLoanStatus(loan, action, user);
      const description = readNote(action, note);
      const now = this.#clock();
      const occurredAt = now.toISOString();

      if (action === 'approve') {
        for (const item of loan.items) {
          const codes = this.#repository.availableUnitCodes(item.equipmentId, item.quantity);
          if (codes.length < item.quantity) throw insufficientStock(item, codes.length);
          this.#repository.allocateUnits(id, item.equipmentId, codes);
        }
      }
      if (action === 'return' || (action === 'cancel' && loan.status === 'approved')) {
        this.#repository.releaseUnits(id, occurredAt);
      }

      const dueAt = action === 'handover'
        ? loan.items.map(({ category }) => calculateDueDate(category, now)).sort()[0]
        : loan.dueAt;
      this.#repository.updateLoan(id, status, occurredAt, dueAt);
      this.#repository.addLoanHistory({
        id, actorId: user.id, action, fromStatus: loan.status, toStatus: status, note: description, occurredAt,
      });
      const changedLoan = this.#repository.findLoan(id);
      if (action !== 'cancel' || loan.status === 'approved') {
        this.#events.publish({ type: status, loan: changedLoan, occurredAt });
      }
      return this.#withActions(changedLoan, user);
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
