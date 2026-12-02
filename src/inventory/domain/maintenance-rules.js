import { AppError } from '../../domain/errors.js';
import { validateConditionNote } from './unit-lifecycle.js';

export const MAINTENANCE_ISSUE_TYPES = new Set(['damaged', 'missing_accessories', 'both', 'preventive']);
export const MAINTENANCE_STATUSES = new Set(['pending', 'in_progress', 'resolved']);
export const MAINTENANCE_OUTCOMES = new Set(['returned_to_stock', 'retired']);

export function formatTicketCode(recordId) {
  return `BT-${String(recordId).padStart(4, '0')}`;
}

export function validateCreateMaintenanceInput(input = {}) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu lập phiếu bảo trì không hợp lệ.');
  }

  const unitRef = input.unitCode ?? input.unitId;
  if (unitRef === undefined || unitRef === null || String(unitRef).trim() === '') {
    throw new AppError(400, 'Vui lòng chọn mã thiết bị vật lý cần lập phiếu bảo trì.');
  }

  const issueType = typeof input.issueType === 'string' && input.issueType.trim()
    ? input.issueType.trim()
    : 'preventive';
  if (!MAINTENANCE_ISSUE_TYPES.has(issueType)) {
    throw new AppError(400, 'Loại sự cố bảo trì không hợp lệ.');
  }

  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length < 1 || description.length > 400) {
    throw new AppError(400, 'Vui lòng mô tả tình trạng cần bảo trì từ 1 đến 400 ký tự.');
  }

  const resolutionNote = typeof input.resolutionNote === 'string' ? input.resolutionNote.trim() : '';
  if (resolutionNote.length > 500) {
    throw new AppError(400, 'Nội dung xử lý bảo trì tối đa 500 ký tự.');
  }

  return {
    unitRef: String(unitRef).trim(),
    issueType,
    description,
    resolutionNote,
  };
}

export function validateStartMaintenanceInput(input = {}) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu lập phiếu bảo trì không hợp lệ.');
  }
  const resolutionNote = typeof input.resolutionNote === 'string' ? input.resolutionNote.trim() : '';
  if (resolutionNote.length > 500) {
    throw new AppError(400, 'Nội dung xử lý ban đầu tối đa 500 ký tự.');
  }
  return { resolutionNote };
}

export function validateUpdateMaintenanceProgressInput(input = {}) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu cập nhật bảo trì không hợp lệ.');
  }
  const resolutionNote = typeof input.resolutionNote === 'string' ? input.resolutionNote.trim() : '';
  if (resolutionNote.length < 1 || resolutionNote.length > 500) {
    throw new AppError(400, 'Vui lòng ghi nội dung xử lý bảo trì từ 1 đến 500 ký tự.');
  }
  return { resolutionNote };
}

export function validateCompleteMaintenanceInput(input = {}, existingRecord) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu hoàn tất bảo trì không hợp lệ.');
  }

  const rawNote = input.resolutionNote !== undefined
    ? String(input.resolutionNote).trim()
    : String(existingRecord?.resolutionNote ?? '').trim();

  if (rawNote.length < 1 || rawNote.length > 500) {
    throw new AppError(400, 'Vui lòng ghi nội dung xử lý bảo trì (1–500 ký tự) trước khi xác nhận đưa thiết bị về kho.');
  }

  const outcome = input.outcome === undefined || input.outcome === ''
    ? 'returned_to_stock'
    : String(input.outcome).trim();
  if (!MAINTENANCE_OUTCOMES.has(outcome)) {
    throw new AppError(400, 'Kết quả bảo trì phải là returned_to_stock (đưa về kho) hoặc retired (ngừng sử dụng).');
  }

  const conditionNote = input.conditionNote !== undefined
    ? validateConditionNote(input.conditionNote)
    : (outcome === 'returned_to_stock' ? '' : rawNote.slice(0, 240));

  return {
    resolutionNote: rawNote,
    outcome,
    conditionNote,
    nextUnitStatus: outcome === 'returned_to_stock' ? 'available' : 'retired',
  };
}
