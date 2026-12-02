export const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Dịch vụ tự động nhắc hạn (trước hạn 24 giờ và quá hạn).
 * Hoạt động như Producer trong kiến trúc Event-Driven Architecture (EDA):
 * phát sự kiện 'due_soon' / 'overdue' lên LoanEvents và lưu dấu theo (loan_id, reminder_type, due_at)
 * để chạy kiểm tra nhiều lần vẫn chỉ gửi đúng 1 thông báo cho cùng phiếu và cùng hạn trả.
 */
export class ReminderService {
  #repository;
  #events;
  #clock;

  constructor(repository, events, clock = () => new Date()) {
    this.#repository = repository;
    this.#events = events;
    this.#clock = clock;
  }

  #sendDueSoon(nowDate) {
    const nowIso = nowDate.toISOString();
    const untilIso = new Date(nowDate.getTime() + DUE_SOON_WINDOW_MS).toISOString();
    const loans = this.#repository.findLoansDueSoonWithoutReminder(nowIso, untilIso);
    const loanIds = [];

    for (const loan of loans) {
      const recorded = this.#repository.recordLoanReminder(loan.id, 'due_soon', loan.dueAt, nowIso);
      if (recorded > 0) {
        this.#events.publish({ type: 'due_soon', loan, occurredAt: nowIso });
        loanIds.push(loan.id);
      }
    }

    return { count: loanIds.length, loanIds };
  }

  #sendOverdue(nowDate) {
    const nowIso = nowDate.toISOString();
    const loans = this.#repository.findOverdueWithoutNotice(nowIso);
    const loanIds = [];

    for (const loan of loans) {
      const recorded = this.#repository.recordLoanReminder(loan.id, 'overdue', loan.dueAt, nowIso);
      if (recorded > 0) {
        this.#events.publish({ type: 'overdue', loan, occurredAt: nowIso });
        loanIds.push(loan.id);
      }
    }

    return { count: loanIds.length, loanIds };
  }

  checkDueSoon() {
    const now = this.#clock();
    return this.#repository.transaction(() => this.#sendDueSoon(now));
  }

  checkOverdue() {
    const now = this.#clock();
    return this.#repository.transaction(() => this.#sendOverdue(now));
  }

  runAllChecks() {
    const now = this.#clock();
    return this.#repository.transaction(() => {
      const dueSoon = this.#sendDueSoon(now);
      const overdue = this.#sendOverdue(now);
      return {
        dueSoonCount: dueSoon.count,
        overdueCount: overdue.count,
        totalCount: dueSoon.count + overdue.count,
        dueSoonLoanIds: dueSoon.loanIds,
        overdueLoanIds: overdue.loanIds,
      };
    });
  }

  startScheduler(intervalMs = 60_000) {
    const runSafely = () => {
      try {
        this.runAllChecks();
      } catch (error) {
        console.error('Lỗi khi chạy tự động nhắc hạn:', error);
      }
    };

    runSafely();
    const timer = setInterval(runSafely, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    return () => clearInterval(timer);
  }
}
