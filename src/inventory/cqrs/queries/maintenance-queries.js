import { AppError } from '../../../domain/errors.js';
import { normalizeSearchText } from '../../domain/catalog-rules.js';
import { MAINTENANCE_STATUSES } from '../../domain/maintenance-rules.js';
import { assertStaffOrAdmin, QUERIES } from '../bus.js';
import { findMaintenanceRecordById } from '../commands/maintenance-commands.js';

export function registerMaintenanceQueries(queryBus, repository) {
  queryBus.register(QUERIES.LIST_MAINTENANCE_RECORDS, (params = {}, { user }) => {
    assertStaffOrAdmin(user, 'Chỉ thủ kho và quản trị viên có quyền xem danh sách bảo trì thiết bị.');

    const status = params.status ? String(params.status).trim() : 'all';
    if (status !== 'all' && status !== 'open' && !MAINTENANCE_STATUSES.has(status)) {
      throw new AppError(400, 'Bộ lọc trạng thái bảo trì không hợp lệ.');
    }

    const q = normalizeSearchText(params.q);
    const rows = repository.listMaintenanceRecords();

    return rows.filter((record) => {
      if (status === 'open' && record.status === 'resolved') return false;
      if (status !== 'all' && status !== 'open' && record.status !== status) return false;
      if (!q) return true;
      const haystack = normalizeSearchText(
        `${record.ticketCode ?? ''} ${record.unitCode} ${record.equipmentId} ${record.equipmentName} ${record.description} ${record.resolutionNote ?? ''} ${record.borrowerName ?? ''}`
      );
      return haystack.includes(q);
    });
  });

  queryBus.register(QUERIES.GET_MAINTENANCE_DETAIL, (params = {}, { user }) => {
    assertStaffOrAdmin(user, 'Chỉ thủ kho và quản trị viên có quyền xem chi tiết phiếu bảo trì.');
    const id = Number(params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new AppError(404, 'Không tìm thấy phiếu bảo trì.');
    }
    const record = findMaintenanceRecordById(repository.database, id);
    if (!record) throw new AppError(404, 'Không tìm thấy phiếu bảo trì.');
    return record;
  });
}
