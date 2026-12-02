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

export function reminderEventKey(type, dueAt) {
  return dueAt ? `${type}:${dueAt}` : type;
}

/**
 * Factory Method - Khởi tạo nội dung thông báo phù hợp theo từng loại sự kiện nghiệp vụ.
 */
export class NotificationFactory {
  static create(event, staffId = 'demo-staff') {
    const { type, loan, extension, returnedItems, reason } = event;
    const name = loanTitle(loan);

    switch (type) {
      case 'approved':
        return {
          userId: loan.borrowerId,
          eventKey: 'approved',
          title: 'Phiếu đã được duyệt',
          message: `Phiếu #${loan.id} (${name}) đã được giữ chỗ. Bạn có thể đến kho để nhận thiết bị.`,
        };
      case 'rejected': {
        const suffix = reason ? ` Lý do: ${reason}` : '';
        return {
          userId: loan.borrowerId,
          eventKey: 'rejected',
          title: 'Phiếu bị từ chối',
          message: `Yêu cầu mượn ${name} (phiếu #${loan.id}) đã bị từ chối.${suffix}`,
        };
      }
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
      case 'due_soon':
        return {
          userId: loan.borrowerId,
          eventKey: reminderEventKey('due_soon', loan.dueAt),
          title: 'Thiết bị sắp đến hạn trả',
          message: `Phiếu #${loan.id} (${name}) sẽ đến hạn trả vào ${formatDue(loan.dueAt)} (trong vòng 24 giờ). Vui lòng chuẩn bị hoàn trả đúng hạn.`,
        };
      case 'overdue':
        return {
          userId: loan.borrowerId,
          eventKey: reminderEventKey('overdue', loan.dueAt),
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

export function buildNotification(event, repository) {
  const staffId = repository?.getDemoUser?.('staff')?.id ?? 'demo-staff';
  return NotificationFactory.create(event, staffId);
}

async function notifySingleObserver(observer, event) {
  if (typeof observer === 'function') {
    await observer(event);
  } else if (observer && typeof observer.update === 'function') {
    await observer.update(event);
  }
}

/**
 * Observer Pattern - Subject quản lý danh sách Observer và phát sự kiện nghiệp vụ.
 * Hỗ trợ đăng ký toàn cục (subscribe), đăng ký theo loại sự kiện (on) và cả Observer đồng bộ/bất đồng bộ.
 */
export class LoanEvents {
  #observers = new Set();
  #typedObservers = new Map();

  subscribe(observer) {
    this.#observers.add(observer);
    return () => this.unsubscribe(observer);
  }

  unsubscribe(observer) {
    this.#observers.delete(observer);
  }

  on(type, observer) {
    const handlers = this.#typedObservers.get(type) ?? new Set();
    handlers.add(observer);
    this.#typedObservers.set(type, handlers);
    return () => handlers.delete(observer);
  }

  async publish(event) {
    for (const observer of this.#observers) {
      await notifySingleObserver(observer, event);
    }
    const typed = this.#typedObservers.get(event.type);
    if (typed) {
      for (const observer of typed) {
        await notifySingleObserver(observer, event);
      }
    }
  }
}

/**
 * Observer Pattern - Concrete Observer lắng nghe sự kiện phiếu mượn và ghi thông báo.
 * Chạy đồng bộ với SqliteRepository (trong seedDatabase) và trả Promise với MongoLoanRepository.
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
