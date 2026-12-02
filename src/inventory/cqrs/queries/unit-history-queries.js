import { AppError } from '../../../domain/errors.js';
import { assertStaffOrAdmin, QUERIES } from '../bus.js';

export function registerUnitHistoryQueries(queryBus, repository) {
  queryBus.register(QUERIES.GET_EQUIPMENT_UNIT_HISTORY, async (params = {}, { user }) => {
    assertStaffOrAdmin(user, 'Chỉ thủ kho và quản trị viên có quyền xem chi tiết lịch sử từng thiết bị vật lý.');

    const unit = await repository.findUnitByRef(params.unitRef);
    if (!unit) {
      throw new AppError(404, 'Không tìm thấy mã thiết bị vật lý.');
    }

    const { loans, maintenanceRecords, statusLogs } = await repository.getUnitHistoryRecords(unit.id);

    const damageReports = maintenanceRecords.filter(
      (record) => record.issueType !== 'preventive' || record.loanId !== null
    );

    const timeline = [];

    for (const loan of loans) {
      if (loan.handedOverAt) {
        timeline.push({
          kind: 'loan_handover',
          occurredAt: loan.handedOverAt,
          title: `Bàn giao theo phiếu #${loan.loanId}`,
          actor: loan.handedOverByName ?? 'Thủ kho',
          summary: `Người mượn: ${loan.borrowerName} · ${loan.purpose}`,
          detail: loan.handoverNote || 'Đủ phụ kiện, tình trạng tốt khi bàn giao.',
          loanId: loan.loanId,
          status: loan.itemStatus,
        });
      } else {
        timeline.push({
          kind: 'loan_reserved',
          occurredAt: loan.loanCreatedAt,
          title: `Giữ chỗ cho phiếu #${loan.loanId}`,
          actor: loan.borrowerName,
          summary: `Mục đích: ${loan.purpose}`,
          detail: `Trạng thái phiếu: ${loan.loanStatus}`,
          loanId: loan.loanId,
          status: loan.itemStatus,
        });
      }

      if (loan.returnedAt) {
        const damaged = loan.itemStatus === 'returned_maintenance';
        timeline.push({
          kind: damaged ? 'damage_reported' : 'loan_return',
          occurredAt: loan.returnedAt,
          title: damaged
            ? `Ghi nhận hỏng / thiếu phụ kiện khi trả phiếu #${loan.loanId}`
            : `Nhận trả đạt chuẩn phiếu #${loan.loanId}`,
          actor: loan.returnedByName ?? 'Thủ kho',
          summary: `Người mượn: ${loan.borrowerName}`,
          detail: loan.returnNote || (damaged ? 'Chuyển sang hàng đợi bảo trì.' : 'Hoạt động tốt, đủ phụ kiện, trở về kho sẵn sàng.'),
          loanId: loan.loanId,
          status: loan.itemStatus,
        });
      }
    }

    for (const record of maintenanceRecords) {
      if (!record.loanId) {
        timeline.push({
          kind: 'damage_reported',
          occurredAt: record.reportedAt,
          title: `Ghi nhận bảo trì kho (${record.ticketCode ?? `#${record.id}`})`,
          actor: record.reportedByName,
          summary: record.description,
          detail: record.resolutionNote || 'Đưa thiết bị vào quy trình kiểm tra bảo trì.',
          maintenanceId: record.id,
          ticketCode: record.ticketCode,
          status: record.status,
        });
      } else if (record.startedAt) {
        timeline.push({
          kind: 'maintenance_started',
          occurredAt: record.startedAt,
          title: `Lập phiếu bảo trì ${record.ticketCode ?? `#${record.id}`}`,
          actor: record.handledByName ?? record.reportedByName,
          summary: `Xử lý sự cố từ phiếu #${record.loanId}: ${record.description}`,
          detail: record.resolutionNote || 'Đang kiểm tra và xử lý thiết bị.',
          maintenanceId: record.id,
          ticketCode: record.ticketCode,
          status: record.status,
        });
      }

      if (record.resolvedAt) {
        timeline.push({
          kind: 'maintenance_resolved',
          occurredAt: record.resolvedAt,
          title: record.outcome === 'retired'
            ? `Hoàn tất bảo trì ${record.ticketCode ?? `#${record.id}`} — Ngừng sử dụng`
            : `Hoàn tất bảo trì ${record.ticketCode ?? `#${record.id}`} — Đưa về kho`,
          actor: record.handledByName ?? record.reportedByName,
          summary: record.resolutionNote || 'Đã xử lý xong và kiểm tra hoạt động ổn định.',
          detail: record.outcome === 'retired'
            ? 'Thiết bị được chuyển sang trạng thái ngừng sử dụng.'
            : 'Thiết bị trở về trạng thái có sẵn (+1 tồn khả dụng).',
          maintenanceId: record.id,
          ticketCode: record.ticketCode,
          status: 'resolved',
          outcome: record.outcome,
        });
      }
    }

    for (const log of statusLogs) {
      if (log.note.startsWith('Hoàn tất phiếu ') || log.note.startsWith('Lập phiếu bảo trì ')) continue;
      timeline.push({
        kind: 'status_changed',
        occurredAt: log.createdAt,
        title: log.fromStatus
          ? `Cập nhật kho: ${log.fromStatus} → ${log.toStatus}`
          : `Nhập kho thiết bị (${log.toStatus})`,
        actor: log.actorName ?? 'Hệ thống',
        summary: log.note || 'Cập nhật trạng thái quản trị.',
        detail: '',
        status: log.toStatus,
      });
    }

    const kindPriority = {
      maintenance_resolved: 6,
      maintenance_started: 5,
      damage_reported: 4,
      loan_return: 3,
      loan_handover: 2,
      loan_reserved: 1,
      status_changed: 0,
    };
    timeline.sort((left, right) => {
      const timeDiff = Date.parse(right.occurredAt) - Date.parse(left.occurredAt);
      if (timeDiff !== 0) return timeDiff;
      return (kindPriority[right.kind] ?? 0) - (kindPriority[left.kind] ?? 0);
    });

    return {
      unit,
      equipment: await repository.findEquipment(unit.equipmentId),
      stats: {
        loanCount: loans.length,
        damageReportCount: damageReports.length,
        maintenanceCount: maintenanceRecords.length,
        completedMaintenanceCount: maintenanceRecords.filter((item) => item.status === 'resolved').length,
      },
      loans,
      damageReports,
      maintenanceRecords,
      statusLogs,
      timeline,
    };
  });
}
