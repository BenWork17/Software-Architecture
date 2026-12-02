// Pattern Observer: phát sự kiện khi tài khoản bị khóa / mở khóa / đổi vai trò / được tạo.
export const AccountEventTypes = Object.freeze({
  CREATED: 'account_created',
  LOCKED: 'account_locked',
  UNLOCKED: 'account_unlocked',
  ROLE_CHANGED: 'account_role_changed',
});

export class AccountEvents {
  #observers = new Set();

  subscribe(observer) {
    this.#observers.add(observer);
    return () => this.#observers.delete(observer);
  }

  async publish(event) {
    for (const observer of this.#observers) await observer(event);
  }
}

/** Khóa tài khoản / đổi vai trò => thu hồi mọi phiên đang mở. */
export function sessionRevocationObserver(sessionRepository) {
  return async (event) => {
    if (event.type === AccountEventTypes.LOCKED || event.type === AccountEventTypes.ROLE_CHANGED) {
      await sessionRepository.deleteByAccount(event.account.id);
    }
  };
}

/** Đồng bộ danh tính sang bảng users của SQLite để lịch sử phiếu vẫn giữ tên người dùng. */
export function userDirectorySyncObserver(userDirectory) {
  return (event) => {
    if (event.type === AccountEventTypes.CREATED || event.type === AccountEventTypes.ROLE_CHANGED) {
      return userDirectory.upsertUser(event.account);
    }
  };
}

/** Ghi nhật ký kiểm toán vào MongoDB. */
export function auditLogObserver(auditRepository) {
  return (event) => auditRepository.add({
    type: event.type,
    accountId: event.account.id,
    actorId: event.actor?.id ?? null,
    detail: event.detail ?? {},
    occurredAt: event.occurredAt,
  });
}
