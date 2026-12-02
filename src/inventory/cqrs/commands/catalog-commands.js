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

async function getEquipmentWithUnits(repository, equipmentId) {
  const equipment = await repository.findEquipment(equipmentId);
  if (!equipment) return undefined;
  const unitsMap = await repository.listUnitsByEquipmentIds([equipmentId]);
  return { ...equipment, units: unitsMap.get(equipmentId) ?? [] };
}

export function registerCatalogCommands(commandBus, repository, clock) {
  commandBus.register(COMMANDS.CREATE_EQUIPMENT, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền thêm loại thiết bị vào danh mục.');
    const input = validateCreateEquipmentInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(async () => {
      const existingIds = await repository.listEquipmentIds();
      const id = input.id ?? generateNextEquipmentId(existingIds);

      if (existingIds.some((existing) => existing.toUpperCase() === id)) {
        throw new AppError(409, `Mã loại thiết bị ${id} đã tồn tại trong danh mục.`);
      }

      await repository.createEquipmentCatalog({
        id,
        name: input.name,
        category: input.category,
        description: input.description,
        photo: input.photo,
        storageLocation: input.storageLocation,
        isBorrowingPaused: input.isBorrowingPaused,
        initialUnits: input.initialUnits,
      });

      if (input.initialUnits > 0) {
        const existingCodes = await repository.listAllUnitCodes();
        for (let index = 0; index < input.initialUnits; index += 1) {
          const code = generateNextUnitCode(id, input.category, existingCodes);
          existingCodes.push(code);
          const createdUnit = await repository.insertEquipmentUnit({
            code,
            equipmentId: id,
            status: 'available',
            conditionNote: '',
            updatedAt: occurredAt,
          });
          await repository.addUnitStatusLog({
            unitId: createdUnit.id,
            fromStatus: null,
            toStatus: 'available',
            note: `Nhập kho khi khởi tạo loại thiết bị ${id}.`,
            actorId: user.id,
            createdAt: occurredAt,
          });
        }
      }

      return getEquipmentWithUnits(repository, id);
    });
  });

  commandBus.register(COMMANDS.UPDATE_EQUIPMENT, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền cập nhật danh mục thiết bị.');
    const equipmentId = validateEquipmentId(payload?.id);

    return repository.transaction(async () => {
      const current = await repository.findEquipment(equipmentId);
      if (!current) {
        throw new AppError(404, `Không tìm thấy loại thiết bị ${equipmentId}.`);
      }

      const fields = validateUpdateEquipmentInput(payload, current);
      await repository.updateEquipmentCatalog(equipmentId, fields);
      return getEquipmentWithUnits(repository, equipmentId);
    });
  });

  commandBus.register(COMMANDS.SET_EQUIPMENT_BORROWING_STATUS, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền tạm ngừng hoặc mở lại cho mượn thiết bị.');
    const equipmentId = validateEquipmentId(payload?.id);
    const { paused } = validateBorrowingStatusInput(payload);

    return repository.transaction(async () => {
      const current = await repository.findEquipment(equipmentId);
      if (!current) {
        throw new AppError(404, `Không tìm thấy loại thiết bị ${equipmentId}.`);
      }

      await repository.setEquipmentBorrowingPaused(equipmentId, paused);
      return getEquipmentWithUnits(repository, equipmentId);
    });
  });
}
