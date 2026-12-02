export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const states = {
  pending: { approve: 'approved', reject: 'rejected', cancel: 'cancelled' },
  approved: { handover: 'borrowed' },
  borrowed: { return: 'returned' },
  returned: {},
  rejected: {},
  cancelled: {},
};

const actionRoles = {
  approve: 'staff',
  reject: 'staff',
  handover: 'staff',
  return: 'staff',
  cancel: 'student',
};

export function nextLoanStatus(loan, action, user) {
  if (typeof action !== 'string' || !Object.hasOwn(actionRoles, action)) {
    throw new AppError(400, 'Thao tác không hợp lệ.');
  }

  if (actionRoles[action] !== user.role || (user.role === 'student' && loan.borrowerId !== user.id)) {
    throw new AppError(403, 'Bạn không có quyền thực hiện thao tác này.');
  }

  const nextStatus = states[loan.status][action];
  if (!nextStatus) throw new AppError(409, 'Phiếu đã đổi trạng thái hoặc không hỗ trợ thao tác này.');
  return nextStatus;
}

const days = (count) => (date) => new Date(date.getTime() + count * 86_400_000);
const shortLoan = days(3);
const standardLoan = days(7);

const dueDateStrategies = {
  imaging: shortLoan,
  audio: shortLoan,
  accessories: standardLoan,
  storage: standardLoan,
};

export function calculateDueDate(category, handedOverAt) {
  return dueDateStrategies[category](handedOverAt).toISOString();
}
