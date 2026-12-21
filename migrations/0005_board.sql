ALTER TABLE notice ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS recent_comments ON votes(plant,round) WHERE reason<>'';
