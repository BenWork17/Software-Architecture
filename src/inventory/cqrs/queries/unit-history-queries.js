import { AppError } from '../../../domain/errors.js';
import { assertStaffOrAdmin, QUERIES } from '../bus.js';
import { findUnitByRef } from '../commands/unit-commands.js';

export function registerUnitHistoryQueries(queryBus, repository) {
  queryBus.register(QUERIES.GET_EQUIPMENT_UNIT_HISTORY, (params = {}, { user }) => {
    assertStaffOrAdmin(user, 'Chỉ thủ kho và quản trị viên có quyền xem chi tiết lịch sử từng thiết bị vật lý.');

    const db = repository.database;
    const unit = findUnitByRef(db, params.unitRef);
    if (!unit) {
      throw new AppError(404, 'Không tìm thấy mã thiết bị vật lý.');
    }

    const loans = db.prepare(`
      SELECT li.id AS loanItemId, li.loan_id AS loanId, li.status AS itemStatus,
             li.handover_accessories_ok AS handoverAccessoriesOk,
             li.handover_condition AS handoverCondition,
             li.handover_note AS handoverNote,
             li.handed_over_at AS handedOverAt,
             li.return_accessories_status AS returnAccessoriesStatus,
             li.return_condition AS returnCondition,
             li.return_note AS returnNote,
             li.returned_at AS returnedAt,
             l.purpose, l.status AS loanStatus, l.created_at AS loanCreatedAt, l.due_at AS dueAt,
             b.name AS borrowerName,
             hs.name AS handedOverByName,
             rs.name AS returnedByName
      FROM loan_items li
      JOIN loans l ON l.id = li.loan_id
      JOIN users b ON b.id = l.borrower_id
      LEFT JOIN users hs ON hs.id = li.handed_over_by
      LEFT JOIN users rs ON rs.id = li.returned_by
      WHERE li.unit_id = ?
      ORDER BY COALESCE(li.handed_over_at, l.created_at) DESC, li.id DESC
    `).all(unit.id).map((row) => ({
      ...row,
      handoverAccessoriesOk: row.handoverAccessoriesOk === null ? null : Boolean(row.handoverAccessoriesOk),
    }));

    const maintenanceRecords = db.prepare(`
      SELECT m.id, m.ticket_code AS ticketCode, m.loan_id AS loanId, m.loan_item_id AS loanItemId,
             m.issue_type AS issueType, m.description, m.status,
             m.reported_by AS reportedBy, m.reported_at AS reportedAt,
             m.started_at AS startedAt, m.handled_by AS handledBy,
             m.resolution_note AS resolutionNote, m.outcome, m.resolved_at AS resolvedAt,
             r.name AS reportedByName, h.name AS handledByName, b.name AS borrowerName
      FROM maintenance_records m
      JOIN users r ON r.id = m.reported_by
      LEFT JOIN users h ON h.id = m.handled_by
      LEFT JOIN loans l ON l.id = m.loan_id
      LEFT JOIN users b ON b.id = l.borrower_id
      WHERE m.unit_id = ?
      ORDER BY m.reported_at DESC, m.id DESC
    `).all(unit.id);

    const statusLogs = db.prepare(`
      SELECT s.id, s.from_status AS fromStatus, s.to_status AS toStatus,
             s.note, s.actor_id AS actorId, s.created_at AS createdAt,
             u.name AS actorName
      FROM unit_status_logs s
      LEFT JOIN users u ON u.id = s.actor_id
      WHERE s.unit_id = ?
      ORDER BY s.created_at DESC, s.id DESC
    `).all(unit.id);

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

    timeline.sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt));

    return {
      unit,
      equipment: repository.findEquipment(unit.equipmentId),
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
