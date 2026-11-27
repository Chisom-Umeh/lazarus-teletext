-- Lazarus Teletext D1 schema
-- pages: one row per (page_number, sub_page) pair
-- rows is JSON: 24-element array of 40-element cell arrays
-- fastext is JSON: { red, green, yellow, cyan } page numbers
CREATE TABLE IF NOT EXISTS pages (
  number     INTEGER NOT NULL,
  sub        INTEGER NOT NULL DEFAULT 1,
  rows       TEXT    NOT NULL, -- JSON 24×40 cells
  plain      TEXT    NOT NULL, -- pre-rendered plain text ≤1024 bytes
  source     TEXT,             -- guideline / report citation
  fastext    TEXT,             -- JSON {red,green,yellow,cyan}
  updated_at TEXT    NOT NULL,
  PRIMARY KEY (number, sub)
);

-- bulletins: drafts and published pages written by the editor
CREATE TABLE IF NOT EXISTS bulletins (
  id           TEXT    PRIMARY KEY,
  page         INTEGER NOT NULL,
  title        TEXT    NOT NULL,
  body         TEXT    NOT NULL,
  source       TEXT,
  editor       TEXT    NOT NULL,
  published_at TEXT
);

-- audit: immutable log of every publish action
CREATE TABLE IF NOT EXISTS audit (
  id           TEXT    PRIMARY KEY,
  bulletin_id  TEXT    NOT NULL REFERENCES bulletins(id),
  page         INTEGER NOT NULL,
  editor       TEXT    NOT NULL,
  source       TEXT,
  published_at TEXT    NOT NULL
);
