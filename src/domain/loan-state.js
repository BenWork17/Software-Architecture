import { AppError } from './errors.js';

const ACTION_ROLES = {
  approve: 'staff',
  reject: 'staff',
  handover: 'staff',
  return: 'staff',
  cancel: 'student',
  requestExtension: 'student',
  reviewExtension: 'staff',
};

function assertActionRole(action, loan, user) {
  if (ACTION_ROLES[action] !== user.role || (user.role === 'student' && loan.borrowerId !== user.id)) {
    throw new AppError(403, 'Bạn không có quyền thực hiện thao tác này.');
  }
}

/**
 * State Pattern - Abstract State cho vòng đời của một phiếu mượn.
 * Mặc định từ chối mọi thao tác không hợp lệ ở trạng thái hiện tại.
 */
export class LoanState {
  constructor(name) {
    this.name = name;
  }

  #denyTransition(action, loan, user, message = 'Phiếu đã đổi trạng thái hoặc không hỗ trợ thao tác này.') {
    assertActionRole(action, loan, user);
    throw new AppError(409, message);
  }

  approve(loan, user) {
    return this.#denyTransition('approve', loan, user);
  }

  reject(loan, user) {
    return this.#denyTransition('reject', loan, user);
  }

  cancel(loan, user) {
    return this.#denyTransition('cancel', loan, user);
  }

  handover(loan, user) {
    return this.#denyTransition('handover', loan, user);
  }

  returnItems(loan, user) {
    return this.#denyTransition('return', loan, user);
  }

  requestExtension(loan, user) {
    return this.#denyTransition(
      'requestExtension',
      loan,
      user,
      'Chỉ có thể xin gia hạn đối với phiếu đang mượn và còn thiết bị chưa trả.'
    );
  }

  reviewExtension(loan, user) {
    return this.#denyTransition(
      'reviewExtension',
      loan,
      user,
      'Phiếu không còn ở trạng thái đang mượn để duyệt gia hạn.'
    );
  }
}

export class PendingState extends LoanState {
  constructor() {
    super('pending');
  }

  approve(loan, user) {
    assertActionRole('approve', loan, user);
    return 'approved';
  }

  reject(loan, user) {
    assertActionRole('reject', loan, user);
    return 'rejected';
  }

  cancel(loan, user) {
    assertActionRole('cancel', loan, user);
    return 'cancelled';
  }
}

export class ApprovedState extends LoanState {
  constructor() {
    super('approved');
  }

  handover(loan, user) {
    assertActionRole('handover', loan, user);
    return 'borrowed';
  }
}

export class BorrowedState extends LoanState {
  constructor() {
    super('borrowed');
  }

  returnItems(loan, user) {
    assertActionRole('return', loan, user);
    return 'returned';
  }

  requestExtension(loan, user) {
    assertActionRole('requestExtension', loan, user);
    return 'borrowed';
  }

  reviewExtension(loan, user) {
    assertActionRole('reviewExtension', loan, user);
    return 'borrowed';
  }
}

export class ReturnedState extends LoanState {
  constructor() {
    super('returned');
  }
}

export class RejectedState extends LoanState {
  constructor() {
    super('rejected');
  }
}

export class CancelledState extends LoanState {
  constructor() {
    super('cancelled');
  }
}

/**
 * Factory Method - Khởi tạo đúng đối tượng Concrete State theo chuỗi trạng thái của phiếu.
 */
export class LoanStateFactory {
  static create(status) {
    switch (status) {
      case 'pending':
        return new PendingState();
      case 'approved':
        return new ApprovedState();
      case 'borrowed':
        return new BorrowedState();
      case 'returned':
        return new ReturnedState();
      case 'rejected':
        return new RejectedState();
      case 'cancelled':
        return new CancelledState();
      default:
        throw new AppError(409, `Trạng thái phiếu không hợp lệ: ${status}`);
    }
  }
}

export function createLoanState(status) {
  return LoanStateFactory.create(status);
}

const ACTION_METHODS = {
  approve: 'approve',
  reject: 'reject',
  cancel: 'cancel',
  handover: 'handover',
  return: 'returnItems',
};

export function transitionLoanState(loan, action, user) {
  if (typeof action !== 'string' || !Object.hasOwn(ACTION_METHODS, action)) {
    throw new AppError(400, 'Thao tác không hợp lệ.');
  }

  const state = LoanStateFactory.create(loan.status);
  return state[ACTION_METHODS[action]](loan, user);
}
