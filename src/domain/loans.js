export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const states = {
  pending: {
    approve: { role: 'staff', status: 'approved' },
    reject: { role: 'staff', status: 'rejected' },
    cancel: { role: 'student', status: 'cancelled' },
  },
  approved: {
    handover: { role: 'staff', status: 'borrowed' },
    cancel: { role: 'staff', status: 'cancelled' },
  },
  borrowed: { return: { role: 'staff', status: 'returned' } },
  returned: {},
  rejected: {},
  cancelled: {},
};

const knownActions = new Set(Object.values(states).flatMap((rules) => Object.keys(rules)));

function canApply(rule, loan, user) {
  return rule.role === user.role && (user.role !== 'student' || loan.borrowerId === user.id);
}

export function availableLoanActions(loan, user) {
  return Object.entries(states[loan.status]).filter(([, rule]) => canApply(rule, loan, user))
    .map(([action]) => action);
}

export function nextLoanStatus(loan, action, user) {
  if (!knownActions.has(action)) throw new AppError(400, 'Thao tác không hợp lệ.');

  const rule = states[loan.status][action];
  if (!rule) throw new AppError(409, 'Phiếu đã đổi trạng thái hoặc không hỗ trợ thao tác này.');
  if (!canApply(rule, loan, user)) throw new AppError(403, 'Bạn không có quyền thực hiện thao tác này.');
  return rule.status;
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
