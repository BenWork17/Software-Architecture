import { AppError } from '../../domain/errors.js';

export const COMMANDS = Object.freeze({
  CREATE_EQUIPMENT: 'inventory.CreateEquipment',
  UPDATE_EQUIPMENT: 'inventory.UpdateEquipment',
  SET_EQUIPMENT_BORROWING_STATUS: 'inventory.SetEquipmentBorrowingStatus',
  ADD_EQUIPMENT_UNIT: 'inventory.AddEquipmentUnit',
  UPDATE_EQUIPMENT_UNIT: 'inventory.UpdateEquipmentUnit',
  CREATE_MAINTENANCE_TICKET: 'inventory.CreateMaintenanceTicket',
  START_MAINTENANCE_TICKET: 'inventory.StartMaintenanceTicket',
  UPDATE_MAINTENANCE_PROGRESS: 'inventory.UpdateMaintenanceProgress',
  COMPLETE_MAINTENANCE: 'inventory.CompleteMaintenance',
});

export const QUERIES = Object.freeze({
  SEARCH_CATALOG: 'inventory.SearchCatalog',
  GET_EQUIPMENT_DETAIL: 'inventory.GetEquipmentDetail',
  LIST_MAINTENANCE_RECORDS: 'inventory.ListMaintenanceRecords',
  GET_MAINTENANCE_DETAIL: 'inventory.GetMaintenanceDetail',
  GET_EQUIPMENT_UNIT_HISTORY: 'inventory.GetEquipmentUnitHistory',
});

export function assertStaff(user, message = 'Chỉ thủ kho có quyền thực hiện thao tác quản lý kho này.') {
  if (!user || user.role !== 'staff') {
    throw new AppError(403, message);
  }
}

export function assertStaffOrAdmin(user, message = 'Chỉ thủ kho và quản trị viên có quyền xem thông tin kho này.') {
  if (!user || !['staff', 'admin'].includes(user.role)) {
    throw new AppError(403, message);
  }
}

export class CommandBus {
  #handlers = new Map();

  register(commandType, handler) {
    if (this.#handlers.has(commandType)) {
      throw new Error(`Command handler already registered: ${commandType}`);
    }
    this.#handlers.set(commandType, handler);
    return this;
  }

  async dispatch(commandType, payload, context) {
    const handler = this.#handlers.get(commandType);
    if (!handler) {
      throw new AppError(500, `Không tìm thấy command handler: ${commandType}`);
    }
    return handler(payload, context);
  }
}

export class QueryBus {
  #handlers = new Map();

  register(queryType, handler) {
    if (this.#handlers.has(queryType)) {
      throw new Error(`Query handler already registered: ${queryType}`);
    }
    this.#handlers.set(queryType, handler);
    return this;
  }

  async execute(queryType, params, context) {
    const handler = this.#handlers.get(queryType);
    if (!handler) {
      throw new AppError(500, `Không tìm thấy query handler: ${queryType}`);
    }
    return handler(params, context);
  }
}
