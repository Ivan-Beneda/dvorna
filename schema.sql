CREATE TABLE IF NOT EXISTS studio_holds (
  day TEXT NOT NULL CHECK (length(day) = 10),
  start INTEGER NOT NULL CHECK (start BETWEEN 8 AND 18 AND start % 2 = 0),
  hours INTEGER NOT NULL CHECK (hours IN (2, 4, 8) AND start + hours <= 20),
  claim TEXT NOT NULL CHECK (length(claim) = 64),
  expires INTEGER NOT NULL,
  PRIMARY KEY (day, start)
);
