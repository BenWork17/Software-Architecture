CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'staff'))
) STRICT;

CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('imaging', 'audio', 'accessories', 'storage')),
  description TEXT NOT NULL,
  photo TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  storage_location TEXT NOT NULL DEFAULT '',
  is_borrowing_paused INTEGER NOT NULL DEFAULT 0 CHECK (is_borrowing_paused IN (0, 1))
) STRICT;

CREATE TABLE IF NOT EXISTS equipment_units (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'reserved', 'borrowed', 'maintenance', 'retired')),
  condition_note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS equipment_units_equipment_status
  ON equipment_units (equipment_id, status);

CREATE TABLE IF NOT EXISTS unit_status_logs (
  id INTEGER PRIMARY KEY,
  unit_id INTEGER NOT NULL REFERENCES equipment_units(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL
    CHECK (to_status IN ('available', 'reserved', 'borrowed', 'maintenance', 'retired')),
  note TEXT NOT NULL DEFAULT '',
  actor_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS unit_status_logs_unit
  ON unit_status_logs (unit_id, created_at DESC);

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY,
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  borrower_id TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'borrowed', 'returned', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  due_at TEXT,
  original_due_at TEXT,
  handed_over_at TEXT,
  returned_at TEXT
) STRICT;

CREATE INDEX IF NOT EXISTS loans_equipment_status ON loans (equipment_id, status);
CREATE INDEX IF NOT EXISTS loans_borrower ON loans (borrower_id);

CREATE TABLE IF NOT EXISTS loan_lines (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  UNIQUE (loan_id, equipment_id)
) STRICT;

CREATE INDEX IF NOT EXISTS loan_lines_loan ON loan_lines (loan_id);

CREATE TABLE IF NOT EXISTS loan_items (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  unit_id INTEGER NOT NULL REFERENCES equipment_units(id),
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'borrowed', 'returned_good', 'returned_maintenance', 'released')),
  handover_accessories_ok INTEGER CHECK (handover_accessories_ok IN (0, 1)),
  handover_condition TEXT,
  handover_note TEXT NOT NULL DEFAULT '',
  handed_over_at TEXT,
  handed_over_by TEXT REFERENCES users(id),
  return_accessories_status TEXT CHECK (return_accessories_status IN ('complete', 'missing')),
  return_condition TEXT CHECK (return_condition IN ('good', 'damaged')),
  return_note TEXT NOT NULL DEFAULT '',
  returned_at TEXT,
  returned_by TEXT REFERENCES users(id),
  UNIQUE (loan_id, unit_id)
) STRICT;

CREATE INDEX IF NOT EXISTS loan_items_loan ON loan_items (loan_id);
CREATE INDEX IF NOT EXISTS loan_items_unit ON loan_items (unit_id);
CREATE UNIQUE INDEX IF NOT EXISTS loan_items_unique_active_unit
  ON loan_items (unit_id) WHERE status IN ('reserved', 'borrowed');

CREATE TABLE IF NOT EXISTS loan_history (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL REFERENCES loans(id),
  actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  occurred_at TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS loan_history_by_loan ON loan_history (loan_id, id);

CREATE TABLE IF NOT EXISTS loan_extensions (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  extra_days INTEGER NOT NULL CHECK (extra_days > 0),
  previous_due_at TEXT NOT NULL,
  proposed_due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by TEXT REFERENCES users(id),
  review_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  reviewed_at TEXT
) STRICT;

CREATE INDEX IF NOT EXISTS loan_extensions_loan ON loan_extensions (loan_id, status);

CREATE TABLE IF NOT EXISTS maintenance_records (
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

CREATE INDEX IF NOT EXISTS maintenance_records_status
  ON maintenance_records (status, reported_at DESC);

CREATE INDEX IF NOT EXISTS maintenance_records_unit
  ON maintenance_records (unit_id, reported_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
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

CREATE TABLE IF NOT EXISTS loan_reminders (
  id INTEGER PRIMARY KEY,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL CHECK (reminder_type IN ('due_soon', 'overdue')),
  due_at TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  UNIQUE (loan_id, reminder_type, due_at)
) STRICT;

CREATE INDEX IF NOT EXISTS loan_reminders_lookup
  ON loan_reminders (loan_id, reminder_type, due_at);
