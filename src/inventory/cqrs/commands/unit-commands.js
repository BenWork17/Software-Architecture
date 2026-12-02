import { AppError } from '../../../domain/errors.js';
import { validateEquipmentId } from '../../domain/catalog-rules.js';
import {
  assertManualUnitStatusTransition,
  generateNextUnitCode,
  validateConditionNote,
  validateCreateUnitInput,
} from '../../domain/unit-lifecycle.js';
import { assertStaff, COMMANDS } from '../bus.js';

export function registerUnitCommands(commandBus, repository, clock) {
  commandBus.register(COMMANDS.ADD_EQUIPMENT_UNIT, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền thêm thiết bị vật lý.');
    const equipmentId = validateEquipmentId(payload?.equipmentId);
    const input = validateCreateUnitInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(async () => {
      const equipment = await repository.findEquipment(equipmentId);
      if (!equipment) {
        throw new AppError(404, `Không tìm thấy loại thiết bị ${equipmentId}.`);
      }

      const existingCodes = await repository.listAllUnitCodes();
      const code = input.code ?? generateNextUnitCode(equipment.id, equipment.category, existingCodes);
      if (existingCodes.some((existing) => existing.toUpperCase() === code)) {
        throw new AppError(409, `Mã thiết bị vật lý ${code} đã tồn tại trong kho.`);
      }

      const created = await repository.insertEquipmentUnit({
        code,
        equipmentId: equipment.id,
        status: input.status,
        conditionNote: input.conditionNote,
        updatedAt: occurredAt,
      });

      await repository.addUnitStatusLog({
        unitId: created.id,
        fromStatus: null,
        toStatus: input.status,
        note: input.conditionNote || `Nhập mới thiết bị vật lý ${code}.`,
        actorId: user.id,
        createdAt: occurredAt,
      });

      return {
        unit: await repository.findUnitByRef(created.id),
        equipment: await repository.findEquipment(equipment.id),
      };
    });
  });

  commandBus.register(COMMANDS.UPDATE_EQUIPMENT_UNIT, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền cập nhật trạng thái và tình trạng thiết bị vật lý.');
    if (!payload || typeof payload !== 'object') {
      throw new AppError(400, 'Dữ liệu cập nhật thiết bị vật lý không hợp lệ.');
    }

    const occurredAt = clock().toISOString();

    return repository.transaction(async () => {
      const current = await repository.findUnitByRef(payload.unitRef);
      if (!current) {
        throw new AppError(404, 'Không tìm thấy thiết bị vật lý yêu cầu.');
      }

      const nextStatus = payload.status !== undefined && String(payload.status).trim() !== ''
        ? String(payload.status).trim()
        : current.status;
      const nextConditionNote = payload.conditionNote !== undefined
        ? validateConditionNote(payload.conditionNote)
        : current.conditionNote;

      const openMaintenance = await repository.findOpenMaintenanceByUnitId(current.id);
      assertManualUnitStatusTransition(current.status, nextStatus, {
        hasOpenMaintenance: Boolean(openMaintenance),
      });

      const statusChanged = nextStatus !== current.status;
      const noteChanged = nextConditionNote !== current.conditionNote;

      await repository.updateEquipmentUnit(current.id, {
        status: nextStatus,
        conditionNote: nextConditionNote,
        updatedAt: occurredAt,
      });

      if (statusChanged || noteChanged) {
        const logNote = payload.logNote
          ? validateConditionNote(payload.logNote)
          : (nextConditionNote || (statusChanged
              ? `Chuyển trạng thái từ ${current.status} sang ${nextStatus}.`
              : 'Cập nhật ghi chú tình trạng thiết bị.'));

        await repository.addUnitStatusLog({
          unitId: current.id,
          fromStatus: current.status,
          toStatus: nextStatus,
          note: logNote,
          actorId: user.id,
          createdAt: occurredAt,
        });
      }

      return {
        unit: await repository.findUnitByRef(current.id),
        equipment: await repository.findEquipment(current.equipmentId),
      };
    });
  });
}
