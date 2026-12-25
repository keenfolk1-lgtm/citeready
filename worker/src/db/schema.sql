CREATE TABLE IF NOT EXISTS scans (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  url TEXT NOT NULL,
  score INTEGER NOT NULL,
  grade TEXT NOT NULL,
  breakdown_json TEXT NOT NULL,
  report_json TEXT NOT NULL,
  generated_llms_txt TEXT NOT NULL,
  generated_robots_txt TEXT NOT NULL,
  generated_jsonld TEXT NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 1,
  scanned_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scans_domain_scanned ON scans (domain, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_scans_public_scanned ON scans (is_public, scanned_at DESC);

CREATE TABLE IF NOT EXISTS api_keys (
  key_hash TEXT PRIMARY KEY,
  key_prefix TEXT NOT NULL,
  email TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'pro',
  status TEXT NOT NULL DEFAULT 'active',
  monthly_limit INTEGER NOT NULL DEFAULT 500,
  used_this_month INTEGER NOT NULL DEFAULT 0,
  usage_month TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'manual',
  external_sub_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_keys_sub ON api_keys (provider, external_sub_id);

CREATE TABLE IF NOT EXISTS monitors (
  id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL,
  domain TEXT NOT NULL,
  url TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  webhook_url TEXT,
  alert_threshold INTEGER NOT NULL DEFAULT 80,
  host_llms_txt INTEGER NOT NULL DEFAULT 1,
  last_score INTEGER,
  last_checked_at TEXT,
  hosted_llms_txt TEXT,
  hosted_llms_full_txt TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_monitors_key ON monitors (key_hash);
CREATE INDEX IF NOT EXISTS idx_monitors_status ON monitors (status);

CREATE TABLE IF NOT EXISTS monitor_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  monitor_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  delta INTEGER NOT NULL DEFAULT 0,
  issues_json TEXT NOT NULL,
  checked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_monitor_history_mid ON monitor_history (monitor_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_summary TEXT,
  processed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, day)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_day ON rate_limits (day);
