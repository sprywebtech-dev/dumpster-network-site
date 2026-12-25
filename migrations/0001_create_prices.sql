-- Live prices for every city page on every site. One row per price.
CREATE TABLE prices (
  site TEXT NOT NULL,
  city TEXT NOT NULL,
  field TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT 'Call',
  updated_at TEXT,
  PRIMARY KEY (site, city, field)
) WITHOUT ROWID;

-- Every change made in the price admin, so a mistake can be looked up and undone.
CREATE TABLE price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site TEXT NOT NULL,
  city TEXT NOT NULL,
  field TEXT NOT NULL,
  old_value TEXT NOT NULL,
  new_value TEXT NOT NULL,
  changed_at TEXT NOT NULL
);

-- Failed sign-ins, to slow down password guessing.
CREATE TABLE login_failures (
  ip TEXT NOT NULL,
  failed_at INTEGER NOT NULL
);
CREATE INDEX login_failures_ip ON login_failures (ip, failed_at);
