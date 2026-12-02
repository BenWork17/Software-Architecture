/**
 * Các hàm ánh xạ thuần (pure mappers) chuyển đổi document MongoDB sang cấu trúc dữ liệu (DTO)
 * dùng chung giữa tầng Data Access và tầng Application/Presentation.
 * Tách riêng khỏi lớp truy vấn giúp dễ đọc và dễ đặt breakpoint kiểm tra từng trường dữ liệu.
 */

export function mapEquipmentWithStats(equipmentDocs, unitDocs) {
  const statsByEquipment = new Map();
  for (const doc of equipmentDocs) {
    statsByEquipment.set(doc._id, {
      totalUnits: 0,
      available: 0,
      reservedCount: 0,
      borrowedCount: 0,
      maintenanceCount: 0,
      retiredCount: 0,
    });
  }

  for (const unit of unitDocs) {
    const entry = statsByEquipment.get(unit.equipmentId);
    if (!entry) continue;
    entry.totalUnits += 1;
    if (unit.status === 'available') entry.available += 1;
    else if (unit.status === 'reserved') entry.reservedCount += 1;
    else if (unit.status === 'borrowed') entry.borrowedCount += 1;
    else if (unit.status === 'maintenance') entry.maintenanceCount += 1;
    else if (unit.status === 'retired') entry.retiredCount += 1;
  }

  return equipmentDocs.map((doc) => {
    const stats = statsByEquipment.get(doc._id);
    const isBorrowingPaused = Boolean(doc.isBorrowingPaused);
    return {
      id: doc._id,
      name: doc.name,
      category: doc.category,
      description: doc.description,
      photo: doc.photo,
      quantity: doc.quantity,
      storageLocation: doc.storageLocation ?? '',
      isBorrowingPaused,
      ...stats,
      canBorrow: !isBorrowingPaused && stats.available > 0,
    };
  });
}

export function mapUnit(unitDoc) {
  return {
    id: unitDoc._id,
    code: unitDoc.code,
    equipmentId: unitDoc.equipmentId,
    status: unitDoc.status,
    conditionNote: unitDoc.conditionNote ?? '',
    updatedAt: unitDoc.updatedAt ?? null,
  };
}

export function mapLoanItem(itemDoc, unit, equipment) {
  return {
    id: itemDoc._id,
    loanId: itemDoc.loanId,
    equipmentId: itemDoc.equipmentId,
    unitId: itemDoc.unitId,
    status: itemDoc.status,
    handoverAccessoriesOk: itemDoc.handoverAccessoriesOk ?? null,
    handoverCondition: itemDoc.handoverCondition ?? null,
    handoverNote: itemDoc.handoverNote ?? '',
    handedOverAt: itemDoc.handedOverAt ?? null,
    handedOverBy: itemDoc.handedOverBy ?? null,
    returnAccessoriesStatus: itemDoc.returnAccessoriesStatus ?? null,
    returnCondition: itemDoc.returnCondition ?? null,
    returnNote: itemDoc.returnNote ?? '',
    returnedAt: itemDoc.returnedAt ?? null,
    returnedBy: itemDoc.returnedBy ?? null,
    unitCode: unit?.code ?? itemDoc.unitCode,
    unitStatus: unit?.status ?? null,
    equipmentName: equipment?.name ?? '',
    category: equipment?.category ?? '',
  };
}

export function mapLoanExtension(extDoc, usersMap) {
  return {
    id: extDoc._id,
    loanId: extDoc.loanId,
    requestedBy: extDoc.requestedBy,
    reason: extDoc.reason,
    extraDays: extDoc.extraDays,
    previousDueAt: extDoc.previousDueAt,
    proposedDueAt: extDoc.proposedDueAt,
    status: extDoc.status,
    reviewedBy: extDoc.reviewedBy ?? null,
    reviewNote: extDoc.reviewNote ?? '',
    createdAt: extDoc.createdAt,
    reviewedAt: extDoc.reviewedAt ?? null,
    reviewedByName: extDoc.reviewedBy ? (usersMap.get(extDoc.reviewedBy)?.name ?? null) : null,
  };
}

export function mapLoanDocument(loanDoc, { equipmentMap, usersMap, itemsByLoan, extensionsByLoan }) {
  const primaryEq = equipmentMap.get(loanDoc.equipmentId);
  const borrower = usersMap.get(loanDoc.borrowerId);
  const lines = (loanDoc.lines ?? []).map((line) => {
    const eq = equipmentMap.get(line.equipmentId);
    return {
      id: line.id,
      loanId: loanDoc._id,
      equipmentId: line.equipmentId,
      quantity: line.quantity,
      equipmentName: eq?.name ?? '',
      category: eq?.category ?? '',
    };
  });

  return {
    id: loanDoc._id,
    equipmentId: loanDoc.equipmentId,
    borrowerId: loanDoc.borrowerId,
    purpose: loanDoc.purpose,
    status: loanDoc.status,
    createdAt: loanDoc.createdAt,
    updatedAt: loanDoc.updatedAt,
    dueAt: loanDoc.dueAt ?? null,
    originalDueAt: loanDoc.originalDueAt ?? null,
    handedOverAt: loanDoc.handedOverAt ?? null,
    returnedAt: loanDoc.returnedAt ?? null,
    equipmentName: primaryEq?.name ?? '',
    category: primaryEq?.category ?? '',
    borrowerName: borrower?.name ?? loanDoc.borrowerId,
    lines,
    items: itemsByLoan.get(loanDoc._id) ?? [],
    extensions: extensionsByLoan.get(loanDoc._id) ?? [],
  };
}

export function mapLoanHistory(historyDoc, usersMap) {
  return {
    id: historyDoc._id,
    actorId: historyDoc.actorId ?? null,
    actorName: historyDoc.actorId ? (usersMap.get(historyDoc.actorId)?.name ?? null) : null,
    action: historyDoc.action,
    fromStatus: historyDoc.fromStatus ?? null,
    toStatus: historyDoc.toStatus,
    note: historyDoc.note ?? null,
    occurredAt: historyDoc.occurredAt,
  };
}

export function mapMaintenanceRecord(recordDoc, { unitMap, loanMap, equipmentMap, usersMap }) {
  const unit = unitMap.get(recordDoc.unitId);
  const eq = unit ? equipmentMap.get(unit.equipmentId) : null;
  const loan = recordDoc.loanId != null ? loanMap.get(recordDoc.loanId) : null;
  return {
    id: recordDoc._id,
    ticketCode: recordDoc.ticketCode ?? null,
    unitId: recordDoc.unitId,
    loanId: recordDoc.loanId ?? null,
    loanItemId: recordDoc.loanItemId ?? null,
    issueType: recordDoc.issueType,
    description: recordDoc.description,
    status: recordDoc.status,
    reportedBy: recordDoc.reportedBy,
    reportedAt: recordDoc.reportedAt,
    startedAt: recordDoc.startedAt ?? null,
    handledBy: recordDoc.handledBy ?? null,
    resolutionNote: recordDoc.resolutionNote ?? '',
    outcome: recordDoc.outcome ?? null,
    resolvedAt: recordDoc.resolvedAt ?? null,
    unitCode: unit?.code ?? recordDoc.unitCode,
    unitStatus: unit?.status ?? 'maintenance',
    unitConditionNote: unit?.conditionNote ?? '',
    equipmentId: eq?._id ?? unit?.equipmentId ?? '',
    equipmentName: eq?.name ?? '',
    category: eq?.category ?? '',
    storageLocation: eq?.storageLocation ?? '',
    borrowerName: loan ? (usersMap.get(loan.borrowerId)?.name ?? loan.borrowerId) : null,
    reportedByName: usersMap.get(recordDoc.reportedBy)?.name ?? recordDoc.reportedBy,
    handledByName: recordDoc.handledBy ? (usersMap.get(recordDoc.handledBy)?.name ?? recordDoc.handledBy) : null,
  };
}

export function mapNotification(doc) {
  return {
    id: doc._id,
    loanId: doc.loanId,
    type: doc.type,
    title: doc.title,
    message: doc.message,
    createdAt: doc.createdAt,
    readAt: doc.readAt ?? null,
  };
}

export function mapLoanReminder(doc) {
  return {
    id: doc._id,
    loanId: doc.loanId,
    reminderType: doc.reminderType,
    dueAt: doc.dueAt,
    sentAt: doc.sentAt,
  };
}
