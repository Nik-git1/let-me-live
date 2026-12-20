-- Each row is the start of a round. A new row atomically commits the prior round.
CREATE TABLE IF NOT EXISTS checkpoints (
  plant INTEGER NOT NULL, round INTEGER NOT NULL, start INTEGER NOT NULL,
  state TEXT NOT NULL, outcome TEXT NOT NULL, result TEXT,
  PRIMARY KEY(plant,round)
);
CREATE TABLE IF NOT EXISTS votes (
  plant INTEGER NOT NULL, round INTEGER NOT NULL, voter TEXT NOT NULL,
  action TEXT NOT NULL, reason TEXT NOT NULL,
  PRIMARY KEY(plant,round,voter)
);
CREATE TABLE IF NOT EXISTS reminders (
  endpoint TEXT PRIMARY KEY, due INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS due_reminders ON reminders(due);
