ALTER TABLE votes ADD COLUMN display_name TEXT NOT NULL DEFAULT '' CHECK(length(display_name)<=24);
ALTER TABLE votes ADD COLUMN country TEXT NOT NULL DEFAULT '' CHECK(length(country)<=2);
UPDATE notice SET moderation=moderation+1 WHERE id=1;
