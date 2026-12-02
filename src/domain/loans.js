import {
  DueDateCalculator,
  DueDateStrategy,
  DueDateStrategyFactory,
  ShortLoanStrategy,
  StandardLoanStrategy,
  calculateDueDate,
  calculateLoanDurationDays,
  loanCategories,
  resolveLoanDueDateStrategy,
} from './due-date-strategy.js';
import { AppError } from './errors.js';
import {
  HandoverPayloadAdapter,
  LoanRequestAdapter,
  ReturnPayloadAdapter,
} from './loan-request-adapter.js';
import {
  ApprovedState,
  BorrowedState,
  CancelledState,
  LoanState,
  LoanStateFactory,
  PendingState,
  RejectedState,
  ReturnedState,
  availableLoanActions,
  createLoanState,
  transitionLoanState,
} from './loan-state.js';

export {
  AppError,
  ApprovedState,
  BorrowedState,
  CancelledState,
  DueDateCalculator,
  DueDateStrategy,
  DueDateStrategyFactory,
  HandoverPayloadAdapter,
  LoanRequestAdapter,
  LoanState,
  LoanStateFactory,
  PendingState,
  RejectedState,
  ReturnPayloadAdapter,
  ReturnedState,
  ShortLoanStrategy,
  StandardLoanStrategy,
  availableLoanActions,
  calculateDueDate,
  calculateLoanDurationDays,
  createLoanState,
  loanCategories,
  resolveLoanDueDateStrategy,
};

export const MAX_NOTE_LENGTH = 240;

const HANDOVER_CONDITIONS = new Set(['good', 'minor_wear']);
const RETURN_ACCESSORIES = new Set(['complete', 'missing']);
const RETURN_CONDITIONS = new Set(['good', 'damaged']);

export function nextLoanStatus(loan, action, user) {
  return transitionLoanState(loan, action, user);
}

export function normalizeLoanRequestInput(input) {
  return LoanRequestAdapter.adapt(input);
}

function normalizeOptionalNote(value, maxLengthMessage) {
  const note = typeof value === 'string' ? value.trim() : '';
  if (note.length > MAX_NOTE_LENGTH) throw new AppError(400, maxLengthMessage);
  return note;
}

function findMatchingLoanItem(loanItems, entry) {
  if (entry.loanItemId !== undefined) {
    const itemId = Number(entry.loanItemId);
    return loanItems.find((item) => item.id === itemId);
  }
  if (typeof entry.unitCode === 'string' && entry.unitCode.trim()) {
    const code = entry.unitCode.trim().toUpperCase();
    return loanItems.find((item) => item.unitCode.toUpperCase() === code);
  }
  return undefined;
}

/**
 * Phân loại vấn đề khi nhận trả thiết bị để chuyển sang hàng đợi bảo trì (maintenance_records).
 */
export function classifyReturnIssue(condition, accessoriesStatus) {
  if (condition === 'damaged' && accessoriesStatus === 'missing') return 'both';
  if (condition === 'damaged') return 'damaged';
  if (accessoriesStatus === 'missing') return 'missing_accessories';
  return null;
}

function validateSingleHandoverItem(entry, reservedItems, seenIds) {
  if (!entry || typeof entry !== 'object') {
    throw new AppError(400, 'Dữ liệu kiểm tra bàn giao không hợp lệ.');
  }
  const item = findMatchingLoanItem(reservedItems, entry);
  if (!item) {
    throw new AppError(400, 'Không tìm thấy mã thiết bị đã giữ chỗ trong phiếu này.');
  }
  if (seenIds.has(item.id)) {
    throw new AppError(400, `Thiết bị ${item.unitCode} bị trùng trong danh sách bàn giao.`);
  }
  seenIds.add(item.id);

  const accessoriesOk = entry.accessoriesOk === undefined ? true : Boolean(entry.accessoriesOk);
  const condition = entry.condition ?? 'good';
  if (!HANDOVER_CONDITIONS.has(condition)) {
    throw new AppError(400, `Tình trạng bàn giao không hợp lệ cho thiết bị ${item.unitCode}.`);
  }

  const note = normalizeOptionalNote(
    entry.note,
    `Ghi chú bàn giao cho thiết bị ${item.unitCode} tối đa ${MAX_NOTE_LENGTH} ký tự.`
  );
  if ((!accessoriesOk || condition === 'minor_wear') && !note) {
    throw new AppError(400, `Vui lòng ghi rõ tình trạng hoặc phụ kiện trước khi bàn giao thiết bị ${item.unitCode}.`);
  }

  return {
    loanItemId: item.id,
    unitId: item.unitId,
    unitCode: item.unitCode,
    accessoriesOk,
    condition,
    note,
  };
}

export function validateHandoverInput(loan, payload = {}) {
  const reservedItems = loan.items.filter((item) => item.status === 'reserved');
  if (!reservedItems.length) {
    throw new AppError(409, 'Phiếu chưa có mã thiết bị giữ chỗ để bàn giao.');
  }

  const rawItems = HandoverPayloadAdapter.adapt(reservedItems, payload);
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(400, 'Vui lòng cung cấp thông tin kiểm tra cho các thiết bị cần bàn giao.');
  }

  const seenIds = new Set();
  const inspections = rawItems.map((entry) => validateSingleHandoverItem(entry, reservedItems, seenIds));

  if (seenIds.size !== reservedItems.length) {
    throw new AppError(400, 'Cần kiểm tra đủ tất cả thiết bị đã giữ chỗ trước khi xác nhận bàn giao.');
  }

  return inspections;
}

function validateSingleReturnItem(raw, allLoanItems, seenIds) {
  if (!raw || typeof raw !== 'object') {
    throw new AppError(400, 'Dữ liệu nhận trả không hợp lệ.');
  }

  const item = findMatchingLoanItem(allLoanItems, raw);
  if (!item) {
    throw new AppError(400, 'Không tìm thấy mã thiết bị thuộc phiếu mượn này.');
  }
  if (item.status !== 'borrowed') {
    throw new AppError(409, `Thiết bị ${item.unitCode} đã được xử lý trả trước đó.`);
  }
  if (seenIds.has(item.id)) {
    throw new AppError(400, `Thiết bị ${item.unitCode} bị trùng trong lượt nhận trả.`);
  }
  seenIds.add(item.id);

  const accessoriesStatus = raw.accessoriesStatus ?? 'complete';
  if (!RETURN_ACCESSORIES.has(accessoriesStatus)) {
    throw new AppError(400, `Trạng thái phụ kiện không hợp lệ cho thiết bị ${item.unitCode}.`);
  }

  const condition = raw.condition ?? 'good';
  if (!RETURN_CONDITIONS.has(condition)) {
    throw new AppError(400, `Tình trạng thiết bị không hợp lệ cho thiết bị ${item.unitCode}.`);
  }

  const note = normalizeOptionalNote(
    raw.note,
    `Ghi chú nhận trả cho thiết bị ${item.unitCode} tối đa ${MAX_NOTE_LENGTH} ký tự.`
  );

  const issueType = classifyReturnIssue(condition, accessoriesStatus);
  const needsMaintenance = issueType !== null;
  if (needsMaintenance && !note) {
    throw new AppError(
      400,
      `Vui lòng mô tả lỗi hỏng hoặc phụ kiện bị thiếu cho thiết bị ${item.unitCode} để chuyển bảo trì.`
    );
  }

  return {
    loanItemId: item.id,
    unitId: item.unitId,
    unitCode: item.unitCode,
    equipmentName: item.equipmentName,
    accessoriesStatus,
    condition,
    note,
    itemNextStatus: needsMaintenance ? 'returned_maintenance' : 'returned_good',
    unitNextStatus: needsMaintenance ? 'maintenance' : 'available',
    issueType,
  };
}

export function validateReturnInput(loan, payload = {}) {
  const unreturnedItems = loan.items.filter((item) => item.status === 'borrowed');
  if (!unreturnedItems.length) {
    throw new AppError(409, 'Tất cả thiết bị trên phiếu đã được nhận trả.');
  }

  const rawItems = ReturnPayloadAdapter.adapt(unreturnedItems, payload);
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(400, 'Vui lòng chọn ít nhất một thiết bị để nhận trả.');
  }

  const seenIds = new Set();
  return rawItems.map((raw) => validateSingleReturnItem(raw, loan.items, seenIds));
}

export function validateExtensionRequest(loan, reason, user, now) {
  LoanStateFactory.create(loan.status).requestExtension(loan, user);

  const unreturnedCount = loan.items.filter((item) => item.status === 'borrowed').length;
  if (unreturnedCount === 0 || !loan.dueAt) {
    throw new AppError(409, 'Chỉ có thể xin gia hạn đối với phiếu đang mượn và còn thiết bị chưa trả.');
  }
  if (now.getTime() >= Date.parse(loan.dueAt)) {
    throw new AppError(409, 'Phiếu đã đến hoặc quá hạn trả nên không thể gửi yêu cầu gia hạn.');
  }
  if (loan.extensions.some((ext) => ext.status === 'approved')) {
    throw new AppError(409, 'Mỗi phiếu chỉ được gia hạn tối đa một lần.');
  }
  if (loan.extensions.some((ext) => ext.status === 'pending')) {
    throw new AppError(409, 'Phiếu đang có một yêu cầu gia hạn chờ thủ kho xử lý.');
  }
  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > MAX_NOTE_LENGTH) {
    throw new AppError(400, `Vui lòng nhập lý do gia hạn từ 1 đến ${MAX_NOTE_LENGTH} ký tự.`);
  }

  const categories = loanCategories(loan);
  return {
    reason: reason.trim(),
    extraDays: calculateLoanDurationDays(categories),
    previousDueAt: loan.dueAt,
    proposedDueAt: calculateDueDate(categories, new Date(loan.dueAt)),
  };
}

export function validateExtensionReview(loan, extension, decision, reviewNote, user) {
  if (user.role !== 'staff') {
    throw new AppError(403, 'Chỉ thủ kho có quyền duyệt hoặc từ chối yêu cầu gia hạn.');
  }
  if (!extension) {
    throw new AppError(404, 'Không tìm thấy yêu cầu gia hạn.');
  }
  if (extension.status !== 'pending') {
    throw new AppError(409, 'Yêu cầu gia hạn này đã được xử lý trước đó.');
  }

  LoanStateFactory.create(loan.status).reviewExtension(loan, user);

  const unreturnedCount = loan.items.filter((item) => item.status === 'borrowed').length;
  if (unreturnedCount === 0) {
    throw new AppError(409, 'Phiếu không còn ở trạng thái đang mượn để duyệt gia hạn.');
  }
  if (!['approve', 'reject'].includes(decision)) {
    throw new AppError(400, 'Quyết định xử lý gia hạn phải là approve hoặc reject.');
  }
  if (decision === 'approve' && loan.extensions.some((ext) => ext.status === 'approved')) {
    throw new AppError(409, 'Phiếu này đã được gia hạn trước đó.');
  }

  const normalizedNote = normalizeOptionalNote(
    reviewNote,
    `Ghi chú xử lý gia hạn tối đa ${MAX_NOTE_LENGTH} ký tự.`
  );

  return {
    status: decision === 'approve' ? 'approved' : 'rejected',
    reviewNote: normalizedNote,
  };
}

export function summarizeLoan(loan, now) {
  const categories = loanCategories(loan);
  const strategy = categories.length ? resolveLoanDueDateStrategy(categories) : null;
  const totalUnits = loan.items.length || loan.lines.reduce((sum, line) => sum + line.quantity, 0);
  const returnedUnits = loan.items.filter(
    (item) => item.status === 'returned_good' || item.status === 'returned_maintenance'
  ).length;
  const unreturnedUnits = loan.items.filter((item) => item.status === 'borrowed').length;
  const damagedUnits = loan.items.filter((item) => item.status === 'returned_maintenance').length;
  const extensionCountApproved = loan.extensions.filter((ext) => ext.status === 'approved').length;
  const pendingExtension = loan.extensions.find((ext) => ext.status === 'pending') ?? null;
  const latestExtension = loan.extensions.at(-1) ?? null;

  const dueMs = loan.dueAt ? Date.parse(loan.dueAt) : null;
  const nowMs = now.getTime();
  const isOverdue = loan.status === 'borrowed' && unreturnedUnits > 0 && dueMs !== null && dueMs < nowMs;
  const canRequestExtension =
    loan.status === 'borrowed' &&
    unreturnedUnits > 0 &&
    dueMs !== null &&
    nowMs < dueMs &&
    extensionCountApproved === 0 &&
    !pendingExtension;

  return {
    totalUnits,
    returnedUnits,
    unreturnedUnits,
    damagedUnits,
    policyDays: strategy ? strategy.getDays() : 0,
    policyLabel: strategy ? strategy.getLabel() : '',
    isOverdue,
    extensionCountApproved,
    pendingExtension,
    latestExtension,
    canRequestExtension,
  };
}
