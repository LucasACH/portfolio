-- One row per page load. `time` is seconds by step and `acts` is presses by name, both JSON (src/js/visits.js).
CREATE TABLE visits (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  country TEXT NOT NULL,
  source TEXT NOT NULL,
  screen TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  time TEXT NOT NULL,
  acts TEXT NOT NULL
) WITHOUT ROWID;
