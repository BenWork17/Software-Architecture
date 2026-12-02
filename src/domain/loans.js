import {
  calculateDueDate,
  calculateLoanDurationDays,
  loanCategories,
  resolveLoanDueDateStrategy,
} from './due-date-strategy.js';
import { AppError } from './errors.js';

export {
  AppError,
  calculateDueDate,
  calculateLoanDurationDays,
  loanCategories,
  resolveLoanDueDateStrategy,
};

const states = {
  pending: {
    approve: { role: 'staff', status: 'approved' },
    reject: { role: 'staff', status: 'rejected' },
    cancel: { role: 'student', status: 'cancelled' },
  },
  approved: {
    handover: { role: 'staff', status: 'borrowed' },
    cancel: { role: 'staff', status: 'cancelled' },
  },
  borrowed: { return: { role: 'staff', status: 'returned' } },
  returned: {},
  rejected: {},
  cancelled: {},
};

const knownActions = new Set(Object.values(states).flatMap((rules) => Object.keys(rules)));

function canApply(rule, loan, user) {
  return rule.role === user.role && (user.role !== 'student' || loan.borrowerId === user.id);
}

export function availableLoanActions(loan, user) {
  return Object.entries(states[loan.status]).filter(([, rule]) => canApply(rule, loan, user))
    .map(([action]) => action);
}

const HANDOVER_CONDITIONS = new Set(['good', 'minor_wear']);
const RETURN_ACCESSORIES = new Set(['complete', 'missing']);
const RETURN_CONDITIONS = new Set(['good', 'damaged']);

export function nextLoanStatus(loan, action, user) {
  if (!knownActions.has(action)) throw new AppError(400, 'Thao tác không hợp lệ.');

  const rule = states[loan.status][action];
  if (!rule) throw new AppError(409, 'Phiếu đã đổi trạng thái hoặc không hỗ trợ thao tác này.');
  if (!canApply(rule, loan, user)) throw new AppError(403, 'Bạn không có quyền thực hiện thao tác này.');
  return rule.status;
}

export function normalizeLoanRequestInput(input) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu yêu cầu mượn không hợp lệ.');
  }

  const { purpose, equipmentId, items } = input;
  if (typeof purpose !== 'string' || !purpose.trim() || purpose.trim().length > 240) {
    throw new AppError(400, 'Chọn thiết bị và nhập mục đích mượn từ 1 đến 240 ký tự.');
  }

  let rawLines;
  if (items !== undefined) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new AppError(400, 'Phiếu mượn cần ít nhất một thiết bị.');
    }
    rawLines = items;
  } else if (typeof equipmentId === 'string' && equipmentId.trim()) {
    rawLines = [{ equipmentId: equipmentId.trim(), quantity: 1 }];
  } else {
    throw new AppError(400, 'Chọn thiết bị và nhập mục đích mượn từ 1 đến 240 ký tự.');
  }

  const merged = new Map();
  for (const entry of rawLines) {
    if (!entry || typeof entry !== 'object' || typeof entry.equipmentId !== 'string' || !entry.equipmentId.trim()) {
      throw new AppError(400, 'Mã loại thiết bị không hợp lệ.');
    }
    const quantity = entry.quantity === undefined ? 1 : Number(entry.quantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 50) {
      throw new AppError(400, 'Số lượng mỗi loại thiết bị phải là số nguyên từ 1 đến 50.');
    }
    const id = entry.equipmentId.trim();
    merged.set(id, (merged.get(id) ?? 0) + quantity);
  }

  return {
    purpose: purpose.trim(),
    lines: Array.from(merged, ([id, quantity]) => ({ equipmentId: id, quantity })),
  };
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

export function validateHandoverInput(loan, payload = {}) {
  const reservedItems = loan.items.filter((item) => item.status === 'reserved');
  if (!reservedItems.length) {
    throw new AppError(409, 'Phiếu chưa có mã thiết bị giữ chỗ để bàn giao.');
  }

  if (!payload || payload.items === undefined) {
    return reservedItems.map((item) => ({
      loanItemId: item.id,
      unitId: item.unitId,
      unitCode: item.unitCode,
      accessoriesOk: true,
      condition: 'good',
      note: '',
    }));
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new AppError(400, 'Vui lòng cung cấp thông tin kiểm tra cho các thiết bị cần bàn giao.');
  }

  const seen = new Set();
  const inspections = [];

  for (const entry of payload.items) {
    if (!entry || typeof entry !== 'object') {
      throw new AppError(400, 'Dữ liệu kiểm tra bàn giao không hợp lệ.');
    }
    const item = findMatchingLoanItem(reservedItems, entry);
    if (!item) {
      throw new AppError(400, 'Không tìm thấy mã thiết bị đã giữ chỗ trong phiếu này.');
    }
    if (seen.has(item.id)) {
      throw new AppError(400, `Thiết bị ${item.unitCode} bị trùng trong danh sách bàn giao.`);
    }
    seen.add(item.id);

    const accessoriesOk = entry.accessoriesOk === undefined ? true : Boolean(entry.accessoriesOk);
    const condition = entry.condition ?? 'good';
    if (!HANDOVER_CONDITIONS.has(condition)) {
      throw new AppError(400, `Tình trạng bàn giao không hợp lệ cho thiết bị ${item.unitCode}.`);
    }

    const note = typeof entry.note === 'string' ? entry.note.trim() : '';
    if (note.length > 240) {
      throw new AppError(400, `Ghi chú bàn giao cho thiết bị ${item.unitCode} tối đa 240 ký tự.`);
    }
    if ((!accessoriesOk || condition === 'minor_wear') && !note) {
      throw new AppError(400, `Vui lòng ghi rõ tình trạng hoặc phụ kiện trước khi bàn giao thiết bị ${item.unitCode}.`);
    }

    inspections.push({
      loanItemId: item.id,
      unitId: item.unitId,
      unitCode: item.unitCode,
      accessoriesOk,
      condition,
      note,
    });
  }

  if (seen.size !== reservedItems.length) {
    throw new AppError(400, 'Cần kiểm tra đủ tất cả thiết bị đã giữ chỗ trước khi xác nhận bàn giao.');
  }

  return inspections;
}

export function validateReturnInput(loan, payload = {}) {
  const unreturnedItems = loan.items.filter((item) => item.status === 'borrowed');
  if (!unreturnedItems.length) {
    throw new AppError(409, 'Tất cả thiết bị trên phiếu đã được nhận trả.');
  }

  if (!payload || payload.items === undefined) {
    return unreturnedItems.map((item) => ({
      loanItemId: item.id,
      unitId: item.unitId,
      unitCode: item.unitCode,
      equipmentName: item.equipmentName,
      accessoriesStatus: 'complete',
      condition: 'good',
      note: '',
      itemNextStatus: 'returned_good',
      unitNextStatus: 'available',
      issueType: null,
    }));
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new AppError(400, 'Vui lòng chọn ít nhất một thiết bị để nhận trả.');
  }

  const seen = new Set();
  const entries = [];

  for (const raw of payload.items) {
    if (!raw || typeof raw !== 'object') {
      throw new AppError(400, 'Dữ liệu nhận trả không hợp lệ.');
    }

    const matchedAny = findMatchingLoanItem(loan.items, raw);
    if (!matchedAny) {
      throw new AppError(400, 'Không tìm thấy mã thiết bị thuộc phiếu mượn này.');
    }
    if (matchedAny.status !== 'borrowed') {
      throw new AppError(409, `Thiết bị ${matchedAny.unitCode} đã được xử lý trả trước đó.`);
    }
    if (seen.has(matchedAny.id)) {
      throw new AppError(400, `Thiết bị ${matchedAny.unitCode} bị trùng trong lượt nhận trả.`);
    }
    seen.add(matchedAny.id);

    const accessoriesStatus = raw.accessoriesStatus ?? 'complete';
    if (!RETURN_ACCESSORIES.has(accessoriesStatus)) {
      throw new AppError(400, `Trạng thái phụ kiện không hợp lệ cho thiết bị ${matchedAny.unitCode}.`);
    }

    const condition = raw.condition ?? 'good';
    if (!RETURN_CONDITIONS.has(condition)) {
      throw new AppError(400, `Tình trạng thiết bị không hợp lệ cho thiết bị ${matchedAny.unitCode}.`);
    }

    const note = typeof raw.note === 'string' ? raw.note.trim() : '';
    if (note.length > 240) {
      throw new AppError(400, `Ghi chú nhận trả cho thiết bị ${matchedAny.unitCode} tối đa 240 ký tự.`);
    }

    const needsMaintenance = condition === 'damaged' || accessoriesStatus === 'missing';
    if (needsMaintenance && !note) {
      throw new AppError(
        400,
        `Vui lòng mô tả lỗi hỏng hoặc phụ kiện bị thiếu cho thiết bị ${matchedAny.unitCode} để chuyển bảo trì.`
      );
    }

    let issueType = null;
    if (condition === 'damaged' && accessoriesStatus === 'missing') issueType = 'both';
    else if (condition === 'damaged') issueType = 'damaged';
    else if (accessoriesStatus === 'missing') issueType = 'missing_accessories';

    entries.push({
      loanItemId: matchedAny.id,
      unitId: matchedAny.unitId,
      unitCode: matchedAny.unitCode,
      equipmentName: matchedAny.equipmentName,
      accessoriesStatus,
      condition,
      note,
      itemNextStatus: needsMaintenance ? 'returned_maintenance' : 'returned_good',
      unitNextStatus: needsMaintenance ? 'maintenance' : 'available',
      issueType,
    });
  }

  return entries;
}

export function validateExtensionRequest(loan, reason, user, now) {
  if (user.role !== 'student' || loan.borrowerId !== user.id) {
    throw new AppError(403, 'Chỉ sinh viên mượn phiếu này mới có thể gửi yêu cầu gia hạn.');
  }

  const unreturnedCount = loan.items.filter((item) => item.status === 'borrowed').length;
  if (loan.status !== 'borrowed' || unreturnedCount === 0 || !loan.dueAt) {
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

  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 240) {
    throw new AppError(400, 'Vui lòng nhập lý do gia hạn từ 1 đến 240 ký tự.');
  }

  const categories = loanCategories(loan);
  const extraDays = calculateLoanDurationDays(categories);
  const proposedDueAt = calculateDueDate(categories, new Date(loan.dueAt));

  return {
    reason: reason.trim(),
    extraDays,
    previousDueAt: loan.dueAt,
    proposedDueAt,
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

  const unreturnedCount = loan.items.filter((item) => item.status === 'borrowed').length;
  if (loan.status !== 'borrowed' || unreturnedCount === 0) {
    throw new AppError(409, 'Phiếu không còn ở trạng thái đang mượn để duyệt gia hạn.');
  }

  if (!['approve', 'reject'].includes(decision)) {
    throw new AppError(400, 'Quyết định xử lý gia hạn phải là approve hoặc reject.');
  }

  if (decision === 'approve' && loan.extensions.some((ext) => ext.status === 'approved')) {
    throw new AppError(409, 'Phiếu này đã được gia hạn trước đó.');
  }

  const normalizedNote = typeof reviewNote === 'string' ? reviewNote.trim() : '';
  if (normalizedNote.length > 240) {
    throw new AppError(400, 'Ghi chú xử lý gia hạn tối đa 240 ký tự.');
  }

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
  const isOverdue =
    loan.status === 'borrowed' &&
    unreturnedUnits > 0 &&
    Boolean(loan.dueAt) &&
    Date.parse(loan.dueAt) < now.getTime();
  const canRequestExtension =
    loan.status === 'borrowed' &&
    unreturnedUnits > 0 &&
    Boolean(loan.dueAt) &&
    now.getTime() < Date.parse(loan.dueAt) &&
    extensionCountApproved === 0 &&
    !pendingExtension;

  return {
    totalUnits,
    returnedUnits,
    unreturnedUnits,
    damagedUnits,
    policyDays: strategy ? strategy.getDays() : 0,
    policyLabel: strategy ? strategy.label : '',
    isOverdue,
    extensionCountApproved,
    pendingExtension,
    latestExtension,
    canRequestExtension,
  };
}
