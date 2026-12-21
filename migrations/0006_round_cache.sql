ALTER TABLE notice ADD COLUMN threshold INTEGER NOT NULL DEFAULT 5 CHECK(threshold BETWEEN 1 AND 10000);
ALTER TABLE notice ADD COLUMN moderation INTEGER NOT NULL DEFAULT 0;

CREATE TABLE round_counts (
  plant INTEGER NOT NULL, round INTEGER NOT NULL,
  live TEXT NOT NULL, last_id INTEGER NOT NULL,
  published TEXT NOT NULL DEFAULT '{}', through_id INTEGER NOT NULL DEFAULT 0,
  pending INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(plant,round)
);
INSERT INTO round_counts(plant,round,live,last_id,published,through_id,updated)
SELECT plant,round,json_group_object(action,n),max(last_id),json_group_object(action,n),max(last_id),unixepoch()
FROM (SELECT plant,round,action,count(*) n,max(rowid) last_id FROM votes
      WHERE plant IN (1,2) GROUP BY plant,round,action)
GROUP BY plant,round;

-- The tally changes in the same transaction as the vote, never on ignored duplicates.
CREATE TRIGGER tally_vote AFTER INSERT ON votes BEGIN
  INSERT INTO round_counts(plant,round,live,last_id,pending,updated)
  VALUES(NEW.plant,NEW.round,json_object(NEW.action,1),NEW.rowid,1,unixepoch())
  ON CONFLICT(plant,round) DO UPDATE SET
    live=json_set(live,'$.'||NEW.action,coalesce(json_extract(live,'$.'||NEW.action),0)+1),
    last_id=NEW.rowid,pending=pending+1;
END;

CREATE TABLE round_comments (
  plant INTEGER NOT NULL, round INTEGER NOT NULL,
  moderation INTEGER NOT NULL, expires INTEGER NOT NULL, payload TEXT NOT NULL,
  PRIMARY KEY(plant,round)
);
CREATE TRIGGER pick_added AFTER INSERT ON comment_choices BEGIN
  UPDATE notice SET moderation=moderation+1 WHERE id=1;
END;
CREATE TRIGGER pick_removed AFTER DELETE ON comment_choices BEGIN
  UPDATE notice SET moderation=moderation+1 WHERE id=1;
END;
CREATE TRIGGER picks_changed AFTER UPDATE OF automatic ON notice BEGIN
  UPDATE notice SET moderation=moderation+1 WHERE id=1;
END;
