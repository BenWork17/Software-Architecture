const EQUIPMENT_PREFIXES = {
  'TB-001': 'CAM',
  'TB-002': 'GMB',
  'TB-003': 'AUD',
  'TB-004': 'SSD',
  'TB-005': 'MIC',
  'TB-006': 'TRP',
};

const DEFAULT_STORAGE_LOCATIONS = {
  'TB-001': 'Tủ chống ẩm A1',
  'TB-002': 'Kệ phụ kiện B2',
  'TB-003': 'Tủ âm thanh A2',
  'TB-004': 'Ngăn lưu trữ C1',
  'TB-005': 'Tủ âm thanh A3',
  'TB-006': 'Kệ phụ kiện B1',
};

const CATEGORY_PREFIXES = {
  imaging: 'CAM',
  audio: 'AUD',
  accessories: 'ACC',
  storage: 'SSD',
};

export function unitCodePrefix(equipmentId, category) {
  if (Object.hasOwn(EQUIPMENT_PREFIXES, equipmentId)) return EQUIPMENT_PREFIXES[equipmentId];
  const cleanId = String(equipmentId).replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const prefix = CATEGORY_PREFIXES[category];
  if (prefix) return `${prefix}-${cleanId || 'ITEM'}`;
  return cleanId || 'UNIT';
}

function tableColumns(database, tableName) {
  return new Set(database.prepare(`PRAGMA table_info(${tableName})`).all().map((column) => column.name));
}

export function relaxLegacyEquipmentQuantityCheck(database) {
  const row = database.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'equipment'").get();
  if (!row?.sql || !/CHECK\s*\(\s*quantity\s*>\s*0\s*\)/i.test(row.sql)) return;

  const columns = tableColumns(database, 'equipment');
  const locationExpr = columns.has('storage_location') ? "COALESCE(storage_location, '')" : "''";
  const pausedExpr = columns.has('is_borrowing_paused') ? 'COALESCE(is_borrowing_paused, 0)' : '0';

  database.exec('BEGIN IMMEDIATE');
  try {
    database.exec(`
      CREATE TABLE equipment_v2 (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('imaging', 'audio', 'accessories', 'storage')),
        description TEXT NOT NULL,
        photo TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity >= 0),
        storage_location TEXT NOT NULL DEFAULT '',
        is_borrowing_paused INTEGER NOT NULL DEFAULT 0 CHECK (is_borrowing_paused IN (0, 1))
      ) STRICT;

      INSERT INTO equipment_v2 (
        id, name, category, description, photo, quantity, storage_location, is_borrowing_paused
      )
      SELECT id, name, category, description, photo, quantity, ${locationExpr}, ${pausedExpr}
      FROM equipment;

      DROP TABLE equipment;
      ALTER TABLE equipment_v2 RENAME TO equipment;
    `);
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function migrateEquipmentCatalogColumns(database) {
  const columns = tableColumns(database, 'equipment');
  if (!columns.has('storage_location')) {
    database.exec("ALTER TABLE equipment ADD COLUMN storage_location TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.has('is_borrowing_paused')) {
    database.exec('ALTER TABLE equipment ADD COLUMN is_borrowing_paused INTEGER NOT NULL DEFAULT 0');
  }

  const updateLocation = database.prepare(`
    UPDATE equipment SET storage_location = ? WHERE id = ? AND storage_location = ''
  `);
  for (const [id, location] of Object.entries(DEFAULT_STORAGE_LOCATIONS)) {
    updateLocation.run(location, id);
  }
}

function migrateMaintenanceRecordsSchema(database) {
  const columns = tableColumns(database, 'maintenance_records');
  if (
    columns.has('ticket_code') &&
    columns.has('resolution_note') &&
    columns.has('handled_by') &&
    columns.has('started_at') &&
    columns.has('outcome')
  ) {
    return;
  }

  database.exec(`
    CREATE TABLE maintenance_records_v2 (
      id INTEGER PRIMARY KEY,
      ticket_code TEXT UNIQUE,
      unit_id INTEGER NOT NULL REFERENCES equipment_units(id),
      loan_id INTEGER REFERENCES loans(id),
      loan_item_id INTEGER UNIQUE REFERENCES loan_items(id),
      issue_type TEXT NOT NULL CHECK (issue_type IN ('damaged', 'missing_accessories', 'both', 'preventive')),
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'resolved')),
      reported_by TEXT NOT NULL REFERENCES users(id),
      reported_at TEXT NOT NULL,
      started_at TEXT,
      handled_by TEXT REFERENCES users(id),
      resolution_note TEXT NOT NULL DEFAULT '',
      outcome TEXT CHECK (outcome IN ('returned_to_stock', 'retired')),
      resolved_at TEXT
    ) STRICT;

    INSERT INTO maintenance_records_v2 (
      id, unit_id, loan_id, loan_item_id, issue_type, description,
      status, reported_by, reported_at, resolved_at
    )
    SELECT id, unit_id, loan_id, loan_item_id, issue_type, description,
           status, reported_by, reported_at, resolved_at
    FROM maintenance_records;

    DROP TABLE maintenance_records;
    ALTER TABLE maintenance_records_v2 RENAME TO maintenance_records;

    CREATE INDEX IF NOT EXISTS maintenance_records_status
      ON maintenance_records (status, reported_at DESC);

    CREATE INDEX IF NOT EXISTS maintenance_records_unit
      ON maintenance_records (unit_id, reported_at DESC);
  `);
}

export function stageChuongLoanTables(database) {
  if (!tableColumns(database, 'loan_items').has('quantity')) return false;

  database.exec(`
    ALTER TABLE loan_items RENAME TO previous_loan_lines;
    ALTER TABLE equipment_units RENAME TO previous_equipment_units;
    ALTER TABLE loans ADD COLUMN equipment_id TEXT REFERENCES equipment(id);
    UPDATE loans SET equipment_id = (
      SELECT equipment_id FROM previous_loan_lines WHERE loan_id = loans.id ORDER BY equipment_id LIMIT 1
    );
  `);
  return true;
}

export function importChuongLoanTables(database) {
  migrateLoansColumns(database);
  database.prepare(`
    INSERT INTO equipment_units (code, equipment_id, status, updated_at)
    SELECT eu.code, eu.equipment_id,
           CASE l.status WHEN 'approved' THEN 'reserved' WHEN 'borrowed' THEN 'borrowed' ELSE 'available' END,
           COALESCE(l.updated_at, ?)
    FROM previous_equipment_units eu
    LEFT JOIN loan_allocations a ON a.unit_code = eu.code AND a.released_at IS NULL
    LEFT JOIN loans l ON l.id = a.loan_id
  `).run(new Date().toISOString());

  database.exec(`
    INSERT INTO loan_lines (loan_id, equipment_id, quantity)
    SELECT loan_id, equipment_id, quantity FROM previous_loan_lines ORDER BY loan_id, equipment_id;

    UPDATE loans SET handed_over_at = (
      SELECT MIN(occurred_at) FROM loan_history WHERE loan_id = loans.id AND action = 'handover'
    ) WHERE status IN ('borrowed', 'returned');

    INSERT INTO loan_items (loan_id, equipment_id, unit_id, status, returned_at, handed_over_at)
    SELECT a.loan_id, a.equipment_id, eu.id,
           CASE
             WHEN a.released_at IS NOT NULL AND l.status = 'returned' THEN 'returned_good'
             WHEN a.released_at IS NOT NULL THEN 'released'
             WHEN l.status = 'borrowed' THEN 'borrowed'
             ELSE 'reserved'
           END,
           CASE WHEN l.status = 'returned' THEN a.released_at END,
           l.handed_over_at
    FROM loan_allocations a
    JOIN equipment_units eu ON eu.code = a.unit_code
    JOIN loans l ON l.id = a.loan_id;

    DROP TABLE loan_allocations;
    DROP TABLE previous_loan_lines;
    DROP TABLE previous_equipment_units;
  `);
}

export function backfillLoanHistory(database) {
  database.exec(`
    INSERT INTO loan_history (loan_id, actor_id, action, to_status, occurred_at)
    SELECT l.id, l.borrower_id, 'request', 'pending', l.created_at FROM loans l
    WHERE NOT EXISTS (SELECT 1 FROM loan_history h WHERE h.loan_id = l.id AND h.action = 'request');

    INSERT INTO loan_history (loan_id, action, to_status, note, occurred_at)
    SELECT l.id, 'migration', l.status, 'Trạng thái ghi nhận khi nâng cấp dữ liệu.', l.updated_at
    FROM loans l WHERE l.status <> 'pending'
      AND NOT EXISTS (SELECT 1 FROM loan_history h WHERE h.loan_id = l.id AND h.action <> 'request');
  `);
}

function migrateLoansColumns(database) {
  const columns = tableColumns(database, 'loans');
  if (!columns.has('original_due_at')) database.exec('ALTER TABLE loans ADD COLUMN original_due_at TEXT');
  if (!columns.has('handed_over_at')) database.exec('ALTER TABLE loans ADD COLUMN handed_over_at TEXT');
  if (!columns.has('returned_at')) database.exec('ALTER TABLE loans ADD COLUMN returned_at TEXT');
}

function migrateNotificationsEventKey(database) {
  const columns = tableColumns(database, 'notifications');
  if (columns.has('event_key')) return;

  database.exec(`
    CREATE TABLE notifications_v2 (
      id INTEGER PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      loan_id INTEGER NOT NULL REFERENCES loans(id),
      type TEXT NOT NULL,
      event_key TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      read_at TEXT,
      UNIQUE (loan_id, event_key)
    ) STRICT;

    INSERT INTO notifications_v2 (id, user_id, loan_id, type, event_key, title, message, created_at, read_at)
    SELECT id, user_id, loan_id, type, type, title, message, created_at, read_at
    FROM notifications;

    DROP TABLE notifications;
    ALTER TABLE notifications_v2 RENAME TO notifications;
  `);
}

function backfillEquipmentUnits(database, now) {
  const equipmentRows = database.prepare('SELECT id, category, quantity FROM equipment ORDER BY id').all();
  if (!equipmentRows.length) return;

  const existingCodes = new Set(
    database.prepare('SELECT code FROM equipment_units').all().map((row) => row.code)
  );
  const countUnits = database.prepare('SELECT COUNT(*) AS total FROM equipment_units WHERE equipment_id = ?');
  const insertUnit = database.prepare(`
    INSERT INTO equipment_units (code, equipment_id, status, condition_note, updated_at)
    VALUES (?, ?, 'available', '', ?)
  `);

  for (const item of equipmentRows) {
    const existing = countUnits.get(item.id).total;
    if (existing >= item.quantity) continue;

    const prefix = unitCodePrefix(item.id, item.category);
    let seq = 1;
    let created = 0;
    const needed = item.quantity - existing;
    while (created < needed) {
      const code = `${prefix}-${String(seq).padStart(3, '0')}`;
      seq += 1;
      if (existingCodes.has(code)) continue;
      insertUnit.run(code, item.id, now);
      existingCodes.add(code);
      created += 1;
    }
  }
}

function backfillLoanLinesAndItems(database) {
  const loansWithoutLines = database.prepare(`
    SELECT l.id, l.equipment_id
    FROM loans l
    WHERE NOT EXISTS (SELECT 1 FROM loan_lines ll WHERE ll.loan_id = l.id)
    ORDER BY l.id
  `).all();

  const insertLine = database.prepare(`
    INSERT INTO loan_lines (loan_id, equipment_id, quantity)
    VALUES (?, ?, 1)
  `);
  for (const loan of loansWithoutLines) {
    insertLine.run(loan.id, loan.equipment_id);
  }

  const activeLegacyLoans = database.prepare(`
    SELECT l.id, l.status, l.updated_at, l.handed_over_at
    FROM loans l
    WHERE l.status IN ('approved', 'borrowed')
      AND NOT EXISTS (SELECT 1 FROM loan_items li WHERE li.loan_id = l.id)
    ORDER BY l.id
  `).all();

  const findLines = database.prepare('SELECT equipment_id, quantity FROM loan_lines WHERE loan_id = ? ORDER BY id');
  const findAvailable = database.prepare(`
    SELECT id FROM equipment_units
    WHERE equipment_id = ? AND status = 'available'
    ORDER BY code ASC
    LIMIT ?
  `);
  const updateUnitStatus = database.prepare('UPDATE equipment_units SET status = ?, updated_at = ? WHERE id = ?');
  const insertReservedItem = database.prepare(`
    INSERT INTO loan_items (loan_id, equipment_id, unit_id, status)
    VALUES (?, ?, ?, 'reserved')
  `);
  const insertBorrowedItem = database.prepare(`
    INSERT INTO loan_items (
      loan_id, equipment_id, unit_id, status,
      handover_accessories_ok, handover_condition, handover_note, handed_over_at
    ) VALUES (?, ?, ?, 'borrowed', 1, 'good', '', ?)
  `);
  const updateHandedOverAt = database.prepare('UPDATE loans SET handed_over_at = COALESCE(handed_over_at, ?) WHERE id = ?');

  for (const loan of activeLegacyLoans) {
    const lines = findLines.all(loan.id);
    for (const line of lines) {
      const units = findAvailable.all(line.equipment_id, line.quantity);
      if (units.length !== line.quantity) throw new Error(`Không đủ thiết bị để nâng cấp phiếu #${loan.id}.`);
      for (const unit of units) {
        if (loan.status === 'approved') {
          updateUnitStatus.run('reserved', loan.updated_at, unit.id);
          insertReservedItem.run(loan.id, line.equipment_id, unit.id);
        } else {
          const handedOverAt = loan.handed_over_at ?? loan.updated_at;
          updateUnitStatus.run('borrowed', handedOverAt, unit.id);
          insertBorrowedItem.run(loan.id, line.equipment_id, unit.id, handedOverAt);
        }
      }
    }
    if (loan.status === 'borrowed') {
      updateHandedOverAt.run(loan.updated_at, loan.id);
    }
  }

  database.exec(`
    UPDATE loans
    SET returned_at = COALESCE(returned_at, updated_at)
    WHERE status = 'returned' AND returned_at IS NULL
  `);
}

function backfillLoanReminders(database) {
  database.exec(`
    INSERT OR IGNORE INTO loan_reminders (loan_id, reminder_type, due_at, sent_at)
    SELECT n.loan_id, n.type, l.due_at, n.created_at
    FROM notifications n
    JOIN loans l ON l.id = n.loan_id
    WHERE n.type IN ('due_soon', 'overdue')
      AND l.due_at IS NOT NULL
  `);
}

export function migrateDatabase(database) {
  const now = new Date().toISOString();
  migrateEquipmentCatalogColumns(database);
  migrateLoansColumns(database);
  migrateNotificationsEventKey(database);
  migrateMaintenanceRecordsSchema(database);
  backfillEquipmentUnits(database, now);
  backfillLoanLinesAndItems(database);
  backfillLoanHistory(database);
  backfillLoanReminders(database);
}
