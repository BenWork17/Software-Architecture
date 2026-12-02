import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  importChuongLoanTables,
  migrateDatabase,
  relaxLegacyEquipmentQuantityCheck,
  stageChuongLoanTables,
} from './migrations.js';
import { seedDatabase } from './seed.js';

const equipmentQuery = `
  SELECT e.id, e.name, e.category, e.description, e.photo, e.quantity,
    e.storage_location AS storageLocation,
    e.is_borrowing_paused AS isBorrowingPaused,
    (SELECT COUNT(*) FROM equipment_units u WHERE u.equipment_id = e.id) AS totalUnits,
    (SELECT COUNT(*) FROM equipment_units u WHERE u.equipment_id = e.id AND u.status = 'available') AS available,
    (SELECT COUNT(*) FROM equipment_units u WHERE u.equipment_id = e.id AND u.status = 'reserved') AS reservedCount,
    (SELECT COUNT(*) FROM equipment_units u WHERE u.equipment_id = e.id AND u.status = 'borrowed') AS borrowedCount,
    (SELECT COUNT(*) FROM equipment_units u WHERE u.equipment_id = e.id AND u.status = 'maintenance') AS maintenanceCount,
    (SELECT COUNT(*) FROM equipment_units u WHERE u.equipment_id = e.id AND u.status = 'retired') AS retiredCount
  FROM equipment e
`;

function formatEquipmentRow(row) {
  if (!row) return undefined;
  const isBorrowingPaused = Boolean(row.isBorrowingPaused);
  return {
    ...row,
    isBorrowingPaused,
    canBorrow: !isBorrowingPaused && row.available > 0,
  };
}

const loanQuery = `
  SELECT l.id, l.equipment_id AS equipmentId, l.borrower_id AS borrowerId, l.purpose, l.status,
         l.created_at AS createdAt, l.updated_at AS updatedAt, l.due_at AS dueAt,
         l.original_due_at AS originalDueAt, l.handed_over_at AS handedOverAt, l.returned_at AS returnedAt,
         e.name AS equipmentName, e.category, u.name AS borrowerName
  FROM loans l
  JOIN equipment e ON e.id = l.equipment_id
  JOIN users u ON u.id = l.borrower_id
`;

export class SqliteRepository {
  #database;
  #txQueue = Promise.resolve();

  constructor(filename) {
    this.#database = new DatabaseSync(filename);
    this.#database.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    relaxLegacyEquipmentQuantityCheck(this.#database);
    this.#database.exec('PRAGMA foreign_keys = ON;');
    this.transaction(() => {
      const hasPreviousTables = stageChuongLoanTables(this.#database);
      this.#database.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
      if (hasPreviousTables) importChuongLoanTables(this.#database);
      migrateDatabase(this.#database);
    });
    seedDatabase(this.#database, this);
  }

  get database() {
    return this.#database;
  }

  close() {
    this.#database.close();
  }

  #runAsyncTransaction(work) {
    const run = async () => {
      this.#database.exec('BEGIN IMMEDIATE');
      try {
        const result = await work();
        this.#database.exec('COMMIT');
        return result;
      } catch (error) {
        this.#database.exec('ROLLBACK');
        throw error;
      }
    };
    const next = this.#txQueue.then(run, run);
    this.#txQueue = next.catch(() => {});
    return next;
  }

  transaction(work) {
    if (work.constructor?.name === 'AsyncFunction') {
      return this.#runAsyncTransaction(work);
    }
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      if (result && typeof result.then === 'function') {
        return result.then(
          (value) => {
            this.#database.exec('COMMIT');
            return value;
          },
          (error) => {
            this.#database.exec('ROLLBACK');
            throw error;
          }
        );
      }
      this.#database.exec('COMMIT');
      return result;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  getDemoUser(role) {
    return this.#database.prepare('SELECT id, name, role FROM users WHERE id = ?').get(`demo-${role}`);
  }

  /**
   * Bản sao danh tính từ MongoDB (nguồn chính của tài khoản) để các bảng phiếu giữ khóa ngoại
   * và lịch sử phiếu vẫn hiện tên người dùng kể cả khi tài khoản bị khóa.
   * Bảng users của SQLite chỉ có student/staff nên quản trị viên được lưu như staff.
   */
  upsertUser({ id, name, role }) {
    const sqliteRole = role === 'student' ? 'student' : 'staff';
    this.#database.prepare(`
      INSERT INTO users (id, name, role) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, role = excluded.role
    `).run(id, name, sqliteRole);
  }

  listEquipment() {
    return this.#database.prepare(`${equipmentQuery} ORDER BY e.id`).all().map(formatEquipmentRow);
  }

  findEquipment(id) {
    return formatEquipmentRow(this.#database.prepare(`${equipmentQuery} WHERE e.id = ?`).get(id));
  }

  findAvailableUnits(equipmentId, limit) {
    return this.#database.prepare(`
      SELECT id, code, equipment_id AS equipmentId, status, condition_note AS conditionNote
      FROM equipment_units
      WHERE equipment_id = ? AND status = 'available'
      ORDER BY code ASC
      LIMIT ?
    `).all(equipmentId, limit);
  }

  #hydrateLoans(rows) {
    if (!rows.length) return [];

    const loanIds = rows.map((row) => row.id);
    const placeholders = loanIds.map(() => '?').join(', ');

    const lineRows = this.#database.prepare(`
      SELECT ll.id, ll.loan_id AS loanId, ll.equipment_id AS equipmentId, ll.quantity,
             e.name AS equipmentName, e.category
      FROM loan_lines ll
      JOIN equipment e ON e.id = ll.equipment_id
      WHERE ll.loan_id IN (${placeholders})
      ORDER BY ll.id ASC
    `).all(...loanIds);

    const itemRows = this.#database.prepare(`
      SELECT li.id, li.loan_id AS loanId, li.equipment_id AS equipmentId, li.unit_id AS unitId,
             li.status,
             li.handover_accessories_ok AS handoverAccessoriesOk,
             li.handover_condition AS handoverCondition,
             li.handover_note AS handoverNote,
             li.handed_over_at AS handedOverAt,
             li.handed_over_by AS handedOverBy,
             li.return_accessories_status AS returnAccessoriesStatus,
             li.return_condition AS returnCondition,
             li.return_note AS returnNote,
             li.returned_at AS returnedAt,
             li.returned_by AS returnedBy,
             eu.code AS unitCode, eu.status AS unitStatus,
             e.name AS equipmentName, e.category
      FROM loan_items li
      JOIN equipment_units eu ON eu.id = li.unit_id
      JOIN equipment e ON e.id = li.equipment_id
      WHERE li.loan_id IN (${placeholders})
      ORDER BY eu.code ASC, li.id ASC
    `).all(...loanIds);

    const extensionRows = this.#database.prepare(`
      SELECT ex.id, ex.loan_id AS loanId, ex.requested_by AS requestedBy, ex.reason,
             ex.extra_days AS extraDays, ex.previous_due_at AS previousDueAt,
             ex.proposed_due_at AS proposedDueAt, ex.status,
             ex.reviewed_by AS reviewedBy, ex.review_note AS reviewNote,
             ex.created_at AS createdAt, ex.reviewed_at AS reviewedAt,
             ru.name AS reviewedByName
      FROM loan_extensions ex
      LEFT JOIN users ru ON ru.id = ex.reviewed_by
      WHERE ex.loan_id IN (${placeholders})
      ORDER BY ex.created_at ASC, ex.id ASC
    `).all(...loanIds);

    const linesByLoan = new Map();
    for (const line of lineRows) {
      const list = linesByLoan.get(line.loanId) ?? [];
      list.push(line);
      linesByLoan.set(line.loanId, list);
    }

    const itemsByLoan = new Map();
    for (const item of itemRows) {
      const list = itemsByLoan.get(item.loanId) ?? [];
      list.push({
        ...item,
        handoverAccessoriesOk: item.handoverAccessoriesOk === null ? null : Boolean(item.handoverAccessoriesOk),
      });
      itemsByLoan.set(item.loanId, list);
    }

    const extensionsByLoan = new Map();
    for (const ext of extensionRows) {
      const list = extensionsByLoan.get(ext.loanId) ?? [];
      list.push(ext);
      extensionsByLoan.set(ext.loanId, list);
    }

    return rows.map((row) => ({
      ...row,
      lines: linesByLoan.get(row.id) ?? [],
      items: itemsByLoan.get(row.id) ?? [],
      extensions: extensionsByLoan.get(row.id) ?? [],
    }));
  }

  listLoans(user) {
    const order = 'ORDER BY l.created_at DESC, l.id DESC';
    const rows = ['staff', 'admin'].includes(user.role)
      ? this.#database.prepare(`${loanQuery} ${order}`).all()
      : this.#database.prepare(`${loanQuery} WHERE l.borrower_id = ? ${order}`).all(user.id);
    return this.#hydrateLoans(rows);
  }

  listAllLoans() {
    const rows = this.#database.prepare(`${loanQuery} ORDER BY l.created_at DESC, l.id DESC`).all();
    return this.#hydrateLoans(rows);
  }

  findLoan(id) {
    const row = this.#database.prepare(`${loanQuery} WHERE l.id = ?`).get(id);
    return row ? this.#hydrateLoans([row])[0] : undefined;
  }

  addLoan({ equipmentId, lines, borrowerId, purpose, createdAt }) {
    const normalizedLines = lines?.length ? lines : [{ equipmentId, quantity: 1 }];
    const primaryEquipmentId = normalizedLines[0].equipmentId;

    const result = this.#database.prepare(`
      INSERT INTO loans (equipment_id, borrower_id, purpose, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(primaryEquipmentId, borrowerId, purpose, createdAt, createdAt);

    const loanId = Number(result.lastInsertRowid);
    const insertLine = this.#database.prepare(`
      INSERT INTO loan_lines (loan_id, equipment_id, quantity)
      VALUES (?, ?, ?)
    `);
    for (const line of normalizedLines) {
      insertLine.run(loanId, line.equipmentId, line.quantity);
    }
    return this.findLoan(loanId);
  }

  reserveLoanUnits(loanId, allocations, updatedAt) {
    const updateUnit = this.#database.prepare(`
      UPDATE equipment_units SET status = 'reserved', updated_at = ?
      WHERE id = ? AND status = 'available'
    `);
    const insertItem = this.#database.prepare(`
      INSERT INTO loan_items (loan_id, equipment_id, unit_id, status)
      VALUES (?, ?, ?, 'reserved')
    `);

    for (const { equipmentId, unitId } of allocations) {
      const updated = updateUnit.run(updatedAt, unitId).changes;
      if (updated !== 1) throw new Error(`Không thể giữ chỗ thiết bị #${unitId}.`);
      insertItem.run(loanId, equipmentId, unitId);
    }
  }

  releaseReservedUnits(loanId, updatedAt) {
    const units = this.#database.prepare(`
      UPDATE equipment_units SET status = 'available', updated_at = ?
      WHERE status = 'reserved' AND id IN (
        SELECT unit_id FROM loan_items WHERE loan_id = ? AND status = 'reserved'
      )
    `).run(updatedAt, loanId).changes;
    const items = this.#database.prepare(`
      UPDATE loan_items SET status = 'released' WHERE loan_id = ? AND status = 'reserved'
    `).run(loanId).changes;
    if (units !== items) throw new Error(`Không thể giải phóng đầy đủ thiết bị của phiếu #${loanId}.`);
  }

  addLoanHistory({ id, actorId, action, fromStatus = null, toStatus, note = null, occurredAt }) {
    this.#database.prepare(`
      INSERT INTO loan_history (loan_id, actor_id, action, from_status, to_status, note, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, actorId, action, fromStatus, toStatus, note, occurredAt);
  }

  listLoanHistory(id) {
    return this.#database.prepare(`
      SELECT h.id, h.actor_id AS actorId, u.name AS actorName, h.action,
             h.from_status AS fromStatus, h.to_status AS toStatus, h.note, h.occurred_at AS occurredAt
      FROM loan_history h
      LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.loan_id = ? ORDER BY h.id DESC
    `).all(id);
  }

  updateLoan(id, status, updatedAt, dueAt) {
    this.#database.prepare('UPDATE loans SET status = ?, updated_at = ?, due_at = ? WHERE id = ?')
      .run(status, updatedAt, dueAt, id);
  }

  recordHandover(loanId, inspections, staffId, dueAt, occurredAt) {
    const updateItem = this.#database.prepare(`
      UPDATE loan_items
      SET status = 'borrowed',
          handover_accessories_ok = ?,
          handover_condition = ?,
          handover_note = ?,
          handed_over_at = ?,
          handed_over_by = ?
      WHERE id = ? AND loan_id = ? AND status = 'reserved'
    `);
    const updateUnit = this.#database.prepare(`
      UPDATE equipment_units
      SET status = 'borrowed',
          condition_note = CASE WHEN ? <> '' THEN ? ELSE condition_note END,
          updated_at = ?
      WHERE id = ? AND status = 'reserved'
    `);

    for (const entry of inspections) {
      const itemChanges = updateItem.run(
        entry.accessoriesOk ? 1 : 0,
        entry.condition,
        entry.note,
        occurredAt,
        staffId,
        entry.loanItemId,
        loanId
      ).changes;
      if (itemChanges !== 1) throw new Error(`Không thể bàn giao mục thiết bị #${entry.loanItemId}.`);

      const unitChanges = updateUnit.run(entry.note, entry.note, occurredAt, entry.unitId).changes;
      if (unitChanges !== 1) throw new Error(`Không thể chuyển trạng thái thiết bị #${entry.unitId}.`);
    }

    this.#database.prepare(`
      UPDATE loans
      SET status = 'borrowed',
          due_at = ?,
          handed_over_at = ?,
          updated_at = ?
      WHERE id = ?
    `).run(dueAt, occurredAt, occurredAt, loanId);
  }

  recordItemReturns(loanId, entries, staffId, occurredAt) {
    const updateItem = this.#database.prepare(`
      UPDATE loan_items
      SET status = ?,
          return_accessories_status = ?,
          return_condition = ?,
          return_note = ?,
          returned_at = ?,
          returned_by = ?
      WHERE id = ? AND loan_id = ? AND status = 'borrowed'
    `);
    const updateUnit = this.#database.prepare(`
      UPDATE equipment_units
      SET status = ?,
          condition_note = CASE
            WHEN ? = 'maintenance' THEN ?
            ELSE ''
          END,
          updated_at = ?
      WHERE id = ? AND status = 'borrowed'
    `);
    const insertMaintenance = this.#database.prepare(`
      INSERT INTO maintenance_records (
        unit_id, loan_id, loan_item_id, issue_type, description, status, reported_by, reported_at
      ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
    `);

    for (const entry of entries) {
      const itemChanges = updateItem.run(
        entry.itemNextStatus,
        entry.accessoriesStatus,
        entry.condition,
        entry.note,
        occurredAt,
        staffId,
        entry.loanItemId,
        loanId
      ).changes;
      if (itemChanges !== 1) throw new Error(`Không thể ghi nhận trả mục thiết bị #${entry.loanItemId}.`);

      const unitChanges = updateUnit.run(
        entry.unitNextStatus,
        entry.unitNextStatus,
        entry.note,
        occurredAt,
        entry.unitId
      ).changes;
      if (unitChanges !== 1) throw new Error(`Không thể cập nhật trạng thái kho cho thiết bị #${entry.unitId}.`);

      if (entry.unitNextStatus === 'maintenance') {
        insertMaintenance.run(
          entry.unitId,
          loanId,
          entry.loanItemId,
          entry.issueType,
          entry.note,
          staffId,
          occurredAt
        );
      }
    }

    const remaining = this.#database.prepare(`
      SELECT COUNT(*) AS count FROM loan_items WHERE loan_id = ? AND status = 'borrowed'
    `).get(loanId).count;

    if (remaining === 0) {
      this.#database.prepare(`
        UPDATE loans
        SET status = 'returned',
            returned_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(occurredAt, occurredAt, loanId);

      this.#database.prepare(`
        UPDATE loan_extensions
        SET status = 'rejected',
            reviewed_by = ?,
            review_note = 'Phiếu đã hoàn tất nhận trả trước khi duyệt gia hạn.',
            reviewed_at = ?
        WHERE loan_id = ? AND status = 'pending'
      `).run(staffId, occurredAt, loanId);
    } else {
      this.#database.prepare('UPDATE loans SET updated_at = ? WHERE id = ?').run(occurredAt, loanId);
    }

    return { remaining };
  }

  addExtensionRequest({ loanId, requestedBy, reason, extraDays, previousDueAt, proposedDueAt, createdAt }) {
    const result = this.#database.prepare(`
      INSERT INTO loan_extensions (
        loan_id, requested_by, reason, extra_days, previous_due_at, proposed_due_at, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(loanId, requestedBy, reason, extraDays, previousDueAt, proposedDueAt, createdAt);

    this.#database.prepare('UPDATE loans SET updated_at = ? WHERE id = ?').run(createdAt, loanId);
    return this.findExtension(loanId, Number(result.lastInsertRowid));
  }

  findExtension(loanId, extensionId) {
    return this.#database.prepare(`
      SELECT ex.id, ex.loan_id AS loanId, ex.requested_by AS requestedBy, ex.reason,
             ex.extra_days AS extraDays, ex.previous_due_at AS previousDueAt,
             ex.proposed_due_at AS proposedDueAt, ex.status,
             ex.reviewed_by AS reviewedBy, ex.review_note AS reviewNote,
             ex.created_at AS createdAt, ex.reviewed_at AS reviewedAt,
             ru.name AS reviewedByName
      FROM loan_extensions ex
      LEFT JOIN users ru ON ru.id = ex.reviewed_by
      WHERE ex.loan_id = ? AND ex.id = ?
    `).get(loanId, extensionId);
  }

  reviewExtension({ loanId, extensionId, status, reviewedBy, reviewNote, reviewedAt, newDueAt }) {
    const changes = this.#database.prepare(`
      UPDATE loan_extensions
      SET status = ?,
          reviewed_by = ?,
          review_note = ?,
          reviewed_at = ?
      WHERE id = ? AND loan_id = ? AND status = 'pending'
    `).run(status, reviewedBy, reviewNote, reviewedAt, extensionId, loanId).changes;

    if (changes !== 1) throw new Error('Yêu cầu gia hạn đã được xử lý trước đó.');

    if (status === 'approved') {
      this.#database.prepare(`
        UPDATE loans
        SET original_due_at = COALESCE(original_due_at, due_at),
            due_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(newDueAt, reviewedAt, loanId);
    } else {
      this.#database.prepare('UPDATE loans SET updated_at = ? WHERE id = ?').run(reviewedAt, loanId);
    }

    return this.findExtension(loanId, extensionId);
  }

  listMaintenanceRecords() {
    return this.#database.prepare(`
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
      ORDER BY
        CASE m.status WHEN 'pending' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END ASC,
        m.reported_at DESC,
        m.id DESC
    `).all();
  }

  findLoansDueSoonWithoutReminder(now, until) {
    const rows = this.#database.prepare(`
      ${loanQuery}
      WHERE l.status = 'borrowed'
        AND l.due_at IS NOT NULL
        AND l.due_at >= ?
        AND l.due_at <= ?
        AND EXISTS (
          SELECT 1 FROM loan_items li WHERE li.loan_id = l.id AND li.status = 'borrowed'
        )
        AND NOT EXISTS (
          SELECT 1 FROM loan_reminders r
          WHERE r.loan_id = l.id AND r.reminder_type = 'due_soon' AND r.due_at = l.due_at
        )
        AND NOT EXISTS (
          SELECT 1 FROM notifications n
          WHERE n.loan_id = l.id AND n.event_key = ('due_soon:' || l.due_at)
        )
      ORDER BY l.due_at ASC, l.id ASC
    `).all(now, until);
    return this.#hydrateLoans(rows);
  }

  findOverdueWithoutNotice(now) {
    const rows = this.#database.prepare(`
      ${loanQuery}
      WHERE l.status = 'borrowed'
        AND l.due_at IS NOT NULL
        AND l.due_at < ?
        AND EXISTS (
          SELECT 1 FROM loan_items li WHERE li.loan_id = l.id AND li.status = 'borrowed'
        )
        AND NOT EXISTS (
          SELECT 1 FROM loan_reminders r
          WHERE r.loan_id = l.id AND r.reminder_type = 'overdue' AND r.due_at = l.due_at
        )
        AND NOT EXISTS (
          SELECT 1 FROM notifications n
          WHERE n.loan_id = l.id AND n.event_key = ('overdue:' || l.due_at)
        )
      ORDER BY l.due_at ASC, l.id ASC
    `).all(now);
    return this.#hydrateLoans(rows);
  }

  recordLoanReminder(loanId, reminderType, dueAt, sentAt) {
    return this.#database.prepare(`
      INSERT OR IGNORE INTO loan_reminders (loan_id, reminder_type, due_at, sent_at)
      VALUES (?, ?, ?, ?)
    `).run(loanId, reminderType, dueAt, sentAt).changes;
  }

  listLoanReminders(loanId) {
    return this.#database.prepare(`
      SELECT id, loan_id AS loanId, reminder_type AS reminderType, due_at AS dueAt, sent_at AS sentAt
      FROM loan_reminders
      WHERE loan_id = ?
      ORDER BY sent_at ASC, id ASC
    `).all(loanId);
  }

  addNotification({ userId, loanId, type, eventKey = type, title, message, createdAt }) {
    return this.#database.prepare(`
      INSERT INTO notifications (user_id, loan_id, type, event_key, title, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (loan_id, event_key) DO NOTHING
    `).run(userId, loanId, type, eventKey, title, message, createdAt).changes;
  }

  listNotifications(userId, { unreadOnly = false } = {}) {
    const unreadClause = unreadOnly ? 'AND read_at IS NULL' : '';
    return this.#database.prepare(`
      SELECT id, loan_id AS loanId, type, title, message, created_at AS createdAt, read_at AS readAt
      FROM notifications
      WHERE user_id = ? ${unreadClause}
      ORDER BY created_at DESC, id DESC
    `).all(userId);
  }

  countUnreadNotifications(userId) {
    return this.#database.prepare(`
      SELECT COUNT(*) AS count
      FROM notifications
      WHERE user_id = ? AND read_at IS NULL
    `).get(userId).count;
  }

  markNotificationRead(userId, notificationId, readAt) {
    const existing = this.#database.prepare(`
      SELECT id, loan_id AS loanId, type, title, message, created_at AS createdAt, read_at AS readAt
      FROM notifications
      WHERE id = ? AND user_id = ?
    `).get(notificationId, userId);
    if (!existing) return null;

    if (!existing.readAt) {
      this.#database.prepare(`
        UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL
      `).run(readAt, notificationId, userId);
      return { ...existing, readAt };
    }
    return existing;
  }

  markAllRead(userId, readAt) {
    return this.#database.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
      .run(readAt, userId).changes;
  }

  // ---- Phân hệ Nam (CQRS): Danh mục, Thiết bị vật lý, Bảo trì & Lịch sử từng chiếc ----

  listEquipmentIds() {
    return this.#database.prepare('SELECT id FROM equipment').all().map((row) => row.id);
  }

  createEquipmentCatalog({ id, name, category, description, photo, storageLocation, isBorrowingPaused, initialUnits }) {
    this.#database.prepare(`
      INSERT INTO equipment (
        id, name, category, description, photo, quantity, storage_location, is_borrowing_paused
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name,
      category,
      description,
      photo,
      initialUnits,
      storageLocation ?? '',
      isBorrowingPaused ? 1 : 0
    );
  }

  updateEquipmentCatalog(id, { name, category, description, photo, storageLocation }) {
    this.#database.prepare(`
      UPDATE equipment
      SET name = ?, category = ?, description = ?, photo = ?, storage_location = ?
      WHERE id = ?
    `).run(name, category, description, photo, storageLocation ?? '', id);
  }

  setEquipmentBorrowingPaused(id, paused) {
    this.#database.prepare('UPDATE equipment SET is_borrowing_paused = ? WHERE id = ?')
      .run(paused ? 1 : 0, id);
  }

  listAllUnitCodes() {
    return this.#database.prepare('SELECT code FROM equipment_units').all().map((row) => row.code);
  }

  listUnitsByEquipmentIds(equipmentIds) {
    if (!equipmentIds.length) return new Map();
    const placeholders = equipmentIds.map(() => '?').join(', ');
    const rows = this.#database.prepare(`
      SELECT eu.id, eu.code, eu.equipment_id AS equipmentId, eu.status,
             eu.condition_note AS conditionNote, eu.updated_at AS updatedAt,
             (
               SELECT m.id FROM maintenance_records m
               WHERE m.unit_id = eu.id AND m.status IN ('pending', 'in_progress')
               ORDER BY m.reported_at DESC, m.id DESC
               LIMIT 1
             ) AS openMaintenanceId,
             (
               SELECT m.status FROM maintenance_records m
               WHERE m.unit_id = eu.id AND m.status IN ('pending', 'in_progress')
               ORDER BY m.reported_at DESC, m.id DESC
               LIMIT 1
             ) AS openMaintenanceStatus
      FROM equipment_units eu
      WHERE eu.equipment_id IN (${placeholders})
      ORDER BY eu.code ASC
    `).all(...equipmentIds);

    const byEquipment = new Map();
    for (const row of rows) {
      const list = byEquipment.get(row.equipmentId) ?? [];
      list.push(row);
      byEquipment.set(row.equipmentId, list);
    }
    return byEquipment;
  }

  findUnitByRef(unitRef) {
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
      const byId = this.#database.prepare(`${baseSelect} WHERE eu.id = ?`).get(Number(ref));
      if (byId) return { ...byId, isBorrowingPaused: Boolean(byId.isBorrowingPaused) };
    }

    const byCode = this.#database.prepare(`${baseSelect} WHERE UPPER(eu.code) = UPPER(?)`).get(ref);
    return byCode ? { ...byCode, isBorrowingPaused: Boolean(byCode.isBorrowingPaused) } : undefined;
  }

  insertEquipmentUnit({ code, equipmentId, status, conditionNote, updatedAt }) {
    const result = this.#database.prepare(`
      INSERT INTO equipment_units (code, equipment_id, status, condition_note, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(code, equipmentId, status, conditionNote ?? '', updatedAt);
    const id = Number(result.lastInsertRowid);

    this.#database.prepare(`
      UPDATE equipment
      SET quantity = (SELECT COUNT(*) FROM equipment_units WHERE equipment_id = ?)
      WHERE id = ?
    `).run(equipmentId, equipmentId);

    return { id, code };
  }

  updateEquipmentUnit(unitId, { status, conditionNote, updatedAt, expectedStatus = null }) {
    if (expectedStatus) {
      const result = this.#database.prepare(`
        UPDATE equipment_units
        SET status = ?, condition_note = ?, updated_at = ?
        WHERE id = ? AND status = ?
      `).run(status, conditionNote ?? '', updatedAt, unitId, expectedStatus);
      return result.changes === 1;
    }

    const result = this.#database.prepare(`
      UPDATE equipment_units
      SET status = ?, condition_note = ?, updated_at = ?
      WHERE id = ?
    `).run(status, conditionNote ?? '', updatedAt, unitId);
    return result.changes === 1;
  }

  addUnitStatusLog({ unitId, fromStatus = null, toStatus, note = '', actorId = null, createdAt }) {
    this.#database.prepare(`
      INSERT INTO unit_status_logs (unit_id, from_status, to_status, note, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(unitId, fromStatus, toStatus, note, actorId, createdAt);
  }

  findMaintenanceRecordById(id) {
    return this.#database.prepare(`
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

  findOpenMaintenanceByUnitId(unitId) {
    return this.#database.prepare(`
      SELECT id, ticket_code AS ticketCode FROM maintenance_records
      WHERE unit_id = ? AND status IN ('pending', 'in_progress')
      ORDER BY reported_at DESC, id DESC
      LIMIT 1
    `).get(unitId);
  }

  createProactiveMaintenance({ unitId, issueType, description, reportedBy, reportedAt, resolutionNote, formatTicketCode }) {
    const inserted = this.#database.prepare(`
      INSERT INTO maintenance_records (
        unit_id, loan_id, loan_item_id, issue_type, description, status,
        reported_by, reported_at, started_at, handled_by, resolution_note
      ) VALUES (?, NULL, NULL, ?, ?, 'in_progress', ?, ?, ?, ?, ?)
    `).run(
      unitId,
      issueType,
      description,
      reportedBy,
      reportedAt,
      reportedAt,
      reportedBy,
      resolutionNote ?? ''
    );

    const id = Number(inserted.lastInsertRowid);
    const ticketCode = formatTicketCode(id);
    this.#database.prepare('UPDATE maintenance_records SET ticket_code = ? WHERE id = ?').run(ticketCode, id);
    return { id, ticketCode };
  }

  updateMaintenanceRecord(id, { ticketCode, status, startedAt, handledBy, resolutionNote, outcome, resolvedAt, expectedStatuses = null }) {
    const hasOutcome = outcome !== undefined;
    const hasResolvedAt = resolvedAt !== undefined;
    const sets = [
      'ticket_code = ?',
      'status = ?',
      'started_at = ?',
      'handled_by = ?',
      'resolution_note = ?',
    ];
    const params = [ticketCode, status, startedAt, handledBy, resolutionNote];
    if (hasOutcome) {
      sets.push('outcome = ?');
      params.push(outcome);
    }
    if (hasResolvedAt) {
      sets.push('resolved_at = ?');
      params.push(resolvedAt);
    }
    let where = 'WHERE id = ?';
    params.push(id);
    if (expectedStatuses?.length) {
      where += ` AND status IN (${expectedStatuses.map(() => '?').join(', ')})`;
      params.push(...expectedStatuses);
    }
    const result = this.#database.prepare(`UPDATE maintenance_records SET ${sets.join(', ')} ${where}`).run(...params);
    return result.changes === 1;
  }

  getUnitHistoryRecords(unitId) {
    const loans = this.#database.prepare(`
      SELECT li.id AS loanItemId, li.loan_id AS loanId, li.status AS itemStatus,
             li.handover_accessories_ok AS handoverAccessoriesOk,
             li.handover_condition AS handoverCondition,
             li.handover_note AS handoverNote,
             li.handed_over_at AS handedOverAt,
             li.return_accessories_status AS returnAccessoriesStatus,
             li.return_condition AS returnCondition,
             li.return_note AS returnNote,
             li.returned_at AS returnedAt,
             l.purpose, l.status AS loanStatus, l.created_at AS loanCreatedAt, l.due_at AS dueAt,
             b.name AS borrowerName,
             hs.name AS handedOverByName,
             rs.name AS returnedByName
      FROM loan_items li
      JOIN loans l ON l.id = li.loan_id
      JOIN users b ON b.id = l.borrower_id
      LEFT JOIN users hs ON hs.id = li.handed_over_by
      LEFT JOIN users rs ON rs.id = li.returned_by
      WHERE li.unit_id = ?
      ORDER BY COALESCE(li.handed_over_at, l.created_at) DESC, li.id DESC
    `).all(unitId).map((row) => ({
      ...row,
      handoverAccessoriesOk: row.handoverAccessoriesOk === null ? null : Boolean(row.handoverAccessoriesOk),
    }));

    const maintenanceRecords = this.#database.prepare(`
      SELECT m.id, m.ticket_code AS ticketCode, m.loan_id AS loanId, m.loan_item_id AS loanItemId,
             m.issue_type AS issueType, m.description, m.status,
             m.reported_by AS reportedBy, m.reported_at AS reportedAt,
             m.started_at AS startedAt, m.handled_by AS handledBy,
             m.resolution_note AS resolutionNote, m.outcome, m.resolved_at AS resolvedAt,
             r.name AS reportedByName, h.name AS handledByName, b.name AS borrowerName
      FROM maintenance_records m
      JOIN users r ON r.id = m.reported_by
      LEFT JOIN users h ON h.id = m.handled_by
      LEFT JOIN loans l ON l.id = m.loan_id
      LEFT JOIN users b ON b.id = l.borrower_id
      WHERE m.unit_id = ?
      ORDER BY m.reported_at DESC, m.id DESC
    `).all(unitId);

    const statusLogs = this.#database.prepare(`
      SELECT s.id, s.from_status AS fromStatus, s.to_status AS toStatus,
             s.note, s.actor_id AS actorId, s.created_at AS createdAt,
             u.name AS actorName
      FROM unit_status_logs s
      LEFT JOIN users u ON u.id = s.actor_id
      WHERE s.unit_id = ?
      ORDER BY s.created_at DESC, s.id DESC
    `).all(unitId);

    return { loans, maintenanceRecords, statusLogs };
  }
}
