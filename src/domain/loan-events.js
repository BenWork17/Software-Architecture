const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function formatDue(iso) {
  return iso ? dateFormatter.format(new Date(iso)) : '';
}

function loanTitle(loan) {
  if (!loan.lines?.length) return loan.equipmentName;
  return loan.lines
    .map((line) => (line.quantity > 1 ? `${line.equipmentName} (×${line.quantity})` : line.equipmentName))
    .join(', ');
}

/**
 * Factory Method - Khởi tạo nội dung thông báo phù hợp theo từng loại sự kiện nghiệp vụ.
 */
export class NotificationFactory {
  static create(event, staffId = 'demo-staff') {
    const { type, loan, extension, returnedItems } = event;
    const name = loanTitle(loan);

    switch (type) {
      case 'approved':
        return {
          userId: loan.borrowerId,
          eventKey: 'approved',
          title: 'Phiếu đã được duyệt',
          message: `Phiếu #${loan.id} (${name}) đã được giữ chỗ. Bạn có thể đến kho để nhận thiết bị.`,
        };
      case 'rejected':
        return {
          userId: loan.borrowerId,
          eventKey: 'rejected',
          title: 'Phiếu bị từ chối',
          message: `Yêu cầu mượn ${name} (phiếu #${loan.id}) đã bị từ chối.`,
        };
      case 'cancelled':
        return {
          userId: loan.borrowerId,
          eventKey: 'cancelled',
          title: 'Phiếu mượn đã được hủy',
          message: `Thủ kho đã hủy phiếu #${loan.id} (${name}).`,
        };
      case 'borrowed':
        return {
          userId: loan.borrowerId,
          eventKey: 'borrowed',
          title: 'Đã bàn giao thiết bị',
          message: `Bạn đã nhận ${name} (phiếu #${loan.id}). Hạn trả: ${formatDue(loan.dueAt)}.`,
        };
      case 'item_returned': {
        const codes = (returnedItems ?? []).map((item) => item.unitCode).join(', ');
        const maintenanceCodes = (returnedItems ?? [])
          .filter((item) => item.unitNextStatus === 'maintenance')
          .map((item) => item.unitCode);
        const remaining = loan.items.filter((item) => item.status === 'borrowed').length;
        const suffix = maintenanceCodes.length
          ? ` Thiết bị chuyển bảo trì: ${maintenanceCodes.join(', ')}.`
          : '';
        return {
          userId: loan.borrowerId,
          eventKey: `item_returned:${(returnedItems ?? []).map((item) => item.loanItemId).join(',')}`,
          title: 'Đã ghi nhận trả một phần thiết bị',
          message: `Phiếu #${loan.id} đã trả ${codes} (còn ${remaining} chiếc chưa trả).${suffix}`,
        };
      }
      case 'returned': {
        const maintenanceCodes = (loan.items ?? [])
          .filter((item) => item.status === 'returned_maintenance')
          .map((item) => item.unitCode);
        const suffix = maintenanceCodes.length
          ? ` Các thiết bị chuyển bảo trì: ${maintenanceCodes.join(', ')}.`
          : '';
        return {
          userId: loan.borrowerId,
          eventKey: 'returned',
          title: 'Đã hoàn tất trả thiết bị',
          message: `Phiếu #${loan.id} (${name}) đã hoàn tất nhận trả.${suffix}`,
        };
      }
      case 'overdue':
        return {
          userId: loan.borrowerId,
          eventKey: 'overdue',
          title: 'Thiết bị đã quá hạn',
          message: `Phiếu #${loan.id} (${name}) đã quá hạn trả (${formatDue(loan.dueAt)}). Vui lòng liên hệ kho thiết bị.`,
        };
      case 'extension_requested':
        return {
          userId: staffId,
          eventKey: `extension_requested:${extension.id}`,
          title: 'Có yêu cầu gia hạn mới',
          message: `${loan.borrowerName} xin gia hạn phiếu #${loan.id} (+${extension.extraDays} ngày): "${extension.reason}"`,
        };
      case 'extension_approved':
        return {
          userId: loan.borrowerId,
          eventKey: `extension_approved:${extension.id}`,
          title: 'Yêu cầu gia hạn được duyệt',
          message: `Phiếu #${loan.id} (${name}) được gia hạn thêm ${extension.extraDays} ngày. Hạn trả mới: ${formatDue(loan.dueAt)}.`,
        };
      case 'extension_rejected': {
        const note = extension.reviewNote ? ` Lý do: ${extension.reviewNote}` : '';
        return {
          userId: loan.borrowerId,
          eventKey: `extension_rejected:${extension.id}`,
          title: 'Yêu cầu gia hạn bị từ chối',
          message: `Yêu cầu gia hạn phiếu #${loan.id} (${name}) chưa được chấp thuận.${note}`,
        };
      }
      default:
        return null;
    }
  }
}

/**
 * Observer Pattern - Subject quản lý danh sách Observer và phát sự kiện nghiệp vụ.
 * Hỗ trợ cả Observer đồng bộ (SQLite) và bất đồng bộ (MongoDB).
 */
export class LoanEvents {
  #observers = new Set();

  subscribe(observer) {
    this.#observers.add(observer);
    return () => this.unsubscribe(observer);
  }

  unsubscribe(observer) {
    this.#observers.delete(observer);
  }

  async publish(event) {
    for (const observer of this.#observers) {
      if (typeof observer === 'function') await observer(event);
      else if (observer && typeof observer.update === 'function') await observer.update(event);
    }
  }
}

/**
 * Observer Pattern - Concrete Observer lắng nghe sự kiện phiếu mượn và ghi thông báo.
 * Chạy đồng bộ với SqliteRepository và trả Promise với MongoLoanRepository.
 */
export class NotificationObserver {
  #repository;

  constructor(repository) {
    this.#repository = repository;
  }

  update(event) {
    const maybeStaff = this.#repository.getDemoUser('staff');
    const persist = (staffUser) => {
      const staffId = staffUser?.id ?? 'demo-staff';
      const notice = NotificationFactory.create(event, staffId);
      if (!notice) return false;
      return this.#repository.addNotification({
        userId: notice.userId,
        loanId: event.loan.id,
        type: event.type,
        eventKey: notice.eventKey,
        title: notice.title,
        message: notice.message,
        createdAt: event.occurredAt,
      });
    };

    if (maybeStaff && typeof maybeStaff.then === 'function') {
      return maybeStaff.then(persist);
    }
    return persist(maybeStaff);
  }
}

export function notificationObserver(repository) {
  const observer = new NotificationObserver(repository);
  return (event) => observer.update(event);
}
