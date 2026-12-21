ALTER TABLE notice ADD COLUMN fast INTEGER NOT NULL DEFAULT 1;
UPDATE notice SET threshold=1,moderation=moderation+1 WHERE id=1;
CREATE TRIGGER new_comment AFTER INSERT ON votes
WHEN NEW.reason<>'' AND (SELECT fast FROM notice WHERE id=1)=1
BEGIN
  UPDATE notice SET moderation=moderation+1 WHERE id=1;
END;
