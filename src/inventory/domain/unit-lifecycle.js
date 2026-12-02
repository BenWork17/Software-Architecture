import { unitCodePrefix } from '../../data/migrations.js';
import { AppError } from '../../domain/errors.js';

export const UNIT_STATUSES = ['available', 'reserved', 'borrowed', 'maintenance', 'retired'];
export const UNIT_STATUS_SET = new Set(UNIT_STATUSES);

const CREATABLE_STATUSES = new Set(['available', 'maintenance', 'retired']);
const UNIT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,29}$/;

const MANUAL_TRANSITIONS = {
  available: new Set(['maintenance', 'retired']),
  maintenance: new Set(['available', 'retired']),
  retired: new Set(['available', 'maintenance']),
  reserved: new Set(),
  borrowed: new Set(),
};

export function validateUnitCode(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new AppError(400, 'Mã thiết bị vật lý không được để trống.');
  }
  const normalized = raw.trim().toUpperCase();
  if (!UNIT_CODE_PATTERN.test(normalized)) {
    throw new AppError(400, 'Mã thiết bị vật lý gồm 2–30 ký tự chữ hoa, số hoặc dấu gạch ngang (ví dụ: CAM-006).');
  }
  return normalized;
}

export function validateConditionNote(raw) {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') {
    throw new AppError(400, 'Ghi chú tình trạng thiết bị không hợp lệ.');
  }
  const trimmed = raw.trim();
  if (trimmed.length > 240) {
    throw new AppError(400, 'Ghi chú tình trạng thiết bị tối đa 240 ký tự.');
  }
  return trimmed;
}

export function validateCreateUnitInput(input = {}) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu thêm thiết bị vật lý không hợp lệ.');
  }

  const code = input.code !== undefined && String(input.code).trim() !== ''
    ? validateUnitCode(input.code)
    : null;

  const status = input.status === undefined || input.status === '' ? 'available' : String(input.status).trim();
  if (!CREATABLE_STATUSES.has(status)) {
    throw new AppError(400, 'Thiết bị vật lý mới chỉ có thể khởi tạo ở trạng thái có sẵn, đang bảo trì hoặc ngừng sử dụng.');
  }

  const conditionNote = validateConditionNote(input.conditionNote);
  return { code, status, conditionNote };
}

export function assertManualUnitStatusTransition(currentStatus, nextStatus, { hasOpenMaintenance = false } = {}) {
  if (!UNIT_STATUS_SET.has(nextStatus)) {
    throw new AppError(400, 'Trạng thái thiết bị vật lý không hợp lệ.');
  }

  if (nextStatus === currentStatus) return;

  if (currentStatus === 'reserved') {
    throw new AppError(409, 'Thiết bị đang được giữ chỗ cho một phiếu mượn. Hãy xử lý phiếu mượn trước khi đổi trạng thái.');
  }

  if (currentStatus === 'borrowed') {
    throw new AppError(409, 'Thiết bị đang được cho mượn. Hãy thực hiện nhận trả ở phân hệ phiếu mượn trước.');
  }

  if (nextStatus === 'reserved' || nextStatus === 'borrowed') {
    throw new AppError(409, 'Không thể gán thủ công trạng thái giữ chỗ hoặc đang cho mượn; trạng thái này được quản lý qua phiếu mượn.');
  }

  if (currentStatus === 'maintenance' && hasOpenMaintenance) {
    throw new AppError(409, 'Thiết bị đang có phiếu bảo trì mở. Hãy hoàn tất phiếu bảo trì để đưa thiết bị về kho hoặc ngừng sử dụng.');
  }

  if (!MANUAL_TRANSITIONS[currentStatus]?.has(nextStatus)) {
    throw new AppError(409, `Không thể chuyển trạng thái thiết bị từ ${currentStatus} sang ${nextStatus}.`);
  }
}

export function generateNextUnitCode(equipmentId, category, existingCodes) {
  const existingSet = new Set(existingCodes.map((code) => String(code).toUpperCase()));
  const prefix = unitCodePrefix(equipmentId, category);
  let seq = 1;
  while (existingSet.has(`${prefix}-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `${prefix}-${String(seq).padStart(3, '0')}`;
}
