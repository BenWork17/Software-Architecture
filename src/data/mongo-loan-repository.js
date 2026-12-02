import { AsyncLocalStorage } from 'node:async_hooks';
import { NotificationObserver } from '../domain/loan-events.js';
import { unitCodePrefix } from './migrations.js';

const DEMO_EQUIPMENT = [
  { _id: 'TB-001', name: 'Máy ảnh Sony A6400', category: 'imaging', description: 'Máy ảnh không gương lật với ống kính 16–50 mm.', photo: 'camera', quantity: 5 },
  { _id: 'TB-002', name: 'Gimbal DJI Ronin-SC', category: 'accessories', description: 'Gimbal 3 trục cho máy ảnh nhỏ gọn.', photo: 'gimbal', quantity: 3 },
  { _id: 'TB-003', name: 'Máy ghi âm Zoom H5', category: 'audio', description: 'Máy ghi âm cầm tay kèm micro stereo.', photo: 'recorder', quantity: 1 },
  { _id: 'TB-004', name: 'Ổ cứng SanDisk Extreme', category: 'storage', description: 'Ổ SSD di động 1 TB, kết nối USB-C.', photo: 'ssd', quantity: 4 },
];

const COUNTER_NAMES = [
  'equipment_units',
  'loans',
  'loan_lines',
  'loan_items',
  'loan_extensions',
  'maintenance_records',
  'loan_history',
  'notifications',
];

const COLLECTION_NAMES = [
  'counters',
  'users',
  'equipment',
  'equipment_units',
  'loans',
  'loan_items',
  'loan_extensions',
  'maintenance_records',
  'loan_history',
  'notifications',
];

/**
 * Tầng Data Access trên MongoDB cho toàn bộ nghiệp vụ của Bảo và luồng phiếu mượn:
 * danh mục, thiết bị vật lý, phiếu mượn, bàn giao, gia hạn, nhận trả từng chiếc,
 * hàng đợi bảo trì, lịch sử xử lý và thông báo.
 *
 * Giữ cùng interface với SqliteRepository để tiêm trực tiếp vào LoanService qua Dependency Injection.
 */
export class MongoLoanRepository {
  #client;
  #db;
  #txStorage = new AsyncLocalStorage();
  #accounts;
  #users;
  #counters;
  #equipment;
  #units;
  #loans;
  #loanItems;
  #loanExtensions;
  #maintenance;
  #loanHistory;
  #notifications;

  constructor(client, db) {
    this.#client = client;
    this.#db = db;
    this.#accounts = db.collection('accounts');
    this.#users = db.collection('users');
    this.#counters = db.collection('counters');
    this.#equipment = db.collection('equipment');
    this.#units = db.collection('equipment_units');
    this.#loans = db.collection('loans');
    this.#loanItems = db.collection('loan_items');
    this.#loanExtensions = db.collection('loan_extensions');
    this.#maintenance = db.collection('maintenance_records');
    this.#loanHistory = db.collection('loan_history');
    this.#notifications = db.collection('notifications');
  }

  #session() {
    return this.#txStorage.getStore();
  }

  #opts(extra = {}) {
    const session = this.#session();
    return session ? { ...extra, session } : extra;
  }

  async #nextId(name) {
    const doc = await this.#counters.findOneAndUpdate(
      { _id: name },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' }
    );
    return doc.seq;
  }

  async init() {
    if (typeof this.#db.createCollection === 'function') {
      for (const name of COLLECTION_NAMES) {
        try {
          await this.#db.createCollection(name);
        } catch (error) {
          if (error?.code !== 48 && error?.codeName !== 'NamespaceExists') throw error;
        }
      }
    }

    for (const name of COUNTER_NAMES) {
      await this.#counters.updateOne({ _id: name }, { $setOnInsert: { seq: 0 } }, { upsert: true });
    }

    await this.#equipment.createIndex({ category: 1 });
    await this.#units.createIndex({ code: 1 }, { unique: true });
    await this.#units.createIndex({ equipmentId: 1, status: 1, code: 1 });
    await this.#loans.createIndex({ borrowerId: 1, createdAt: -1 });
    await this.#loans.createIndex({ status: 1, dueAt: 1 });
    await this.#loanItems.createIndex({ loanId: 1, unitCode: 1 });
    await this.#loanItems.createIndex({ loanId: 1, unitId: 1 }, { unique: true });
    await this.#loanItems.createIndex(
      { unitId: 1 },
      { unique: true, partialFilterExpression: { status: { $in: ['reserved', 'borrowed'] } } }
    );
    await this.#loanExtensions.createIndex({ loanId: 1, status: 1 });
    await this.#loanExtensions.createIndex({ loanId: 1, createdAt: 1 });
    await this.#maintenance.createIndex({ loanItemId: 1 }, { unique: true });
    await this.#maintenance.createIndex({ status: 1, reportedAt: -1 });
    await this.#loanHistory.createIndex({ loanId: 1, _id: -1 });
    await this.#notifications.createIndex({ loanId: 1, eventKey: 1 }, { unique: true });
    await this.#notifications.createIndex({ userId: 1, createdAt: -1 });
  }

  async transaction(work) {
    if (this.#txStorage.getStore()) return work();

    return this.#client.withSession(async (session) => {
      let output;
      await session.withTransaction(async () => {
        output = await this.#txStorage.run(session, () => work());
      });
      return output;
    });
  }

  async #userDirectory(ids) {
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    const map = new Map();
    if (!uniqueIds.length) return map;

    const accountDocs = await this.#accounts.find({ _id: { $in: uniqueIds } }, this.#opts()).toArray();
    for (const doc of accountDocs) {
      map.set(doc._id, { id: doc._id, name: doc.name, role: doc.role });
    }

    const missing = uniqueIds.filter((id) => !map.has(id));
    if (missing.length) {
      const userDocs = await this.#users.find({ _id: { $in: missing } }, this.#opts()).toArray();
      for (const doc of userDocs) {
        map.set(doc._id, { id: doc._id, name: doc.name, role: doc.role });
      }
    }
    return map;
  }

  async getDemoUser(role) {
    const id = `demo-${role}`;
    const account = await this.#accounts.findOne({ _id: id }, this.#opts());
    if (account) return { id: account._id, name: account.name, role: account.role };
    const fallback = await this.#users.findOne({ _id: id }, this.#opts());
    return fallback ? { id: fallback._id, name: fallback.name, role: fallback.role } : null;
  }

  async upsertUser({ id, name, role }) {
    await this.#users.updateOne(
      { _id: id },
      { $set: { name, role } },
      { upsert: true, ...this.#opts() }
    );
  }

  async #formatEquipment(equipmentDocs) {
    if (!equipmentDocs.length) return [];
    const ids = equipmentDocs.map((doc) => doc._id);
    const units = await this.#units.find({ equipmentId: { $in: ids } }, this.#opts()).toArray();

    const stats = new Map();
    for (const id of ids) {
      stats.set(id, { available: 0, reservedCount: 0, borrowedCount: 0, maintenanceCount: 0 });
    }
    for (const unit of units) {
      const entry = stats.get(unit.equipmentId);
      if (!entry) continue;
      if (unit.status === 'available') entry.available += 1;
      else if (unit.status === 'reserved') entry.reservedCount += 1;
      else if (unit.status === 'borrowed') entry.borrowedCount += 1;
      else if (unit.status === 'maintenance') entry.maintenanceCount += 1;
    }

    return equipmentDocs.map((doc) => ({
      id: doc._id,
      name: doc.name,
      category: doc.category,
      description: doc.description,
      photo: doc.photo,
      quantity: doc.quantity,
      ...stats.get(doc._id),
    }));
  }

  async listEquipment() {
    const docs = await this.#equipment.find({}, this.#opts()).sort({ _id: 1 }).toArray();
    return this.#formatEquipment(docs);
  }

  async findEquipment(id) {
    const doc = await this.#equipment.findOne({ _id: id }, this.#opts());
    return doc ? (await this.#formatEquipment([doc]))[0] : undefined;
  }

  async findAvailableUnits(equipmentId, limit) {
    const docs = await this.#units
      .find({ equipmentId, status: 'available' }, this.#opts())
      .sort({ code: 1 })
      .limit(limit)
      .toArray();
    return docs.map((unit) => ({
      id: unit._id,
      code: unit.code,
      equipmentId: unit.equipmentId,
      status: unit.status,
      conditionNote: unit.conditionNote ?? '',
    }));
  }

  async #hydrateLoans(loanDocs) {
    if (!loanDocs.length) return [];

    const loanIds = loanDocs.map((doc) => doc._id);
    const [itemDocs, extensionDocs] = await Promise.all([
      this.#loanItems.find({ loanId: { $in: loanIds } }, this.#opts()).sort({ unitCode: 1, _id: 1 }).toArray(),
      this.#loanExtensions.find({ loanId: { $in: loanIds } }, this.#opts()).sort({ createdAt: 1, _id: 1 }).toArray(),
    ]);

    const equipmentIds = new Set();
    const userIds = new Set();
    const unitIds = new Set();

    for (const loan of loanDocs) {
      equipmentIds.add(loan.equipmentId);
      userIds.add(loan.borrowerId);
      for (const line of loan.lines ?? []) equipmentIds.add(line.equipmentId);
    }
    for (const item of itemDocs) {
      equipmentIds.add(item.equipmentId);
      unitIds.add(item.unitId);
    }
    for (const ext of extensionDocs) {
      if (ext.reviewedBy) userIds.add(ext.reviewedBy);
    }

    const [equipmentDocs, unitDocs, usersMap] = await Promise.all([
      this.#equipment.find({ _id: { $in: [...equipmentIds] } }, this.#opts()).toArray(),
      unitIds.size ? this.#units.find({ _id: { $in: [...unitIds] } }, this.#opts()).toArray() : [],
      this.#userDirectory([...userIds]),
    ]);

    const equipmentMap = new Map(equipmentDocs.map((doc) => [doc._id, doc]));
    const unitMap = new Map(unitDocs.map((doc) => [doc._id, doc]));

    const itemsByLoan = new Map();
    for (const item of itemDocs) {
      const unit = unitMap.get(item.unitId);
      const eq = equipmentMap.get(item.equipmentId);
      const list = itemsByLoan.get(item.loanId) ?? [];
      list.push({
        id: item._id,
        loanId: item.loanId,
        equipmentId: item.equipmentId,
        unitId: item.unitId,
        status: item.status,
        handoverAccessoriesOk: item.handoverAccessoriesOk ?? null,
        handoverCondition: item.handoverCondition ?? null,
        handoverNote: item.handoverNote ?? '',
        handedOverAt: item.handedOverAt ?? null,
        handedOverBy: item.handedOverBy ?? null,
        returnAccessoriesStatus: item.returnAccessoriesStatus ?? null,
        returnCondition: item.returnCondition ?? null,
        returnNote: item.returnNote ?? '',
        returnedAt: item.returnedAt ?? null,
        returnedBy: item.returnedBy ?? null,
        unitCode: unit?.code ?? item.unitCode,
        unitStatus: unit?.status ?? null,
        equipmentName: eq?.name ?? '',
        category: eq?.category ?? '',
      });
      itemsByLoan.set(item.loanId, list);
    }

    const extensionsByLoan = new Map();
    for (const ext of extensionDocs) {
      const list = extensionsByLoan.get(ext.loanId) ?? [];
      list.push({
        id: ext._id,
        loanId: ext.loanId,
        requestedBy: ext.requestedBy,
        reason: ext.reason,
        extraDays: ext.extraDays,
        previousDueAt: ext.previousDueAt,
        proposedDueAt: ext.proposedDueAt,
        status: ext.status,
        reviewedBy: ext.reviewedBy ?? null,
        reviewNote: ext.reviewNote ?? '',
        createdAt: ext.createdAt,
        reviewedAt: ext.reviewedAt ?? null,
        reviewedByName: ext.reviewedBy ? (usersMap.get(ext.reviewedBy)?.name ?? null) : null,
      });
      extensionsByLoan.set(ext.loanId, list);
    }

    return loanDocs.map((doc) => {
      const primaryEq = equipmentMap.get(doc.equipmentId);
      const borrower = usersMap.get(doc.borrowerId);
      const lines = (doc.lines ?? []).map((line) => {
        const eq = equipmentMap.get(line.equipmentId);
        return {
          id: line.id,
          loanId: doc._id,
          equipmentId: line.equipmentId,
          quantity: line.quantity,
          equipmentName: eq?.name ?? '',
          category: eq?.category ?? '',
        };
      });

      return {
        id: doc._id,
        equipmentId: doc.equipmentId,
        borrowerId: doc.borrowerId,
        purpose: doc.purpose,
        status: doc.status,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        dueAt: doc.dueAt ?? null,
        originalDueAt: doc.originalDueAt ?? null,
        handedOverAt: doc.handedOverAt ?? null,
        returnedAt: doc.returnedAt ?? null,
        equipmentName: primaryEq?.name ?? '',
        category: primaryEq?.category ?? '',
        borrowerName: borrower?.name ?? doc.borrowerId,
        lines,
        items: itemsByLoan.get(doc._id) ?? [],
        extensions: extensionsByLoan.get(doc._id) ?? [],
      };
    });
  }

  async listLoans(user) {
    const filter = ['staff', 'admin'].includes(user.role) ? {} : { borrowerId: user.id };
    const docs = await this.#loans.find(filter, this.#opts()).sort({ createdAt: -1, _id: -1 }).toArray();
    return this.#hydrateLoans(docs);
  }

  async findLoan(id) {
    const doc = await this.#loans.findOne({ _id: id }, this.#opts());
    return doc ? (await this.#hydrateLoans([doc]))[0] : undefined;
  }

  async addLoan({ equipmentId, lines, borrowerId, purpose, createdAt }) {
    const normalizedLines = lines?.length ? lines : [{ equipmentId, quantity: 1 }];
    const loanId = await this.#nextId('loans');
    const embeddedLines = [];
    for (const line of normalizedLines) {
      embeddedLines.push({
        id: await this.#nextId('loan_lines'),
        equipmentId: line.equipmentId,
        quantity: line.quantity,
      });
    }

    await this.#loans.insertOne(
      {
        _id: loanId,
        equipmentId: normalizedLines[0].equipmentId,
        borrowerId,
        purpose,
        status: 'pending',
        createdAt,
        updatedAt: createdAt,
        dueAt: null,
        originalDueAt: null,
        handedOverAt: null,
        returnedAt: null,
        lines: embeddedLines,
      },
      this.#opts()
    );
    return this.findLoan(loanId);
  }

  async reserveLoanUnits(loanId, allocations, updatedAt) {
    for (const { equipmentId, unitId } of allocations) {
      const updated = await this.#units.findOneAndUpdate(
        { _id: unitId, status: 'available' },
        { $set: { status: 'reserved', updatedAt } },
        this.#opts({ returnDocument: 'after' })
      );
      if (!updated) throw new Error(`Không thể giữ chỗ thiết bị #${unitId}.`);

      await this.#loanItems.insertOne(
        {
          _id: await this.#nextId('loan_items'),
          loanId,
          equipmentId,
          unitId,
          unitCode: updated.code,
          status: 'reserved',
          handoverAccessoriesOk: null,
          handoverCondition: null,
          handoverNote: '',
          handedOverAt: null,
          handedOverBy: null,
          returnAccessoriesStatus: null,
          returnCondition: null,
          returnNote: '',
          returnedAt: null,
          returnedBy: null,
        },
        this.#opts()
      );
    }
  }

  async releaseReservedUnits(loanId, updatedAt) {
    const reservedItems = await this.#loanItems.find({ loanId, status: 'reserved' }, this.#opts()).toArray();
    const unitIds = reservedItems.map((item) => item.unitId);

    const unitsResult = unitIds.length
      ? await this.#units.updateMany(
          { _id: { $in: unitIds }, status: 'reserved' },
          { $set: { status: 'available', updatedAt } },
          this.#opts()
        )
      : { modifiedCount: 0 };

    const itemsResult = await this.#loanItems.updateMany(
      { loanId, status: 'reserved' },
      { $set: { status: 'released' } },
      this.#opts()
    );

    if (unitsResult.modifiedCount !== itemsResult.modifiedCount) {
      throw new Error(`Không thể giải phóng đầy đủ thiết bị của phiếu #${loanId}.`);
    }
  }

  async addLoanHistory({ id, actorId = null, action, fromStatus = null, toStatus, note = null, occurredAt }) {
    await this.#loanHistory.insertOne(
      {
        _id: await this.#nextId('loan_history'),
        loanId: id,
        actorId,
        action,
        fromStatus,
        toStatus,
        note,
        occurredAt,
      },
      this.#opts()
    );
  }

  async listLoanHistory(id) {
    const docs = await this.#loanHistory.find({ loanId: id }, this.#opts()).sort({ _id: -1 }).toArray();
    const users = await this.#userDirectory(docs.map((doc) => doc.actorId));
    return docs.map((doc) => ({
      id: doc._id,
      actorId: doc.actorId ?? null,
      actorName: doc.actorId ? (users.get(doc.actorId)?.name ?? null) : null,
      action: doc.action,
      fromStatus: doc.fromStatus ?? null,
      toStatus: doc.toStatus,
      note: doc.note ?? null,
      occurredAt: doc.occurredAt,
    }));
  }

  async updateLoan(id, status, updatedAt, dueAt) {
    await this.#loans.updateOne(
      { _id: id },
      { $set: { status, updatedAt, dueAt: dueAt ?? null } },
      this.#opts()
    );
  }

  async recordHandover(loanId, inspections, staffId, dueAt, occurredAt) {
    for (const entry of inspections) {
      const itemResult = await this.#loanItems.updateOne(
        { _id: entry.loanItemId, loanId, status: 'reserved' },
        {
          $set: {
            status: 'borrowed',
            handoverAccessoriesOk: Boolean(entry.accessoriesOk),
            handoverCondition: entry.condition,
            handoverNote: entry.note,
            handedOverAt: occurredAt,
            handedOverBy: staffId,
          },
        },
        this.#opts()
      );
      if (itemResult.modifiedCount !== 1) {
        throw new Error(`Không thể bàn giao mục thiết bị #${entry.loanItemId}.`);
      }

      const unitUpdate = { status: 'borrowed', updatedAt: occurredAt };
      if (entry.note) unitUpdate.conditionNote = entry.note;

      const unitResult = await this.#units.updateOne(
        { _id: entry.unitId, status: 'reserved' },
        { $set: unitUpdate },
        this.#opts()
      );
      if (unitResult.modifiedCount !== 1) {
        throw new Error(`Không thể chuyển trạng thái thiết bị #${entry.unitId}.`);
      }
    }

    await this.#loans.updateOne(
      { _id: loanId },
      { $set: { status: 'borrowed', dueAt, handedOverAt: occurredAt, updatedAt: occurredAt } },
      this.#opts()
    );
  }

  async recordItemReturns(loanId, entries, staffId, occurredAt) {
    for (const entry of entries) {
      const itemResult = await this.#loanItems.updateOne(
        { _id: entry.loanItemId, loanId, status: 'borrowed' },
        {
          $set: {
            status: entry.itemNextStatus,
            returnAccessoriesStatus: entry.accessoriesStatus,
            returnCondition: entry.condition,
            returnNote: entry.note,
            returnedAt: occurredAt,
            returnedBy: staffId,
          },
        },
        this.#opts()
      );
      if (itemResult.modifiedCount !== 1) {
        throw new Error(`Không thể ghi nhận trả mục thiết bị #${entry.loanItemId}.`);
      }

      const unitResult = await this.#units.updateOne(
        { _id: entry.unitId, status: 'borrowed' },
        {
          $set: {
            status: entry.unitNextStatus,
            conditionNote: entry.unitNextStatus === 'maintenance' ? entry.note : '',
            updatedAt: occurredAt,
          },
        },
        this.#opts()
      );
      if (unitResult.modifiedCount !== 1) {
        throw new Error(`Không thể cập nhật trạng thái kho cho thiết bị #${entry.unitId}.`);
      }

      if (entry.unitNextStatus === 'maintenance') {
        await this.#maintenance.insertOne(
          {
            _id: await this.#nextId('maintenance_records'),
            unitId: entry.unitId,
            unitCode: entry.unitCode,
            loanId,
            loanItemId: entry.loanItemId,
            issueType: entry.issueType,
            description: entry.note,
            status: 'pending',
            reportedBy: staffId,
            reportedAt: occurredAt,
            resolvedAt: null,
          },
          this.#opts()
        );
      }
    }

    const remaining = await this.#loanItems.countDocuments({ loanId, status: 'borrowed' }, this.#opts());

    if (remaining === 0) {
      await this.#loans.updateOne(
        { _id: loanId },
        { $set: { status: 'returned', returnedAt: occurredAt, updatedAt: occurredAt } },
        this.#opts()
      );

      await this.#loanExtensions.updateMany(
        { loanId, status: 'pending' },
        {
          $set: {
            status: 'rejected',
            reviewedBy: staffId,
            reviewNote: 'Phiếu đã hoàn tất nhận trả trước khi duyệt gia hạn.',
            reviewedAt: occurredAt,
          },
        },
        this.#opts()
      );
    } else {
      await this.#loans.updateOne({ _id: loanId }, { $set: { updatedAt: occurredAt } }, this.#opts());
    }

    return { remaining };
  }

  async addExtensionRequest({ loanId, requestedBy, reason, extraDays, previousDueAt, proposedDueAt, createdAt }) {
    const extensionId = await this.#nextId('loan_extensions');
    await this.#loanExtensions.insertOne(
      {
        _id: extensionId,
        loanId,
        requestedBy,
        reason,
        extraDays,
        previousDueAt,
        proposedDueAt,
        status: 'pending',
        reviewedBy: null,
        reviewNote: '',
        createdAt,
        reviewedAt: null,
      },
      this.#opts()
    );

    await this.#loans.updateOne({ _id: loanId }, { $set: { updatedAt: createdAt } }, this.#opts());
    return this.findExtension(loanId, extensionId);
  }

  async findExtension(loanId, extensionId) {
    const doc = await this.#loanExtensions.findOne({ _id: extensionId, loanId }, this.#opts());
    if (!doc) return undefined;
    const users = doc.reviewedBy ? await this.#userDirectory([doc.reviewedBy]) : new Map();
    return {
      id: doc._id,
      loanId: doc.loanId,
      requestedBy: doc.requestedBy,
      reason: doc.reason,
      extraDays: doc.extraDays,
      previousDueAt: doc.previousDueAt,
      proposedDueAt: doc.proposedDueAt,
      status: doc.status,
      reviewedBy: doc.reviewedBy ?? null,
      reviewNote: doc.reviewNote ?? '',
      createdAt: doc.createdAt,
      reviewedAt: doc.reviewedAt ?? null,
      reviewedByName: doc.reviewedBy ? (users.get(doc.reviewedBy)?.name ?? null) : null,
    };
  }

  async reviewExtension({ loanId, extensionId, status, reviewedBy, reviewNote, reviewedAt, newDueAt }) {
    const result = await this.#loanExtensions.updateOne(
      { _id: extensionId, loanId, status: 'pending' },
      { $set: { status, reviewedBy, reviewNote, reviewedAt } },
      this.#opts()
    );
    if (result.modifiedCount !== 1) throw new Error('Yêu cầu gia hạn đã được xử lý trước đó.');

    if (status === 'approved') {
      const loan = await this.#loans.findOne({ _id: loanId }, this.#opts());
      await this.#loans.updateOne(
        { _id: loanId },
        {
          $set: {
            originalDueAt: loan?.originalDueAt ?? loan?.dueAt ?? null,
            dueAt: newDueAt,
            updatedAt: reviewedAt,
          },
        },
        this.#opts()
      );
    } else {
      await this.#loans.updateOne({ _id: loanId }, { $set: { updatedAt: reviewedAt } }, this.#opts());
    }

    return this.findExtension(loanId, extensionId);
  }

  async listMaintenanceRecords() {
    const docs = await this.#maintenance.find({}, this.#opts()).sort({ reportedAt: -1, _id: -1 }).toArray();
    if (!docs.length) return [];

    const unitIds = [...new Set(docs.map((doc) => doc.unitId))];
    const loanIds = [...new Set(docs.map((doc) => doc.loanId))];

    const [unitDocs, loanDocs] = await Promise.all([
      this.#units.find({ _id: { $in: unitIds } }, this.#opts()).toArray(),
      this.#loans.find({ _id: { $in: loanIds } }, this.#opts()).toArray(),
    ]);

    const equipmentIds = [...new Set(unitDocs.map((u) => u.equipmentId))];
    const userIds = [
      ...new Set([
        ...loanDocs.map((l) => l.borrowerId),
        ...docs.map((d) => d.reportedBy),
      ]),
    ];

    const [equipmentDocs, usersMap] = await Promise.all([
      this.#equipment.find({ _id: { $in: equipmentIds } }, this.#opts()).toArray(),
      this.#userDirectory(userIds),
    ]);

    const unitMap = new Map(unitDocs.map((u) => [u._id, u]));
    const loanMap = new Map(loanDocs.map((l) => [l._id, l]));
    const equipmentMap = new Map(equipmentDocs.map((e) => [e._id, e]));

    return docs.map((doc) => {
      const unit = unitMap.get(doc.unitId);
      const eq = unit ? equipmentMap.get(unit.equipmentId) : null;
      const loan = loanMap.get(doc.loanId);
      return {
        id: doc._id,
        unitId: doc.unitId,
        loanId: doc.loanId,
        loanItemId: doc.loanItemId,
        issueType: doc.issueType,
        description: doc.description,
        status: doc.status,
        reportedBy: doc.reportedBy,
        reportedAt: doc.reportedAt,
        resolvedAt: doc.resolvedAt ?? null,
        unitCode: unit?.code ?? doc.unitCode,
        unitStatus: unit?.status ?? 'maintenance',
        equipmentId: eq?._id ?? unit?.equipmentId ?? '',
        equipmentName: eq?.name ?? '',
        category: eq?.category ?? '',
        borrowerName: loan ? (usersMap.get(loan.borrowerId)?.name ?? loan.borrowerId) : '',
        reportedByName: usersMap.get(doc.reportedBy)?.name ?? doc.reportedBy,
      };
    });
  }

  async findOverdueWithoutNotice(now) {
    const candidates = await this.#loans
      .find({ status: 'borrowed', dueAt: { $ne: null, $lt: now } }, this.#opts())
      .toArray();
    if (!candidates.length) return [];

    const candidateIds = candidates.map((loan) => loan._id);
    const [activeItems, existingNotices] = await Promise.all([
      this.#loanItems.find({ loanId: { $in: candidateIds }, status: 'borrowed' }, this.#opts()).toArray(),
      this.#notifications.find({ loanId: { $in: candidateIds }, eventKey: 'overdue' }, this.#opts()).toArray(),
    ]);

    const withUnreturned = new Set(activeItems.map((item) => item.loanId));
    const alreadyNotified = new Set(existingNotices.map((notice) => notice.loanId));

    const overdueLoans = candidates.filter(
      (loan) => withUnreturned.has(loan._id) && !alreadyNotified.has(loan._id)
    );
    return this.#hydrateLoans(overdueLoans);
  }

  async addNotification({ userId, loanId, type, eventKey = type, title, message, createdAt }) {
    try {
      await this.#notifications.insertOne(
        {
          _id: await this.#nextId('notifications'),
          userId,
          loanId,
          type,
          eventKey,
          title,
          message,
          createdAt,
          readAt: null,
        },
        this.#opts()
      );
      return 1;
    } catch (error) {
      if (error?.code === 11000) return 0;
      throw error;
    }
  }

  async listNotifications(userId) {
    const docs = await this.#notifications
      .find({ userId }, this.#opts())
      .sort({ createdAt: -1, _id: -1 })
      .toArray();
    return docs.map((doc) => ({
      id: doc._id,
      loanId: doc.loanId,
      type: doc.type,
      title: doc.title,
      message: doc.message,
      createdAt: doc.createdAt,
      readAt: doc.readAt ?? null,
    }));
  }

  async markAllRead(userId, readAt) {
    const result = await this.#notifications.updateMany(
      { userId, readAt: null },
      { $set: { readAt } },
      this.#opts()
    );
    return result.modifiedCount;
  }

  /**
   * Nạp dữ liệu mẫu cho kho và phiếu mượn trên MongoDB nếu collection equipment đang trống.
   * Không ghi đè dữ liệu hiện có.
   */
  async seedDemo() {
    if ((await this.#equipment.countDocuments()) > 0) return false;

    const date = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
    const initialTime = date(7);

    // Tạo bản ghi users dự phòng cho môi trường chạy độc lập không có accounts.
    for (const [id, name, role] of [
      ['demo-student', 'Minh Anh', 'student'],
      ['demo-staff', 'Thanh Hà', 'staff'],
      ['sample-student', 'Hoàng Nam', 'student'],
    ]) {
      await this.upsertUser({ id, name, role });
    }

    await this.#equipment.insertMany(DEMO_EQUIPMENT);

    const unitIdsByCode = new Map();
    const unitDocs = [];
    let unitSeq = 0;
    for (const item of DEMO_EQUIPMENT) {
      const prefix = unitCodePrefix(item._id, item.category);
      for (let index = 1; index <= item.quantity; index += 1) {
        unitSeq += 1;
        const code = `${prefix}-${String(index).padStart(3, '0')}`;
        unitIdsByCode.set(code, unitSeq);
        unitDocs.push({
          _id: unitSeq,
          code,
          equipmentId: item._id,
          status: 'available',
          conditionNote: '',
          updatedAt: initialTime,
        });
      }
    }
    await this.#units.insertMany(unitDocs);
    await this.#counters.updateOne({ _id: 'equipment_units' }, { $max: { seq: unitSeq } }, { upsert: true });

    const setUnitStatus = (code, status, updatedAt) =>
      this.#units.updateOne({ _id: unitIdsByCode.get(code) }, { $set: { status, updatedAt } });

    const loansToInsert = [
      {
        _id: 1,
        equipmentId: 'TB-001',
        borrowerId: 'demo-student',
        purpose: 'Quay video bài tập nhóm với hai góc máy.',
        status: 'borrowed',
        createdAt: date(2),
        updatedAt: date(1),
        dueAt: date(-2),
        originalDueAt: null,
        handedOverAt: date(1),
        returnedAt: null,
        lines: [{ id: 1, equipmentId: 'TB-001', quantity: 2 }],
      },
      {
        _id: 2,
        equipmentId: 'TB-003',
        borrowerId: 'demo-student',
        purpose: 'Thu âm phỏng vấn cho bài cuối kỳ.',
        status: 'borrowed',
        createdAt: date(6),
        updatedAt: date(4),
        dueAt: date(1),
        originalDueAt: null,
        handedOverAt: date(4),
        returnedAt: null,
        lines: [{ id: 2, equipmentId: 'TB-003', quantity: 1 }],
      },
      {
        _id: 3,
        equipmentId: 'TB-001',
        borrowerId: 'sample-student',
        purpose: 'Chụp ảnh và quay chống rung sự kiện của khoa.',
        status: 'approved',
        createdAt: date(1),
        updatedAt: date(1),
        dueAt: null,
        originalDueAt: null,
        handedOverAt: null,
        returnedAt: null,
        lines: [
          { id: 3, equipmentId: 'TB-001', quantity: 1 },
          { id: 4, equipmentId: 'TB-002', quantity: 1 },
        ],
      },
      {
        _id: 4,
        equipmentId: 'TB-002',
        borrowerId: 'sample-student',
        purpose: 'Quay tư liệu buổi thực hành.',
        status: 'borrowed',
        createdAt: date(3),
        updatedAt: date(0.5),
        dueAt: date(-5),
        originalDueAt: null,
        handedOverAt: date(2),
        returnedAt: null,
        lines: [{ id: 5, equipmentId: 'TB-002', quantity: 1 }],
      },
      {
        _id: 5,
        equipmentId: 'TB-004',
        borrowerId: 'demo-student',
        purpose: 'Sao lưu tư liệu bài tập.',
        status: 'pending',
        createdAt: date(0),
        updatedAt: date(0),
        dueAt: null,
        originalDueAt: null,
        handedOverAt: null,
        returnedAt: null,
        lines: [{ id: 6, equipmentId: 'TB-004', quantity: 1 }],
      },
    ];
    await this.#loans.insertMany(loansToInsert);
    await this.#counters.updateOne({ _id: 'loans' }, { $max: { seq: 5 } }, { upsert: true });
    await this.#counters.updateOne({ _id: 'loan_lines' }, { $max: { seq: 6 } }, { upsert: true });

    const loanItemsToInsert = [
      {
        _id: 1, loanId: 1, equipmentId: 'TB-001', unitId: unitIdsByCode.get('CAM-001'), unitCode: 'CAM-001',
        status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
        handoverNote: 'Đủ pin, sạc, dây đeo và thẻ nhớ 64 GB.', handedOverAt: date(1), handedOverBy: 'demo-staff',
        returnAccessoriesStatus: null, returnCondition: null, returnNote: '', returnedAt: null, returnedBy: null,
      },
      {
        _id: 2, loanId: 1, equipmentId: 'TB-001', unitId: unitIdsByCode.get('CAM-002'), unitCode: 'CAM-002',
        status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
        handoverNote: 'Đủ pin, sạc, nắp ống kính và túi đựng.', handedOverAt: date(1), handedOverBy: 'demo-staff',
        returnAccessoriesStatus: null, returnCondition: null, returnNote: '', returnedAt: null, returnedBy: null,
      },
      {
        _id: 3, loanId: 2, equipmentId: 'TB-003', unitId: unitIdsByCode.get('AUD-001'), unitCode: 'AUD-001',
        status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
        handoverNote: 'Đủ đầu micro XY và bông lọc gió.', handedOverAt: date(4), handedOverBy: 'demo-staff',
        returnAccessoriesStatus: null, returnCondition: null, returnNote: '', returnedAt: null, returnedBy: null,
      },
      {
        _id: 4, loanId: 3, equipmentId: 'TB-001', unitId: unitIdsByCode.get('CAM-003'), unitCode: 'CAM-003',
        status: 'reserved', handoverAccessoriesOk: null, handoverCondition: null,
        handoverNote: '', handedOverAt: null, handedOverBy: null,
        returnAccessoriesStatus: null, returnCondition: null, returnNote: '', returnedAt: null, returnedBy: null,
      },
      {
        _id: 5, loanId: 3, equipmentId: 'TB-002', unitId: unitIdsByCode.get('GMB-001'), unitCode: 'GMB-001',
        status: 'reserved', handoverAccessoriesOk: null, handoverCondition: null,
        handoverNote: '', handedOverAt: null, handedOverBy: null,
        returnAccessoriesStatus: null, returnCondition: null, returnNote: '', returnedAt: null, returnedBy: null,
      },
      {
        _id: 6, loanId: 4, equipmentId: 'TB-002', unitId: unitIdsByCode.get('GMB-002'), unitCode: 'GMB-002',
        status: 'borrowed', handoverAccessoriesOk: true, handoverCondition: 'good',
        handoverNote: 'Đủ đế tháo nhanh, cáp USB-C và chân mini.', handedOverAt: date(2), handedOverBy: 'demo-staff',
        returnAccessoriesStatus: null, returnCondition: null, returnNote: '', returnedAt: null, returnedBy: null,
      },
    ];
    await this.#loanItems.insertMany(loanItemsToInsert);
    await this.#counters.updateOne({ _id: 'loan_items' }, { $max: { seq: 6 } }, { upsert: true });

    await Promise.all([
      setUnitStatus('CAM-001', 'borrowed', date(1)),
      setUnitStatus('CAM-002', 'borrowed', date(1)),
      setUnitStatus('AUD-001', 'borrowed', date(4)),
      setUnitStatus('CAM-003', 'reserved', date(1)),
      setUnitStatus('GMB-001', 'reserved', date(1)),
      setUnitStatus('GMB-002', 'borrowed', date(2)),
    ]);

    const extension4 = {
      _id: 1,
      loanId: 4,
      requestedBy: 'sample-student',
      reason: 'Nhóm cần quay bổ sung cảnh ngoài trời do thời tiết mưa hôm nay.',
      extraDays: 7,
      previousDueAt: date(-5),
      proposedDueAt: date(-12),
      status: 'pending',
      reviewedBy: null,
      reviewNote: '',
      createdAt: date(0.5),
      reviewedAt: null,
    };
    await this.#loanExtensions.insertOne(extension4);
    await this.#counters.updateOne({ _id: 'loan_extensions' }, { $max: { seq: 1 } }, { upsert: true });

    for (const loan of loansToInsert) {
      await this.addLoanHistory({
        id: loan._id,
        actorId: loan.borrowerId,
        action: 'request',
        toStatus: 'pending',
        occurredAt: loan.createdAt,
      });
      if (loan.status !== 'pending') {
        await this.addLoanHistory({
          id: loan._id,
          actorId: 'demo-staff',
          action: loan.status === 'approved' ? 'approve' : 'handover',
          fromStatus: loan.status === 'approved' ? 'pending' : 'approved',
          toStatus: loan.status,
          occurredAt: loan.updatedAt,
        });
      }
    }

    const observer = new NotificationObserver(this);
    const loan1 = await this.findLoan(1);
    await observer.update({ type: 'borrowed', loan: loan1, occurredAt: loan1.handedOverAt });

    const loan4 = await this.findLoan(4);
    const hydratedExt4 = await this.findExtension(4, 1);
    await observer.update({ type: 'extension_requested', loan: loan4, extension: hydratedExt4, occurredAt: hydratedExt4.createdAt });

    return true;
  }
}
