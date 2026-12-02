import { AppError } from '../../../domain/errors.js';
import {
  formatTicketCode,
  validateCompleteMaintenanceInput,
  validateCreateMaintenanceInput,
  validateStartMaintenanceInput,
  validateUpdateMaintenanceProgressInput,
} from '../../domain/maintenance-rules.js';
import { assertStaff, COMMANDS } from '../bus.js';

function assertPositiveId(id, message) {
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
    throw new AppError(404, message);
  }
}

export function registerMaintenanceCommands(commandBus, repository, clock) {
  commandBus.register(COMMANDS.CREATE_MAINTENANCE_TICKET, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền lập phiếu bảo trì.');
    const input = validateCreateMaintenanceInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(async () => {
      const unit = await repository.findUnitByRef(input.unitRef);
      if (!unit) {
        throw new AppError(404, `Không tìm thấy thiết bị vật lý ${input.unitRef}.`);
      }

      if (!['available', 'maintenance'].includes(unit.status)) {
        throw new AppError(
          409,
          `Thiết bị ${unit.code} hiện ở trạng thái ${unit.status} nên không thể lập phiếu bảo trì chủ động.`
        );
      }

      const existingOpen = await repository.findOpenMaintenanceByUnitId(unit.id);
      if (existingOpen) {
        throw new AppError(
          409,
          `Thiết bị ${unit.code} đã có bản ghi bảo trì đang mở (#${existingOpen.id}). Hãy tiếp tục xử lý trên bản ghi đó.`
        );
      }

      const { id: recordId, ticketCode } = await repository.createProactiveMaintenance({
        unitId: unit.id,
        unitCode: unit.code,
        issueType: input.issueType,
        description: input.description,
        reportedBy: user.id,
        reportedAt: occurredAt,
        resolutionNote: input.resolutionNote,
        formatTicketCode,
      });

      const previousStatus = unit.status;
      await repository.updateEquipmentUnit(unit.id, {
        status: 'maintenance',
        conditionNote: input.description.slice(0, 240),
        updatedAt: occurredAt,
      });

      await repository.addUnitStatusLog({
        unitId: unit.id,
        fromStatus: previousStatus,
        toStatus: 'maintenance',
        note: `Lập phiếu bảo trì ${ticketCode}: ${input.description}`,
        actorId: user.id,
        createdAt: occurredAt,
      });

      return {
        maintenance: await repository.findMaintenanceRecordById(recordId),
        unit: await repository.findUnitByRef(unit.id),
        equipment: await repository.findEquipment(unit.equipmentId),
      };
    });
  });

  commandBus.register(COMMANDS.START_MAINTENANCE_TICKET, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền lập phiếu bảo trì.');
    const recordId = Number(payload?.id);
    assertPositiveId(recordId, 'Không tìm thấy bản ghi bảo trì.');
    const { resolutionNote } = validateStartMaintenanceInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(async () => {
      const record = await repository.findMaintenanceRecordById(recordId);
      if (!record) throw new AppError(404, 'Không tìm thấy bản ghi bảo trì.');
      if (record.status === 'resolved') {
        throw new AppError(409, 'Phiếu bảo trì này đã hoàn tất trước đó.');
      }
      if (record.status === 'in_progress') {
        throw new AppError(409, `Phiếu bảo trì ${record.ticketCode ?? `#${record.id}`} đã được lập và đang xử lý.`);
      }

      const ticketCode = record.ticketCode ?? formatTicketCode(record.id);
      const nextResolution = resolutionNote || record.resolutionNote || '';

      await repository.updateMaintenanceRecord(record.id, {
        ticketCode,
        status: 'in_progress',
        startedAt: occurredAt,
        handledBy: user.id,
        resolutionNote: nextResolution,
        expectedStatuses: ['pending'],
      });

      return {
        maintenance: await repository.findMaintenanceRecordById(record.id),
        unit: await repository.findUnitByRef(record.unitId),
        equipment: await repository.findEquipment(record.equipmentId),
      };
    });
  });

  commandBus.register(COMMANDS.UPDATE_MAINTENANCE_PROGRESS, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền ghi nội dung xử lý bảo trì.');
    const recordId = Number(payload?.id);
    assertPositiveId(recordId, 'Không tìm thấy phiếu bảo trì.');
    const { resolutionNote } = validateUpdateMaintenanceProgressInput(payload);
    const occurredAt = clock().toISOString();

    return repository.transaction(async () => {
      const record = await repository.findMaintenanceRecordById(recordId);
      if (!record) throw new AppError(404, 'Không tìm thấy phiếu bảo trì.');
      if (record.status === 'resolved') {
        throw new AppError(409, 'Phiếu bảo trì đã hoàn tất nên không thể chỉnh sửa nội dung xử lý.');
      }

      const ticketCode = record.ticketCode ?? formatTicketCode(record.id);
      const startedAt = record.startedAt ?? occurredAt;

      await repository.updateMaintenanceRecord(record.id, {
        ticketCode,
        status: 'in_progress',
        startedAt,
        handledBy: user.id,
        resolutionNote,
      });

      return {
        maintenance: await repository.findMaintenanceRecordById(record.id),
        unit: await repository.findUnitByRef(record.unitId),
        equipment: await repository.findEquipment(record.equipmentId),
      };
    });
  });

  commandBus.register(COMMANDS.COMPLETE_MAINTENANCE, async (payload, { user }) => {
    assertStaff(user, 'Chỉ thủ kho có quyền xác nhận đưa thiết bị sau bảo trì về kho.');
    const recordId = Number(payload?.id);
    assertPositiveId(recordId, 'Không tìm thấy phiếu bảo trì.');
    const occurredAt = clock().toISOString();

    return repository.transaction(async () => {
      const record = await repository.findMaintenanceRecordById(recordId);
      if (!record) throw new AppError(404, 'Không tìm thấy phiếu bảo trì.');
      if (record.status === 'resolved') {
        throw new AppError(409, 'Phiếu bảo trì này đã được xác nhận hoàn tất trước đó.');
      }

      const validated = validateCompleteMaintenanceInput(payload, record);
      const ticketCode = record.ticketCode ?? formatTicketCode(record.id);
      const startedAt = record.startedAt ?? occurredAt;

      const updatedRecord = await repository.updateMaintenanceRecord(record.id, {
        ticketCode,
        status: 'resolved',
        startedAt,
        handledBy: user.id,
        resolutionNote: validated.resolutionNote,
        outcome: validated.outcome,
        resolvedAt: occurredAt,
        expectedStatuses: ['pending', 'in_progress'],
      });

      if (!updatedRecord) {
        throw new AppError(409, 'Phiếu bảo trì đã thay đổi trạng thái trước đó.');
      }

      const unitUpdated = await repository.updateEquipmentUnit(record.unitId, {
        status: validated.nextUnitStatus,
        conditionNote: validated.conditionNote,
        updatedAt: occurredAt,
        expectedStatus: 'maintenance',
      });

      if (!unitUpdated) {
        throw new AppError(409, `Thiết bị ${record.unitCode} không còn ở trạng thái đang bảo trì.`);
      }

      const logMessage = validated.outcome === 'returned_to_stock'
        ? `Hoàn tất phiếu ${ticketCode} — đưa thiết bị về kho sẵn sàng: ${validated.resolutionNote}`
        : `Hoàn tất phiếu ${ticketCode} — chuyển ngừng sử dụng: ${validated.resolutionNote}`;

      await repository.addUnitStatusLog({
        unitId: record.unitId,
        fromStatus: 'maintenance',
        toStatus: validated.nextUnitStatus,
        note: logMessage,
        actorId: user.id,
        createdAt: occurredAt,
      });

      return {
        maintenance: await repository.findMaintenanceRecordById(record.id),
        unit: await repository.findUnitByRef(record.unitId),
        equipment: await repository.findEquipment(record.equipmentId),
      };
    });
  });
}
