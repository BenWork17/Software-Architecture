import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { migrateLegacyLoans } from './legacy-loans.js';
import { seedDatabase } from './seed.js';

const unitIsAvailable = `NOT EXISTS (
  SELECT 1 FROM loan_allocations a WHERE a.unit_code = eu.code AND a.released_at IS NULL
)`;

const equipmentQuery = `
  SELECT e.id, e.name, e.category, e.description, e.photo,
         COUNT(eu.code) AS quantity,
         COUNT(eu.code) FILTER (WHERE ${unitIsAvailable}) AS available
  FROM equipment e
  LEFT JOIN equipment_units eu ON eu.equipment_id = e.id
`;

const loanQuery = `
  SELECT l.id, l.borrower_id AS borrowerId, l.purpose, l.status,
         l.created_at AS createdAt, l.updated_at AS updatedAt, l.due_at AS dueAt,
         u.name AS borrowerName,
         (
           SELECT json_group_array(json_object(
             'equipmentId', e.id, 'equipmentName', e.name, 'category', e.category, 'quantity', li.quantity,
             'unitCodes', json((
               SELECT json_group_array(unit_code)
               FROM (
                 SELECT a.unit_code FROM loan_allocations a
                 WHERE a.loan_id = li.loan_id AND a.equipment_id = li.equipment_id
                 ORDER BY a.unit_code
               )
             ))
           ))
           FROM loan_items li
           JOIN equipment e ON e.id = li.equipment_id
           WHERE li.loan_id = l.id
         ) AS items
  FROM loans l
  JOIN users u ON u.id = l.borrower_id
`;

function readLoan(row) {
  if (!row) return undefined;
  const items = JSON.parse(row.items).sort((a, b) => a.equipmentId.localeCompare(b.equipmentId));
  const { equipmentId, equipmentName, category } = items[0];
  return { ...row, items, equipmentId, equipmentName, category };
}

export class SqliteRepository {
  #database;

  constructor(filename) {
    this.#database = new DatabaseSync(filename);
    this.#database.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    this.transaction(() => {
      this.#database.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
      migrateLegacyLoans(this.#database, this);
    });
    seedDatabase(this.#database, this);
  }

  close() {
    this.#database.close();
  }

  transaction(work) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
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

  listEquipment() {
    return this.#database.prepare(`${equipmentQuery} GROUP BY e.id ORDER BY e.id`).all();
  }

  findEquipment(id) {
    return this.#database.prepare(`${equipmentQuery} WHERE e.id = ? GROUP BY e.id`).get(id);
  }

  availableUnitCodes(equipmentId, quantity) {
    return this.#database.prepare(`
      SELECT eu.code FROM equipment_units eu
      WHERE eu.equipment_id = ? AND ${unitIsAvailable}
      ORDER BY eu.code LIMIT ?
    `).all(equipmentId, quantity).map(({ code }) => code);
  }

  listLoans(user) {
    const order = 'ORDER BY l.created_at DESC, l.id DESC';
    const rows = user.role === 'staff'
      ? this.#database.prepare(`${loanQuery} ${order}`).all()
      : this.#database.prepare(`${loanQuery} WHERE l.borrower_id = ? ${order}`).all(user.id);
    return rows.map(readLoan);
  }

  findLoan(id) {
    return readLoan(this.#database.prepare(`${loanQuery} WHERE l.id = ?`).get(id));
  }

  addLoan({ items, borrowerId, purpose, createdAt }) {
    const result = this.#database.prepare(`
      INSERT INTO loans (borrower_id, purpose, created_at, updated_at) VALUES (?, ?, ?, ?)
    `).run(borrowerId, purpose, createdAt, createdAt);
    const insertItem = this.#database.prepare('INSERT INTO loan_items (loan_id, equipment_id, quantity) VALUES (?, ?, ?)');
    for (const item of items) insertItem.run(result.lastInsertRowid, item.equipmentId, item.quantity);
    return result.lastInsertRowid;
  }

  updateLoan(id, status, updatedAt, dueAt) {
    this.#database.prepare('UPDATE loans SET status = ?, updated_at = ?, due_at = ? WHERE id = ?')
      .run(status, updatedAt, dueAt, id);
  }

  allocateUnits(id, equipmentId, codes) {
    const reserve = this.#database.prepare('INSERT INTO loan_allocations (loan_id, equipment_id, unit_code) VALUES (?, ?, ?)');
    for (const code of codes) reserve.run(id, equipmentId, code);
  }

  releaseUnits(id, releasedAt) {
    this.#database.prepare('UPDATE loan_allocations SET released_at = ? WHERE loan_id = ? AND released_at IS NULL')
      .run(releasedAt, id);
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

  findOverdueWithoutNotice(now) {
    return this.#database.prepare(`
      ${loanQuery}
      WHERE l.status = 'borrowed' AND l.due_at < ? AND NOT EXISTS (
        SELECT 1 FROM notifications n WHERE n.loan_id = l.id AND n.type = 'overdue'
      )
    `).all(now).map(readLoan);
  }

  addNotification({ userId, loanId, type, title, message, createdAt }) {
    return this.#database.prepare(`
      INSERT INTO notifications (user_id, loan_id, type, title, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (loan_id, type) DO NOTHING
    `).run(userId, loanId, type, title, message, createdAt).changes;
  }

  listNotifications(userId) {
    return this.#database.prepare(`
      SELECT id, loan_id AS loanId, type, title, message, created_at AS createdAt, read_at AS readAt
      FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC
    `).all(userId);
  }

  markAllRead(userId, readAt) {
    return this.#database.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
      .run(readAt, userId).changes;
  }
}
