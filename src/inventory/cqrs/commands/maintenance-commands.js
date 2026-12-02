import { AppError } from '../../../domain/errors.js';
import {
  formatTicketCode,
  validateCompleteMaintenanceInput,
  validateCreateMaintenanceInput,
  validateStartMaintenanceInput,
  validateUpdateMaintenanceProgressInput,
} from '../../domain/maintenance-rules.js';
import { assertStaff, COMMANDS } from '../bus.js';
import { findUnitByRef } from './unit-commands.js';

function assertPositiveId(id, message) {
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
    throw new AppError(404, message);
  }
}

export function findMaintenanceRecordById(database, id) {
  return database.prepare(`
    SELECT m.id, m.ticket_code AS ticketCode, m.unit_id AS unitId, m.loan_id AS loanId,
           m.loan_item_id AS loanItemId, m.issue_type AS issueType, m.description, m.status,
           m.reported_by AS reportedBy, m.reported_at AS reportedAt,
           m.started_at AS startedAt, m.handled_by AS handledBy,
           m.resolution_note AS resolutionNote, m.outcome, m.resolved_at AS resolvedAt,
           eu.code AS unitCode, eu.status AS unitStatus, eu.condition_note AS unitConditionNote,
           e.id AS equipmentId, e.name AS equipmentName, e.category,
           e.storage_location AS storageLocation,
           b.name AS borrowerName, r.name AS reportedByName, h.name AS handledByName
    FROM maintenance_records m
    JOIN equipment_units eu ON eu.id = m.unit_id
    JOIN equipment e ON e.id = eu.equipment_id
    LEFT JOIN loans l ON l.id = m.loan_id
    LEFT JOIN users b ON b.id = l.borrower_id
    JOIN users r ON r.id = m.reported_by
    LEFT JOIN users h ON h.id = m.handled_by
    WHERE m.id = ?
  `).get(id);
}

export function registerMaintenanceCommands(commandBus, repository, clock) {
  commandBus.register(COMMANDS.CREATE_MAINTENANCE_TICKET, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền lập phiếu bảo trì.');
    const input = validateCreateMaintenanceInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(() => {
      const db = repository.database;
      const unit = findUnitByRef(db, input.unitRef);
      if (!unit) {
        throw new AppError(404, `Không tìm thấy thiết bị vật lý ${input.unitRef}.`);
      }

      if (!['available', 'maintenance'].includes(unit.status)) {
        throw new AppError(
          409,
          `Thiết bị ${unit.code} hiện ở trạng thái ${unit.status} nên không thể lập phiếu bảo trì chủ động.`
        );
      }

      const existingOpen = db.prepare(`
        SELECT id, ticket_code AS ticketCode FROM maintenance_records
        WHERE unit_id = ? AND status IN ('pending', 'in_progress')
        LIMIT 1
      `).get(unit.id);
      if (existingOpen) {
        throw new AppError(
          409,
          `Thiết bị ${unit.code} đã có bản ghi bảo trì đang mở (#${existingOpen.id}). Hãy tiếp tục xử lý trên bản ghi đó.`
        );
      }

      const inserted = db.prepare(`
        INSERT INTO maintenance_records (
          unit_id, loan_id, loan_item_id, issue_type, description, status,
          reported_by, reported_at, started_at, handled_by, resolution_note
        ) VALUES (?, NULL, NULL, ?, ?, 'in_progress', ?, ?, ?, ?, ?)
      `).run(
        unit.id,
        input.issueType,
        input.description,
        user.id,
        occurredAt,
        occurredAt,
        user.id,
        input.resolutionNote
      );

      const recordId = Number(inserted.lastInsertRowid);
      const ticketCode = formatTicketCode(recordId);
      db.prepare('UPDATE maintenance_records SET ticket_code = ? WHERE id = ?').run(ticketCode, recordId);

      const previousStatus = unit.status;
      db.prepare(`
        UPDATE equipment_units
        SET status = 'maintenance', condition_note = ?, updated_at = ?
        WHERE id = ?
      `).run(input.description.slice(0, 240), occurredAt, unit.id);

      db.prepare(`
        INSERT INTO unit_status_logs (unit_id, from_status, to_status, note, actor_id, created_at)
        VALUES (?, ?, 'maintenance', ?, ?, ?)
      `).run(unit.id, previousStatus, `Lập phiếu bảo trì ${ticketCode}: ${input.description}`, user.id, occurredAt);

      return {
        maintenance: findMaintenanceRecordById(db, recordId),
        unit: findUnitByRef(db, unit.id),
        equipment: repository.findEquipment(unit.equipmentId),
      };
    });
  });

  commandBus.register(COMMANDS.START_MAINTENANCE_TICKET, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền lập phiếu bảo trì.');
    const recordId = Number(payload?.id);
    assertPositiveId(recordId, 'Không tìm thấy bản ghi bảo trì.');
    const { resolutionNote } = validateStartMaintenanceInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(() => {
      const db = repository.database;
      const record = findMaintenanceRecordById(db, recordId);
      if (!record) throw new AppError(404, 'Không tìm thấy bản ghi bảo trì.');
      if (record.status === 'resolved') {
        throw new AppError(409, 'Phiếu bảo trì này đã hoàn tất trước đó.');
      }
      if (record.status === 'in_progress') {
        throw new AppError(409, `Phiếu bảo trì ${record.ticketCode ?? `#${record.id}`} đã được lập và đang xử lý.`);
      }

      const ticketCode = record.ticketCode ?? formatTicketCode(record.id);
      const nextResolution = resolutionNote || record.resolutionNote || '';

      db.prepare(`
        UPDATE maintenance_records
        SET ticket_code = ?,
            status = 'in_progress',
            started_at = ?,
            handled_by = ?,
            resolution_note = ?
        WHERE id = ? AND status = 'pending'
      `).run(ticketCode, occurredAt, user.id, nextResolution, record.id);

      return {
        maintenance: findMaintenanceRecordById(db, record.id),
        unit: findUnitByRef(db, record.unitId),
        equipment: repository.findEquipment(record.equipmentId),
      };
    });
  });

  commandBus.register(COMMANDS.UPDATE_MAINTENANCE_PROGRESS, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền ghi nội dung xử lý bảo trì.');
    const recordId = Number(payload?.id);
    assertPositiveId(recordId, 'Không tìm thấy phiếu bảo trì.');
    const { resolutionNote } = validateUpdateMaintenanceProgressInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(() => {
      const db = repository.database;
      const record = findMaintenanceRecordById(db, recordId);
      if (!record) throw new AppError(404, 'Không tìm thấy phiếu bảo trì.');
      if (record.status === 'resolved') {
        throw new AppError(409, 'Phiếu bảo trì đã hoàn tất nên không thể chỉnh sửa nội dung xử lý.');
      }

      const ticketCode = record.ticketCode ?? formatTicketCode(record.id);
      const startedAt = record.startedAt ?? occurredAt;

      db.prepare(`
        UPDATE maintenance_records
        SET ticket_code = ?,
            status = 'in_progress',
            started_at = ?,
            handled_by = ?,
            resolution_note = ?
        WHERE id = ?
      `).run(ticketCode, startedAt, user.id, resolutionNote, record.id);

      return {
        maintenance: findMaintenanceRecordById(db, record.id),
        unit: findUnitByRef(db, record.unitId),
        equipment: repository.findEquipment(record.equipmentId),
      };
    });
  });

  commandBus.register(COMMANDS.COMPLETE_MAINTENANCE, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền xác nhận đưa thiết bị sau bảo trì về kho.');
    const recordId = Number(payload?.id);
    assertPositiveId(recordId, 'Không tìm thấy phiếu bảo trì.');
    const occurredAt = clock().toISOString();

    return repository.transaction(() => {
      const db = repository.database;
      const record = findMaintenanceRecordById(db, recordId);
      if (!record) throw new AppError(404, 'Không tìm thấy phiếu bảo trì.');
      if (record.status === 'resolved') {
        throw new AppError(409, 'Phiếu bảo trì này đã được xác nhận hoàn tất trước đó.');
      }

      const validated = validateCompleteMaintenanceInput(payload, record);
      const ticketCode = record.ticketCode ?? formatTicketCode(record.id);
      const startedAt = record.startedAt ?? occurredAt;

      const updatedRecord = db.prepare(`
        UPDATE maintenance_records
        SET ticket_code = ?,
            status = 'resolved',
            started_at = ?,
            handled_by = ?,
            resolution_note = ?,
            outcome = ?,
            resolved_at = ?
        WHERE id = ? AND status IN ('pending', 'in_progress')
      `).run(
        ticketCode,
        startedAt,
        user.id,
        validated.resolutionNote,
        validated.outcome,
        occurredAt,
        record.id
      );

      if (updatedRecord.changes !== 1) {
        throw new AppError(409, 'Phiếu bảo trì đã thay đổi trạng thái trước đó.');
      }

      const unitUpdate = db.prepare(`
        UPDATE equipment_units
        SET status = ?, condition_note = ?, updated_at = ?
        WHERE id = ? AND status = 'maintenance'
      `).run(validated.nextUnitStatus, validated.conditionNote, occurredAt, record.unitId);

      if (unitUpdate.changes !== 1) {
        throw new AppError(409, `Thiết bị ${record.unitCode} không còn ở trạng thái đang bảo trì.`);
      }

      const logMessage = validated.outcome === 'returned_to_stock'
        ? `Hoàn tất phiếu ${ticketCode} — đưa thiết bị về kho sẵn sàng: ${validated.resolutionNote}`
        : `Hoàn tất phiếu ${ticketCode} — chuyển ngừng sử dụng: ${validated.resolutionNote}`;

      db.prepare(`
        INSERT INTO unit_status_logs (unit_id, from_status, to_status, note, actor_id, created_at)
        VALUES (?, 'maintenance', ?, ?, ?, ?)
      `).run(record.unitId, validated.nextUnitStatus, logMessage, user.id, occurredAt);

      return {
        maintenance: findMaintenanceRecordById(db, record.id),
        unit: findUnitByRef(db, record.unitId),
        equipment: repository.findEquipment(record.equipmentId),
      };
    });
  });
}
