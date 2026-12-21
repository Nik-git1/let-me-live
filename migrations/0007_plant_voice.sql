ALTER TABLE notice ADD COLUMN voice TEXT NOT NULL DEFAULT '' CHECK(length(voice)<=80);
UPDATE notice SET automatic=1,moderation=moderation+1 WHERE id=1;
