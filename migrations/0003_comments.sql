CREATE TABLE IF NOT EXISTS comment_choices (
  plant INTEGER NOT NULL, round INTEGER NOT NULL, voter TEXT NOT NULL,
  choice TEXT NOT NULL CHECK(choice IN ('featured','top','hidden')),
  PRIMARY KEY(plant,round,voter)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_featured ON comment_choices(plant) WHERE choice='featured';
