CREATE TABLE IF NOT EXISTS ranking (
  name TEXT PRIMARY KEY,
  score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ranking_score ON ranking(score DESC);
