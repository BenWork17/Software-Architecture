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
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  borrower_id TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'borrowed', 'returned', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  due_at TEXT
) STRICT;

CREATE INDEX IF NOT EXISTS loans_equipment_status ON loans (equipment_id, status);
CREATE INDEX IF NOT EXISTS loans_borrower ON loans (borrower_id);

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
