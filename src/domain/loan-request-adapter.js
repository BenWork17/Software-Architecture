import { AppError } from './errors.js';

/**
 * Adapter Pattern - Chuyển đổi dữ liệu yêu cầu mượn kiểu cũ ({ equipmentId, purpose })
 * sang định dạng phiếu nhiều thiết bị chuẩn ({ purpose, lines: [{ equipmentId, quantity }] }).
 */
export class LoanRequestAdapter {
  static adapt(input) {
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
}

/**
 * Adapter Pattern - Chuyển đổi yêu cầu bàn giao kiểu cũ (không kèm mảng items)
 * sang danh sách kiểm tra từng thiết bị đã giữ chỗ.
 */
export class HandoverPayloadAdapter {
  static adapt(reservedItems, payload = {}) {
    if (!payload || payload.items === undefined) {
      return reservedItems.map((item) => ({
        loanItemId: item.id,
        accessoriesOk: true,
        condition: 'good',
        note: '',
      }));
    }
    return payload.items;
  }
}

/**
 * Adapter Pattern - Chuyển đổi yêu cầu nhận trả kiểu cũ (không kèm mảng items)
 * sang danh sách nhận trả mặc định cho toàn bộ thiết bị chưa trả.
 */
export class ReturnPayloadAdapter {
  static adapt(unreturnedItems, payload = {}) {
    if (!payload || payload.items === undefined) {
      return unreturnedItems.map((item) => ({
        loanItemId: item.id,
        accessoriesStatus: 'complete',
        condition: 'good',
        note: '',
      }));
    }
    return payload.items;
  }
}
