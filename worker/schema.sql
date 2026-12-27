-- Only the Worker can access this database. No chat history or note text.
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  subscription TEXT NOT NULL,
  settings TEXT NOT NULL,
  since INTEGER NOT NULL,
  sent TEXT NOT NULL DEFAULT '{}',
  test_at INTEGER NOT NULL DEFAULT 0,
  last_test INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS signals (
  profile TEXT PRIMARY KEY,
  last_at INTEGER NOT NULL
);
