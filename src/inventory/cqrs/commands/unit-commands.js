import { AppError } from '../../../domain/errors.js';
import { validateEquipmentId } from '../../domain/catalog-rules.js';
import {
  assertManualUnitStatusTransition,
  generateNextUnitCode,
  validateConditionNote,
  validateCreateUnitInput,
} from '../../domain/unit-lifecycle.js';
import { assertStaff, COMMANDS } from '../bus.js';

export function findUnitByRef(database, unitRef) {
  const ref = String(unitRef ?? '').trim();
  if (!ref) return undefined;

  const baseSelect = `
    SELECT eu.id, eu.code, eu.equipment_id AS equipmentId, eu.status,
           eu.condition_note AS conditionNote, eu.updated_at AS updatedAt,
           e.name AS equipmentName, e.category, e.storage_location AS storageLocation,
           e.is_borrowing_paused AS isBorrowingPaused
    FROM equipment_units eu
    JOIN equipment e ON e.id = eu.equipment_id
  `;

  if (/^\d+$/.test(ref)) {
    const byId = database.prepare(`${baseSelect} WHERE eu.id = ?`).get(Number(ref));
    if (byId) return { ...byId, isBorrowingPaused: Boolean(byId.isBorrowingPaused) };
  }

  const byCode = database.prepare(`${baseSelect} WHERE UPPER(eu.code) = UPPER(?)`).get(ref);
  return byCode ? { ...byCode, isBorrowingPaused: Boolean(byCode.isBorrowingPaused) } : undefined;
}

export function registerUnitCommands(commandBus, repository, clock) {
  commandBus.register(COMMANDS.ADD_EQUIPMENT_UNIT, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền thêm thiết bị vật lý.');
    const equipmentId = validateEquipmentId(payload?.equipmentId);
    const input = validateCreateUnitInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(() => {
      const db = repository.database;
      const equipment = repository.findEquipment(equipmentId);
      if (!equipment) {
        throw new AppError(404, `Không tìm thấy loại thiết bị ${equipmentId}.`);
      }

      const existingCodes = db.prepare('SELECT code FROM equipment_units').all().map((row) => row.code);
      const code = input.code ?? generateNextUnitCode(equipment.id, equipment.category, existingCodes);
      if (existingCodes.some((existing) => existing.toUpperCase() === code)) {
        throw new AppError(409, `Mã thiết bị vật lý ${code} đã tồn tại trong kho.`);
      }

      const result = db.prepare(`
        INSERT INTO equipment_units (code, equipment_id, status, condition_note, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(code, equipment.id, input.status, input.conditionNote, occurredAt);

      const unitId = Number(result.lastInsertRowid);

      db.prepare(`
        UPDATE equipment
        SET quantity = (SELECT COUNT(*) FROM equipment_units WHERE equipment_id = ?)
        WHERE id = ?
      `).run(equipment.id, equipment.id);

      db.prepare(`
        INSERT INTO unit_status_logs (unit_id, from_status, to_status, note, actor_id, created_at)
        VALUES (?, NULL, ?, ?, ?, ?)
      `).run(
        unitId,
        input.status,
        input.conditionNote || `Nhập mới thiết bị vật lý ${code}.`,
        user.id,
        occurredAt
      );

      return {
        unit: findUnitByRef(db, unitId),
        equipment: repository.findEquipment(equipment.id),
      };
    });
  });

  commandBus.register(COMMANDS.UPDATE_EQUIPMENT_UNIT, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền cập nhật trạng thái và tình trạng thiết bị vật lý.');
    if (!payload || typeof payload !== 'object') {
      throw new AppError(400, 'Dữ liệu cập nhật thiết bị vật lý không hợp lệ.');
    }

    const occurredAt = clock().toISOString();

    return repository.transaction(() => {
      const db = repository.database;
      const current = findUnitByRef(db, payload.unitRef);
      if (!current) {
        throw new AppError(404, 'Không tìm thấy thiết bị vật lý yêu cầu.');
      }

      const nextStatus = payload.status !== undefined && String(payload.status).trim() !== ''
        ? String(payload.status).trim()
        : current.status;
      const nextConditionNote = payload.conditionNote !== undefined
        ? validateConditionNote(payload.conditionNote)
        : current.conditionNote;

      const openMaintenance = db.prepare(`
        SELECT id FROM maintenance_records
        WHERE unit_id = ? AND status IN ('pending', 'in_progress')
        LIMIT 1
      `).get(current.id);

      assertManualUnitStatusTransition(current.status, nextStatus, {
        hasOpenMaintenance: Boolean(openMaintenance),
      });

      const statusChanged = nextStatus !== current.status;
      const noteChanged = nextConditionNote !== current.conditionNote;

      db.prepare(`
        UPDATE equipment_units
        SET status = ?, condition_note = ?, updated_at = ?
        WHERE id = ?
      `).run(nextStatus, nextConditionNote, occurredAt, current.id);

      if (statusChanged || noteChanged) {
        const logNote = payload.logNote
          ? validateConditionNote(payload.logNote)
          : (nextConditionNote || (statusChanged
              ? `Chuyển trạng thái từ ${current.status} sang ${nextStatus}.`
              : 'Cập nhật ghi chú tình trạng thiết bị.'));

        db.prepare(`
          INSERT INTO unit_status_logs (unit_id, from_status, to_status, note, actor_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(current.id, current.status, nextStatus, logNote, user.id, occurredAt);
      }

      return {
        unit: findUnitByRef(db, current.id),
        equipment: repository.findEquipment(current.equipmentId),
      };
    });
  });
}
