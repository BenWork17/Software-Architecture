import { AsyncLocalStorage } from 'node:async_hooks';
import { AppError } from '../domain/errors.js';
import { reminderEventKey } from '../domain/loan-events.js';
import {
  mapEquipmentWithStats,
  mapLoanDocument,
  mapLoanExtension,
  mapLoanHistory,
  mapLoanItem,
  mapLoanReminder,
  mapMaintenanceRecord,
  mapNotification,
  mapUnit,
} from './mongo-mappers.js';
import { seedMongoDemo } from './mongo-seed.js';

const COUNTER_NAMES = [
  'equipment_units',
  'loans',
  'loan_lines',
  'loan_items',
  'loan_extensions',
  'maintenance_records',
  'loan_history',
  'loan_reminders',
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
  'loan_reminders',
  'notifications',
];

/**
 * Tầng Data Access trên MongoDB cho toàn bộ nghiệp vụ mượn trả, bàn giao, gia hạn,
 * nhận trả từng chiếc, hàng đợi bảo trì, lịch sử xử lý, nhắc hạn và thông báo.
 *
 * Giữ cùng interface với SqliteRepository để tiêm trực tiếp vào LoanService qua Dependency Injection.
 */
export class MongoLoanRepository {
  #client;
  #db;
  #txStorage = new AsyncLocalStorage();
  #cols;

  constructor(client, db) {
    this.#client = client;
    this.#db = db;
    this.#cols = {
      accounts: db.collection('accounts'),
      users: db.collection('users'),
      counters: db.collection('counters'),
      equipment: db.collection('equipment'),
      units: db.collection('equipment_units'),
      loans: db.collection('loans'),
      loanItems: db.collection('loan_items'),
      loanExtensions: db.collection('loan_extensions'),
      maintenance: db.collection('maintenance_records'),
      loanHistory: db.collection('loan_history'),
      loanReminders: db.collection('loan_reminders'),
      notifications: db.collection('notifications'),
    };
  }

  // ---- 1. Khởi tạo collection, index và giao dịch ----

  #opts(extra = {}) {
    const session = this.#txStorage.getStore();
    return session ? { ...extra, session } : extra;
  }

  async #nextId(name) {
    // Chạy ngoài session giao dịch để tránh xung đột ghi bộ đếm ID khi có nhiều yêu cầu đồng thời.
    const doc = await this.#cols.counters.findOneAndUpdate(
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
      await this.#cols.counters.updateOne({ _id: name }, { $setOnInsert: { seq: 0 } }, { upsert: true });
    }

    await this.#cols.equipment.createIndex({ category: 1 });
    await this.#cols.units.createIndex({ code: 1 }, { unique: true });
    await this.#cols.units.createIndex({ equipmentId: 1, status: 1, code: 1 });
    await this.#cols.loans.createIndex({ borrowerId: 1, createdAt: -1 });
    await this.#cols.loans.createIndex({ status: 1, dueAt: 1 });
    await this.#cols.loanItems.createIndex({ loanId: 1, unitCode: 1 });
    await this.#cols.loanItems.createIndex({ loanId: 1, unitId: 1 }, { unique: true });
    await this.#cols.loanItems.createIndex(
      { unitId: 1 },
      { unique: true, partialFilterExpression: { status: { $in: ['reserved', 'borrowed'] } } }
    );
    await this.#cols.loanExtensions.createIndex({ loanId: 1, status: 1 });
    await this.#cols.loanExtensions.createIndex({ loanId: 1, createdAt: 1 });
    await this.#cols.maintenance.createIndex({ loanItemId: 1 }, { unique: true });
    await this.#cols.maintenance.createIndex({ status: 1, reportedAt: -1 });
    await this.#cols.loanHistory.createIndex({ loanId: 1, _id: -1 });
    await this.#cols.loanReminders.createIndex(
      { loanId: 1, reminderType: 1, dueAt: 1 },
      { unique: true }
    );
    await this.#cols.notifications.createIndex({ loanId: 1, eventKey: 1 }, { unique: true });
    await this.#cols.notifications.createIndex({ userId: 1, createdAt: -1 });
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

  async seedDemo() {
    return seedMongoDemo(this, this.#cols);
  }

  // ---- 2. Tra cứu danh tính tài khoản (đọc trực tiếp từ accounts của Minh) ----

  async #userDirectory(ids) {
    const uniqueIds = [...new Set(ids.filter(Boolean))];
    const map = new Map();
    if (!uniqueIds.length) return map;

    const accountDocs = await this.#cols.accounts.find({ _id: { $in: uniqueIds } }, this.#opts()).toArray();
    for (const doc of accountDocs) {
      map.set(doc._id, { id: doc._id, name: doc.name, role: doc.role });
    }

    const missing = uniqueIds.filter((id) => !map.has(id));
    if (missing.length) {
      const userDocs = await this.#cols.users.find({ _id: { $in: missing } }, this.#opts()).toArray();
      for (const doc of userDocs) {
        map.set(doc._id, { id: doc._id, name: doc.name, role: doc.role });
      }
    }
    return map;
  }

  async getDemoUser(role) {
    const id = `demo-${role}`;
    const account = await this.#cols.accounts.findOne({ _id: id }, this.#opts());
    if (account) return { id: account._id, name: account.name, role: account.role };
    const fallback = await this.#cols.users.findOne({ _id: id }, this.#opts());
    return fallback ? { id: fallback._id, name: fallback.name, role: fallback.role } : null;
  }

  async upsertUser({ id, name, role }) {
    await this.#cols.users.updateOne(
      { _id: id },
      { $set: { name, role } },
      { upsert: true, ...this.#opts() }
    );
  }

  // ---- 3. Danh mục loại thiết bị và thiết bị vật lý ----

  async #formatEquipment(equipmentDocs) {
    if (!equipmentDocs.length) return [];
    const ids = equipmentDocs.map((doc) => doc._id);
    const units = await this.#cols.units.find({ equipmentId: { $in: ids } }, this.#opts()).toArray();
    return mapEquipmentWithStats(equipmentDocs, units);
  }

  async listEquipment() {
    const docs = await this.#cols.equipment.find({}, this.#opts()).sort({ _id: 1 }).toArray();
    return this.#formatEquipment(docs);
  }

  async findEquipment(id) {
    const doc = await this.#cols.equipment.findOne({ _id: id }, this.#opts());
    return doc ? (await this.#formatEquipment([doc]))[0] : undefined;
  }

  async findAvailableUnits(equipmentId, limit) {
    const docs = await this.#cols.units
      .find({ equipmentId, status: 'available' }, this.#opts())
      .sort({ code: 1 })
      .limit(limit)
      .toArray();
    return docs.map(mapUnit);
  }

  // ---- 4. Truy vấn & nạp đầy đủ thông tin phiếu mượn ----

  async #hydrateLoans(loanDocs) {
    if (!loanDocs.length) return [];

    const loanIds = loanDocs.map((doc) => doc._id);
    const [itemDocs, extensionDocs] = await Promise.all([
      this.#cols.loanItems.find({ loanId: { $in: loanIds } }, this.#opts()).sort({ unitCode: 1, _id: 1 }).toArray(),
      this.#cols.loanExtensions.find({ loanId: { $in: loanIds } }, this.#opts()).sort({ createdAt: 1, _id: 1 }).toArray(),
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
      this.#cols.equipment.find({ _id: { $in: [...equipmentIds] } }, this.#opts()).toArray(),
      unitIds.size ? this.#cols.units.find({ _id: { $in: [...unitIds] } }, this.#opts()).toArray() : [],
      this.#userDirectory([...userIds]),
    ]);

    const equipmentMap = new Map(equipmentDocs.map((doc) => [doc._id, doc]));
    const unitMap = new Map(unitDocs.map((doc) => [doc._id, doc]));

    const itemsByLoan = new Map();
    for (const item of itemDocs) {
      const list = itemsByLoan.get(item.loanId) ?? [];
      list.push(mapLoanItem(item, unitMap.get(item.unitId), equipmentMap.get(item.equipmentId)));
      itemsByLoan.set(item.loanId, list);
    }

    const extensionsByLoan = new Map();
    for (const ext of extensionDocs) {
      const list = extensionsByLoan.get(ext.loanId) ?? [];
      list.push(mapLoanExtension(ext, usersMap));
      extensionsByLoan.set(ext.loanId, list);
    }

    return loanDocs.map((doc) =>
      mapLoanDocument(doc, { equipmentMap, usersMap, itemsByLoan, extensionsByLoan })
    );
  }

  async listLoans(user) {
    const filter = ['staff', 'admin'].includes(user.role) ? {} : { borrowerId: user.id };
    const docs = await this.#cols.loans.find(filter, this.#opts()).sort({ createdAt: -1, _id: -1 }).toArray();
    return this.#hydrateLoans(docs);
  }

  async listAllLoans() {
    const docs = await this.#cols.loans.find({}, this.#opts()).sort({ createdAt: -1, _id: -1 }).toArray();
    return this.#hydrateLoans(docs);
  }

  async findLoan(id) {
    const doc = await this.#cols.loans.findOne({ _id: id }, this.#opts());
    return doc ? (await this.#hydrateLoans([doc]))[0] : undefined;
  }

  // ---- 5. Các thao tác thay đổi trạng thái phiếu (tạo, duyệt, bàn giao, nhận trả) ----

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

    await this.#cols.loans.insertOne(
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
      const updated = await this.#cols.units.findOneAndUpdate(
        { _id: unitId, status: 'available' },
        { $set: { status: 'reserved', updatedAt } },
        this.#opts({ returnDocument: 'after' })
      );
      if (!updated) {
        throw new AppError(409, `Thiết bị #${unitId} không còn ở trạng thái sẵn sàng để giữ chỗ cho phiếu #${loanId}.`);
      }

      await this.#cols.loanItems.insertOne(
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
    const reservedItems = await this.#cols.loanItems.find({ loanId, status: 'reserved' }, this.#opts()).toArray();
    const unitIds = reservedItems.map((item) => item.unitId);

    const unitsResult = unitIds.length
      ? await this.#cols.units.updateMany(
          { _id: { $in: unitIds }, status: 'reserved' },
          { $set: { status: 'available', updatedAt } },
          this.#opts()
        )
      : { modifiedCount: 0 };

    const itemsResult = await this.#cols.loanItems.updateMany(
      { loanId, status: 'reserved' },
      { $set: { status: 'released' } },
      this.#opts()
    );

    if (unitsResult.modifiedCount !== itemsResult.modifiedCount) {
      throw new AppError(409, `Không thể giải phóng đầy đủ thiết bị giữ chỗ của phiếu #${loanId}.`);
    }
  }

  async updateLoan(id, status, updatedAt, dueAt) {
    await this.#cols.loans.updateOne(
      { _id: id },
      { $set: { status, updatedAt, dueAt: dueAt ?? null } },
      this.#opts()
    );
  }

  async recordHandover(loanId, inspections, staffId, dueAt, occurredAt) {
    for (const entry of inspections) {
      const itemResult = await this.#cols.loanItems.updateOne(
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
        throw new AppError(409, `Thiết bị ${entry.unitCode} (mục #${entry.loanItemId}) của phiếu #${loanId} không còn ở trạng thái giữ chỗ để bàn giao.`);
      }

      const unitUpdate = { status: 'borrowed', updatedAt: occurredAt };
      if (entry.note) unitUpdate.conditionNote = entry.note;

      const unitResult = await this.#cols.units.updateOne(
        { _id: entry.unitId, status: 'reserved' },
        { $set: unitUpdate },
        this.#opts()
      );
      if (unitResult.modifiedCount !== 1) {
        throw new AppError(409, `Không thể chuyển trạng thái kho sang đang mượn cho thiết bị ${entry.unitCode} (#${entry.unitId}).`);
      }
    }

    await this.#cols.loans.updateOne(
      { _id: loanId },
      { $set: { status: 'borrowed', dueAt, handedOverAt: occurredAt, updatedAt: occurredAt } },
      this.#opts()
    );
  }

  async recordItemReturns(loanId, entries, staffId, occurredAt) {
    for (const entry of entries) {
      const itemResult = await this.#cols.loanItems.updateOne(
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
        throw new AppError(409, `Thiết bị ${entry.unitCode} (mục #${entry.loanItemId}) của phiếu #${loanId} đã được nhận trả trước đó.`);
      }

      const unitResult = await this.#cols.units.updateOne(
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
        throw new AppError(409, `Không thể cập nhật trạng thái kho cho thiết bị ${entry.unitCode} (#${entry.unitId}).`);
      }

      if (entry.unitNextStatus === 'maintenance') {
        await this.#cols.maintenance.insertOne(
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

    const remaining = await this.#cols.loanItems.countDocuments({ loanId, status: 'borrowed' }, this.#opts());
    if (remaining === 0) {
      await this.#cols.loans.updateOne(
        { _id: loanId },
        { $set: { status: 'returned', returnedAt: occurredAt, updatedAt: occurredAt } },
        this.#opts()
      );
      await this.#cols.loanExtensions.updateMany(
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
      await this.#cols.loans.updateOne({ _id: loanId }, { $set: { updatedAt: occurredAt } }, this.#opts());
    }

    return { remaining };
  }

  // ---- 6. Lịch sử phiếu, gia hạn và hàng đợi bảo trì ----

  async addLoanHistory({ id, actorId = null, action, fromStatus = null, toStatus, note = null, occurredAt }) {
    await this.#cols.loanHistory.insertOne(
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
    const docs = await this.#cols.loanHistory.find({ loanId: id }, this.#opts()).sort({ _id: -1 }).toArray();
    const users = await this.#userDirectory(docs.map((doc) => doc.actorId));
    return docs.map((doc) => mapLoanHistory(doc, users));
  }

  async addExtensionRequest({ loanId, requestedBy, reason, extraDays, previousDueAt, proposedDueAt, createdAt }) {
    const extensionId = await this.#nextId('loan_extensions');
    await this.#cols.loanExtensions.insertOne(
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

    await this.#cols.loans.updateOne({ _id: loanId }, { $set: { updatedAt: createdAt } }, this.#opts());
    return this.findExtension(loanId, extensionId);
  }

  async findExtension(loanId, extensionId) {
    const doc = await this.#cols.loanExtensions.findOne({ _id: extensionId, loanId }, this.#opts());
    if (!doc) return undefined;
    const users = doc.reviewedBy ? await this.#userDirectory([doc.reviewedBy]) : new Map();
    return mapLoanExtension(doc, users);
  }

  async reviewExtension({ loanId, extensionId, status, reviewedBy, reviewNote, reviewedAt, newDueAt }) {
    const result = await this.#cols.loanExtensions.updateOne(
      { _id: extensionId, loanId, status: 'pending' },
      { $set: { status, reviewedBy, reviewNote, reviewedAt } },
      this.#opts()
    );
    if (result.modifiedCount !== 1) {
      throw new AppError(409, `Yêu cầu gia hạn #${extensionId} của phiếu #${loanId} đã được xử lý trước đó.`);
    }

    if (status === 'approved') {
      const loan = await this.#cols.loans.findOne({ _id: loanId }, this.#opts());
      await this.#cols.loans.updateOne(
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
      await this.#cols.loans.updateOne({ _id: loanId }, { $set: { updatedAt: reviewedAt } }, this.#opts());
    }

    return this.findExtension(loanId, extensionId);
  }

  async listMaintenanceRecords() {
    const docs = await this.#cols.maintenance.find({}, this.#opts()).sort({ reportedAt: -1, _id: -1 }).toArray();
    if (!docs.length) return [];

    const unitIds = [...new Set(docs.map((doc) => doc.unitId))];
    const loanIds = [...new Set(docs.map((doc) => doc.loanId))];

    const [unitDocs, loanDocs] = await Promise.all([
      this.#cols.units.find({ _id: { $in: unitIds } }, this.#opts()).toArray(),
      this.#cols.loans.find({ _id: { $in: loanIds } }, this.#opts()).toArray(),
    ]);

    const equipmentIds = [...new Set(unitDocs.map((unit) => unit.equipmentId))];
    const userIds = [
      ...new Set([
        ...loanDocs.map((loan) => loan.borrowerId),
        ...docs.map((doc) => doc.reportedBy),
      ]),
    ];

    const [equipmentDocs, usersMap] = await Promise.all([
      this.#cols.equipment.find({ _id: { $in: equipmentIds } }, this.#opts()).toArray(),
      this.#userDirectory(userIds),
    ]);

    const lookups = {
      unitMap: new Map(unitDocs.map((unit) => [unit._id, unit])),
      loanMap: new Map(loanDocs.map((loan) => [loan._id, loan])),
      equipmentMap: new Map(equipmentDocs.map((eq) => [eq._id, eq])),
      usersMap,
    };

    return docs.map((doc) => mapMaintenanceRecord(doc, lookups));
  }

  // ---- 7. Nhắc hạn (due_soon / overdue) và thông báo ----

  async #filterLoansNeedingReminder(candidates, reminderType) {
    if (!candidates.length) return [];

    const candidateIds = candidates.map((loan) => loan._id);
    const [activeItems, existingReminders, existingNotices] = await Promise.all([
      this.#cols.loanItems.find({ loanId: { $in: candidateIds }, status: 'borrowed' }, this.#opts()).toArray(),
      this.#cols.loanReminders.find({ loanId: { $in: candidateIds }, reminderType }, this.#opts()).toArray(),
      this.#cols.notifications.find({ loanId: { $in: candidateIds }, type: reminderType }, this.#opts()).toArray(),
    ]);

    const withUnreturned = new Set(activeItems.map((item) => item.loanId));
    const remindedKeys = new Set(existingReminders.map((r) => `${r.loanId}:${r.dueAt}`));
    const notifiedKeys = new Set(existingNotices.map((n) => `${n.loanId}:${n.eventKey}`));

    const pending = candidates.filter((loan) => {
      if (!withUnreturned.has(loan._id)) return false;
      if (remindedKeys.has(`${loan._id}:${loan.dueAt}`)) return false;
      const expectedEventKey = reminderEventKey(reminderType, loan.dueAt);
      if (notifiedKeys.has(`${loan._id}:${expectedEventKey}`)) return false;
      if (reminderType === 'overdue' && notifiedKeys.has(`${loan._id}:overdue`)) return false;
      return true;
    });

    return this.#hydrateLoans(pending);
  }

  async findLoansDueSoonWithoutReminder(now, until) {
    const candidates = await this.#cols.loans
      .find({ status: 'borrowed', dueAt: { $ne: null, $gte: now, $lte: until } }, this.#opts())
      .sort({ dueAt: 1, _id: 1 })
      .toArray();
    return this.#filterLoansNeedingReminder(candidates, 'due_soon');
  }

  async findOverdueWithoutNotice(now) {
    const candidates = await this.#cols.loans
      .find({ status: 'borrowed', dueAt: { $ne: null, $lt: now } }, this.#opts())
      .sort({ dueAt: 1, _id: 1 })
      .toArray();
    return this.#filterLoansNeedingReminder(candidates, 'overdue');
  }

  async recordLoanReminder(loanId, reminderType, dueAt, sentAt) {
    try {
      await this.#cols.loanReminders.insertOne(
        {
          _id: await this.#nextId('loan_reminders'),
          loanId,
          reminderType,
          dueAt,
          sentAt,
        },
        this.#opts()
      );
      return 1;
    } catch (error) {
      if (error?.code === 11000) return 0;
      throw error;
    }
  }

  async listLoanReminders(loanId) {
    const docs = await this.#cols.loanReminders
      .find({ loanId }, this.#opts())
      .sort({ sentAt: 1, _id: 1 })
      .toArray();
    return docs.map(mapLoanReminder);
  }

  async addNotification({ userId, loanId, type, eventKey = type, title, message, createdAt }) {
    try {
      await this.#cols.notifications.insertOne(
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

  async listNotifications(userId, { unreadOnly = false } = {}) {
    const filter = unreadOnly ? { userId, readAt: null } : { userId };
    const docs = await this.#cols.notifications
      .find(filter, this.#opts())
      .sort({ createdAt: -1, _id: -1 })
      .toArray();
    return docs.map(mapNotification);
  }

  async countUnreadNotifications(userId) {
    return this.#cols.notifications.countDocuments({ userId, readAt: null }, this.#opts());
  }

  async markNotificationRead(userId, notificationId, readAt) {
    const existing = await this.#cols.notifications.findOne({ _id: notificationId, userId }, this.#opts());
    if (!existing) return null;

    if (!existing.readAt) {
      await this.#cols.notifications.updateOne(
        { _id: notificationId, userId, readAt: null },
        { $set: { readAt } },
        this.#opts()
      );
      return mapNotification({ ...existing, readAt });
    }
    return mapNotification(existing);
  }

  async markAllRead(userId, readAt) {
    const result = await this.#cols.notifications.updateMany(
      { userId, readAt: null },
      { $set: { readAt } },
      this.#opts()
    );
    return result.modifiedCount;
  }
}
