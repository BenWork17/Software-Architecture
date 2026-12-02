export function initializeEquipmentUnits(database) {
  const insert = database.prepare('INSERT INTO equipment_units (code, equipment_id) VALUES (?, ?)');
  const types = database.prepare('SELECT id, quantity FROM equipment ORDER BY id').all();

  for (const { id, quantity } of types) {
    for (let number = 1; number <= quantity; number++) {
      insert.run(`${id}-${String(number).padStart(3, '0')}`, id);
    }
  }
}

export function migrateLegacyLoans(database, repository) {
  const columns = database.prepare('PRAGMA table_info(loans)').all();
  if (!columns.some((column) => column.name === 'equipment_id')) return;

  initializeEquipmentUnits(database);
  database.exec(`
    INSERT INTO loan_items (loan_id, equipment_id, quantity)
    SELECT id, equipment_id, 1 FROM loans;

    INSERT INTO loan_history (loan_id, actor_id, action, to_status, occurred_at)
    SELECT id, borrower_id, 'request', 'pending', created_at FROM loans;

    INSERT INTO loan_history (loan_id, action, to_status, note, occurred_at)
    SELECT id, 'migration', status, 'Trạng thái ghi nhận khi nâng cấp dữ liệu.', updated_at
    FROM loans WHERE status <> 'pending';
  `);

  const activeLoans = database.prepare(`
    SELECT id, equipment_id AS equipmentId
    FROM loans WHERE status IN ('approved', 'borrowed') ORDER BY id
  `).all();

  for (const { id, equipmentId } of activeLoans) {
    const [code] = repository.availableUnitCodes(equipmentId, 1);
    if (!code) throw new Error(`Không đủ thiết bị để chuyển dữ liệu cho phiếu #${id}.`);
    repository.allocateUnits(id, equipmentId, [code]);
  }

  database.exec('DROP INDEX IF EXISTS loans_equipment_status; ALTER TABLE loans DROP COLUMN equipment_id;');
}
