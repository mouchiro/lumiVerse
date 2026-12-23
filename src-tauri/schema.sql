CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, value TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS palettes (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,
  primary_color TEXT NOT NULL, secondary_color TEXT NOT NULL, highlight_color TEXT NOT NULL,
  background_color TEXT NOT NULL, gradient TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS presets (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, style_id TEXT NOT NULL, palette_id TEXT,
  configuration TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS lyrics (
  id TEXT PRIMARY KEY, track_title TEXT NOT NULL, artist TEXT NOT NULL, duration REAL NOT NULL DEFAULT 0,
  format TEXT NOT NULL, content TEXT NOT NULL, source TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS favorites (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, item_id TEXT NOT NULL, UNIQUE (type, item_id)
);
CREATE TABLE IF NOT EXISTS display_profiles (
  id TEXT PRIMARY KEY, display_id TEXT NOT NULL UNIQUE, configuration TEXT NOT NULL
);
