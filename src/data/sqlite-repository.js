import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { seedDatabase } from './seed.js';

const equipmentQuery = `
  SELECT e.*, e.quantity - (
    SELECT COUNT(*) FROM loans l
    WHERE l.equipment_id = e.id AND l.status IN ('approved', 'borrowed')
  ) AS available
  FROM equipment e
`;

const loanQuery = `
  SELECT l.id, l.equipment_id AS equipmentId, l.borrower_id AS borrowerId, l.purpose, l.status,
         l.created_at AS createdAt, l.updated_at AS updatedAt, l.due_at AS dueAt,
         e.name AS equipmentName, e.category, u.name AS borrowerName
  FROM loans l
  JOIN equipment e ON e.id = l.equipment_id
  JOIN users u ON u.id = l.borrower_id
`;

export class SqliteRepository {
  #database;

  constructor(filename) {
    this.#database = new DatabaseSync(filename);
    this.#database.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    this.#database.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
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
    return this.#database.prepare(`${equipmentQuery} ORDER BY e.id`).all();
  }

  findEquipment(id) {
    return this.#database.prepare(`${equipmentQuery} WHERE e.id = ?`).get(id);
  }

  listLoans(user) {
    const order = 'ORDER BY l.created_at DESC, l.id DESC';
    return user.role === 'staff'
      ? this.#database.prepare(`${loanQuery} ${order}`).all()
      : this.#database.prepare(`${loanQuery} WHERE l.borrower_id = ? ${order}`).all(user.id);
  }

  findLoan(id) {
    return this.#database.prepare(`${loanQuery} WHERE l.id = ?`).get(id);
  }

  addLoan({ equipmentId, borrowerId, purpose, createdAt }) {
    const result = this.#database.prepare(`
      INSERT INTO loans (equipment_id, borrower_id, purpose, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
    `).run(equipmentId, borrowerId, purpose, createdAt, createdAt);
    return this.findLoan(result.lastInsertRowid);
  }

  updateLoan(id, status, updatedAt, dueAt) {
    this.#database.prepare('UPDATE loans SET status = ?, updated_at = ?, due_at = ? WHERE id = ?')
      .run(status, updatedAt, dueAt, id);
  }

  findOverdueWithoutNotice(now) {
    return this.#database.prepare(`
      ${loanQuery}
      WHERE l.status = 'borrowed' AND l.due_at < ? AND NOT EXISTS (
        SELECT 1 FROM notifications n WHERE n.loan_id = l.id AND n.type = 'overdue'
      )
    `).all(now);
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
