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
  quantity INTEGER NOT NULL CHECK (quantity > 0)
) STRICT;

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY,
  borrower_id TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'borrowed', 'returned', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  due_at TEXT
) STRICT;

CREATE INDEX IF NOT EXISTS loans_borrower ON loans (borrower_id);

CREATE TABLE IF NOT EXISTS equipment_units (
  code TEXT PRIMARY KEY,
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  UNIQUE (equipment_id, code)
) STRICT;

CREATE TABLE IF NOT EXISTS loan_items (
  loan_id INTEGER NOT NULL REFERENCES loans(id),
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (loan_id, equipment_id)
) STRICT;

CREATE TABLE IF NOT EXISTS loan_allocations (
  loan_id INTEGER NOT NULL,
  equipment_id TEXT NOT NULL,
  unit_code TEXT NOT NULL,
  released_at TEXT,
  PRIMARY KEY (loan_id, unit_code),
  FOREIGN KEY (loan_id, equipment_id) REFERENCES loan_items (loan_id, equipment_id),
  FOREIGN KEY (equipment_id, unit_code) REFERENCES equipment_units (equipment_id, code)
) STRICT;

CREATE UNIQUE INDEX IF NOT EXISTS one_active_loan_per_unit
  ON loan_allocations (unit_code) WHERE released_at IS NULL;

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

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  loan_id INTEGER NOT NULL REFERENCES loans(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE (loan_id, type)
) STRICT;
