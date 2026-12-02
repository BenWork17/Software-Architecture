import { AppError } from '../../../domain/errors.js';
import {
  generateNextEquipmentId,
  validateBorrowingStatusInput,
  validateCreateEquipmentInput,
  validateEquipmentId,
  validateUpdateEquipmentInput,
} from '../../domain/catalog-rules.js';
import { generateNextUnitCode } from '../../domain/unit-lifecycle.js';
import { assertStaff, COMMANDS } from '../bus.js';

function getEquipmentWithUnits(repository, equipmentId) {
  const equipment = repository.findEquipment(equipmentId);
  if (!equipment) return undefined;
  const units = repository.database.prepare(`
    SELECT id, code, equipment_id AS equipmentId, status, condition_note AS conditionNote, updated_at AS updatedAt
    FROM equipment_units
    WHERE equipment_id = ?
    ORDER BY code ASC
  `).all(equipmentId);
  return { ...equipment, units };
}

export function registerCatalogCommands(commandBus, repository, clock) {
  commandBus.register(COMMANDS.CREATE_EQUIPMENT, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền thêm loại thiết bị vào danh mục.');
    const input = validateCreateEquipmentInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(() => {
      const db = repository.database;
      const existingIds = db.prepare('SELECT id FROM equipment').all().map((row) => row.id);
      const id = input.id ?? generateNextEquipmentId(existingIds);

      if (existingIds.some((existing) => existing.toUpperCase() === id)) {
        throw new AppError(409, `Mã loại thiết bị ${id} đã tồn tại trong danh mục.`);
      }

      db.prepare(`
        INSERT INTO equipment (
          id, name, category, description, photo, quantity, storage_location, is_borrowing_paused
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        input.name,
        input.category,
        input.description,
        input.photo,
        input.initialUnits,
        input.storageLocation,
        input.isBorrowingPaused ? 1 : 0
      );

      if (input.initialUnits > 0) {
        const existingCodes = db.prepare('SELECT code FROM equipment_units').all().map((row) => row.code);
        const insertUnit = db.prepare(`
          INSERT INTO equipment_units (code, equipment_id, status, condition_note, updated_at)
          VALUES (?, ?, 'available', '', ?)
        `);
        const insertLog = db.prepare(`
          INSERT INTO unit_status_logs (unit_id, from_status, to_status, note, actor_id, created_at)
          VALUES (?, NULL, 'available', ?, ?, ?)
        `);

        for (let index = 0; index < input.initialUnits; index += 1) {
          const code = generateNextUnitCode(id, input.category, existingCodes);
          existingCodes.push(code);
          const result = insertUnit.run(code, id, occurredAt);
          insertLog.run(
            Number(result.lastInsertRowid),
            `Nhập kho khi khởi tạo loại thiết bị ${id}.`,
            user.id,
            occurredAt
          );
        }
      }

      return getEquipmentWithUnits(repository, id);
    });
  });

  commandBus.register(COMMANDS.UPDATE_EQUIPMENT, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền cập nhật danh mục thiết bị.');
    const equipmentId = validateEquipmentId(payload?.id);

    return repository.transaction(() => {
      const current = repository.findEquipment(equipmentId);
      if (!current) {
        throw new AppError(404, `Không tìm thấy loại thiết bị ${equipmentId}.`);
      }

      const fields = validateUpdateEquipmentInput(payload, current);
      repository.database.prepare(`
        UPDATE equipment
        SET name = ?, category = ?, description = ?, photo = ?, storage_location = ?
        WHERE id = ?
      `).run(fields.name, fields.category, fields.description, fields.photo, fields.storageLocation, equipmentId);

      return getEquipmentWithUnits(repository, equipmentId);
    });
  });

  commandBus.register(COMMANDS.SET_EQUIPMENT_BORROWING_STATUS, (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền tạm ngừng hoặc mở lại cho mượn thiết bị.');
    const equipmentId = validateEquipmentId(payload?.id);
    const { paused } = validateBorrowingStatusInput(payload);

    return repository.transaction(() => {
      const current = repository.findEquipment(equipmentId);
      if (!current) {
        throw new AppError(404, `Không tìm thấy loại thiết bị ${equipmentId}.`);
      }

      repository.database.prepare(`
        UPDATE equipment SET is_borrowing_paused = ? WHERE id = ?
      `).run(paused ? 1 : 0, equipmentId);

      return getEquipmentWithUnits(repository, equipmentId);
    });
  });
}
