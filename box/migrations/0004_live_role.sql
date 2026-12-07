-- 0004: Live Photos (ADR 0012). item_blobs.role gains 'live': the paired
-- video of a Live Photo, stored alongside its still ('original').
-- SQLite cannot alter a CHECK, so the table is rebuilt and every row copied.
-- Nothing references item_blobs, so dropping the old table is safe with
-- foreign keys on.

CREATE TABLE item_blobs_new (
  item_id TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
  blob_id TEXT NOT NULL UNIQUE REFERENCES blobs (id),
  role    TEXT NOT NULL CHECK (role IN ('original', 'preview', 'thumb', 'live')),
  PRIMARY KEY (item_id, role)
) STRICT;

INSERT INTO item_blobs_new (item_id, blob_id, role)
  SELECT item_id, blob_id, role FROM item_blobs;

DROP TABLE item_blobs;

ALTER TABLE item_blobs_new RENAME TO item_blobs;
