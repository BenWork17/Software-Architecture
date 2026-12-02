export const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Dịch vụ tự động nhắc hạn (trước hạn 24 giờ và quá hạn).
 * Phát sự kiện 'due_soon' / 'overdue' lên LoanEvents và lưu dấu theo (loan_id, reminder_type, due_at)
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

  async #dispatchReminders(loans, reminderType, nowIso) {
    const loanIds = [];
    for (const loan of loans) {
      const recorded = await this.#repository.recordLoanReminder(loan.id, reminderType, loan.dueAt, nowIso);
      if (recorded > 0) {
        await this.#events.publish({ type: reminderType, loan, occurredAt: nowIso });
        loanIds.push(loan.id);
      }
    }
    return { count: loanIds.length, loanIds };
  }

  async #sendDueSoon(nowDate) {
    const nowIso = nowDate.toISOString();
    const untilIso = new Date(nowDate.getTime() + DUE_SOON_WINDOW_MS).toISOString();
    const loans = await this.#repository.findLoansDueSoonWithoutReminder(nowIso, untilIso);
    return this.#dispatchReminders(loans, 'due_soon', nowIso);
  }

  async #sendOverdue(nowDate) {
    const nowIso = nowDate.toISOString();
    const loans = await this.#repository.findOverdueWithoutNotice(nowIso);
    return this.#dispatchReminders(loans, 'overdue', nowIso);
  }

  async checkDueSoon() {
    const now = this.#clock();
    return this.#repository.transaction(() => this.#sendDueSoon(now));
  }

  async checkOverdue() {
    const now = this.#clock();
    return this.#repository.transaction(() => this.#sendOverdue(now));
  }

  async runAllChecks() {
    const now = this.#clock();
    return this.#repository.transaction(async () => {
      const dueSoon = await this.#sendDueSoon(now);
      const overdue = await this.#sendOverdue(now);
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
    const runSafely = async () => {
      try {
        await this.runAllChecks();
      } catch (error) {
        console.error('[ReminderService] Lỗi khi chạy tự động nhắc hạn:', error);
      }
    };

    void runSafely();
    const timer = setInterval(() => { void runSafely(); }, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    return () => clearInterval(timer);
  }
}
