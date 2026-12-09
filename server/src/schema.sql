-- =============================================================================
-- schema.sql — دیتابیس مونیو
-- همهٔ داده‌ها روی سرور نگه‌داری می‌شوند؛ هیچ چیز در مرورگر کاربر ذخیره نمی‌شود.
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display       TEXT NOT NULL,
  type          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  active        INTEGER NOT NULL DEFAULT 1,
  note          TEXT NOT NULL DEFAULT '',
  plan          TEXT NOT NULL DEFAULT 'forever',
  started_at    TEXT NOT NULL,
  expires_at    TEXT,
  owner         TEXT NOT NULL DEFAULT '',
  class_id      TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  created_by    TEXT NOT NULL DEFAULT '',
  last_login    TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_owner ON users(owner);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip         TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  at       TEXT NOT NULL,
  ip       TEXT NOT NULL,
  username TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_ip ON login_attempts(ip, at);

-- اسناد کلید/مقدار: داده‌های ویژهٔ هر حساب یا داده‌های مشترک سایت
CREATE TABLE IF NOT EXISTS kv_docs (
  owner      TEXT NOT NULL DEFAULT '',
  doc_key    TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (owner, doc_key)
);

-- رکوردهای برنامه (پروفایل، پیشرفت، تراکنش، قلک و …) برای هر حساب
CREATE TABLE IF NOT EXISTS records (
  owner      TEXT NOT NULL,
  collection TEXT NOT NULL,
  id         TEXT NOT NULL,
  data       TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (owner, collection, id)
);
CREATE INDEX IF NOT EXISTS idx_records_coll ON records(owner, collection);

CREATE TABLE IF NOT EXISTS audit_log (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  at     TEXT NOT NULL,
  actor  TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  ip     TEXT NOT NULL DEFAULT '',
  meta   TEXT NOT NULL DEFAULT ''
);
