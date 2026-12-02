const messages = {
  approved: (name) => ['Phiếu đã được duyệt', `Bạn có thể đến kho để nhận ${name}.`],
  rejected: (name) => ['Phiếu bị từ chối', `Yêu cầu mượn ${name} đã bị từ chối.`],
  borrowed: (name) => ['Đã bàn giao thiết bị', `Bạn đã nhận ${name}. Xem hạn trả trong phiếu mượn.`],
  returned: (name) => ['Đã ghi nhận trả thiết bị', `Phiếu mượn ${name} đã hoàn tất.`],
  cancelled: (name) => ['Phiếu mượn đã được hủy', `Yêu cầu mượn ${name} đã được hủy.`],
  overdue: (name) => ['Thiết bị đã quá hạn', `${name} đã đến hạn trả. Vui lòng liên hệ kho thiết bị.`],
};

export class LoanEvents {
  #observers = new Set();

  subscribe(observer) {
    this.#observers.add(observer);
    return () => this.#observers.delete(observer);
  }

  publish(event) {
    for (const observer of this.#observers) observer(event);
  }
}

export function notificationObserver(repository) {
  return ({ type, loan, occurredAt }) => {
    const describe = messages[type];
    if (!describe) return false;
    const equipment = loan.items.map(({ equipmentName, quantity }) =>
      quantity === 1 ? equipmentName : `${equipmentName} ×${quantity}`).join(', ');
    const [title, message] = describe(equipment);
    return repository.addNotification({
      userId: loan.borrowerId,
      loanId: loan.id,
      type,
      title,
      message,
      createdAt: occurredAt,
    });
  };
}
