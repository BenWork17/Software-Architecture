import { AppError } from './errors.js';

function assertRole(expectedRole, loan, user, message = 'Bạn không có quyền thực hiện thao tác này.') {
  const allowed = expectedRole === user.role && (expectedRole !== 'student' || loan.borrowerId === user.id);
  if (!allowed) throw new AppError(403, message);
}

/**
 * State Pattern - Abstract State cho vòng đời của một phiếu mượn.
 * Mặc định từ chối mọi thao tác không hợp lệ ở trạng thái hiện tại bằng lỗi 409.
 */
export class LoanState {
  constructor(name) {
    this.name = name;
  }

  availableActions(_loan, _user) {
    return [];
  }

  #denyTransition(message = 'Phiếu đã đổi trạng thái hoặc không hỗ trợ thao tác này.') {
    throw new AppError(409, message);
  }

  approve(_loan, _user) {
    return this.#denyTransition();
  }

  reject(_loan, _user) {
    return this.#denyTransition();
  }

  cancel(_loan, _user) {
    return this.#denyTransition();
  }

  handover(_loan, _user) {
    return this.#denyTransition();
  }

  returnItems(_loan, _user) {
    return this.#denyTransition();
  }

  requestExtension(loan, user) {
    assertRole('student', loan, user, 'Chỉ sinh viên mượn phiếu này mới có thể gửi yêu cầu gia hạn.');
    return this.#denyTransition('Chỉ có thể xin gia hạn đối với phiếu đang mượn và còn thiết bị chưa trả.');
  }

  reviewExtension(loan, user) {
    assertRole('staff', loan, user, 'Chỉ thủ kho có quyền duyệt hoặc từ chối yêu cầu gia hạn.');
    return this.#denyTransition('Phiếu không còn ở trạng thái đang mượn để duyệt gia hạn.');
  }
}

export class PendingState extends LoanState {
  constructor() {
    super('pending');
  }

  availableActions(loan, user) {
    if (user.role === 'staff') return ['approve', 'reject'];
    if (user.role === 'student' && loan.borrowerId === user.id) return ['cancel'];
    return [];
  }

  approve(loan, user) {
    assertRole('staff', loan, user);
    return 'approved';
  }

  reject(loan, user) {
    assertRole('staff', loan, user);
    return 'rejected';
  }

  cancel(loan, user) {
    assertRole('student', loan, user);
    return 'cancelled';
  }
}

export class ApprovedState extends LoanState {
  constructor() {
    super('approved');
  }

  availableActions(_loan, user) {
    return user.role === 'staff' ? ['handover', 'cancel'] : [];
  }

  handover(loan, user) {
    assertRole('staff', loan, user);
    return 'borrowed';
  }

  cancel(loan, user) {
    assertRole('staff', loan, user);
    return 'cancelled';
  }
}

export class BorrowedState extends LoanState {
  constructor() {
    super('borrowed');
  }

  availableActions(_loan, user) {
    return user.role === 'staff' ? ['return'] : [];
  }

  returnItems(loan, user) {
    assertRole('staff', loan, user);
    return 'returned';
  }

  requestExtension(loan, user) {
    assertRole('student', loan, user, 'Chỉ sinh viên mượn phiếu này mới có thể gửi yêu cầu gia hạn.');
    return 'borrowed';
  }

  reviewExtension(loan, user) {
    assertRole('staff', loan, user, 'Chỉ thủ kho có quyền duyệt hoặc từ chối yêu cầu gia hạn.');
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

export function availableLoanActions(loan, user) {
  return LoanStateFactory.create(loan.status).availableActions(loan, user);
}

export function transitionLoanState(loan, action, user) {
  if (typeof action !== 'string' || !Object.hasOwn(ACTION_METHODS, action)) {
    throw new AppError(400, 'Thao tác không hợp lệ.');
  }

  const state = LoanStateFactory.create(loan.status);
  return state[ACTION_METHODS[action]](loan, user);
}
