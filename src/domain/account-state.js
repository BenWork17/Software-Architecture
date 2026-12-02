// Pattern State: hành vi của tài khoản thay đổi theo trạng thái Active / Locked.
import { AppError } from './errors.js';

class AccountState {
  get name() { throw new Error('abstract'); }
  canLogin() { return false; }
  canUseSession() { return false; }
  lock() { throw new AppError(409, 'Không thể khóa tài khoản ở trạng thái hiện tại.'); }
  unlock() { throw new AppError(409, 'Không thể mở khóa tài khoản ở trạng thái hiện tại.'); }
}

export class ActiveState extends AccountState {
  get name() { return 'active'; }
  canLogin() { return true; }
  canUseSession() { return true; }
  lock() { return new LockedState(); }
  unlock() { throw new AppError(409, 'Tài khoản đang hoạt động, không cần mở khóa.'); }
}

export class LockedState extends AccountState {
  get name() { return 'locked'; }
  lock() { throw new AppError(409, 'Tài khoản đã bị khóa trước đó.'); }
  unlock() { return new ActiveState(); }
}

const states = { active: ActiveState, locked: LockedState };

export function accountStateFrom(name) {
  const State = states[name];
  if (!State) throw new AppError(500, `Trạng thái tài khoản không hợp lệ: ${name}`);
  return new State();
}
