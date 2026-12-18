-- Preserve existing kinds, IDs, foreign keys, revisions, and published snapshots.
-- The old family/news CHECK stays intact. page_mode distinguishes the new model.
ALTER TABLE spaces ADD COLUMN page_mode TEXT NOT NULL DEFAULT 'legacy'
  CHECK(page_mode IN ('legacy','compose'));
