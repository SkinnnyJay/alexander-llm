-- Phase D1: Postgres FTS pages table.
-- Run once against a fresh database. Idempotent (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS pages (
  id          SERIAL PRIMARY KEY,
  vault_path  TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL DEFAULT '',
  body        TEXT NOT NULL DEFAULT '',
  body_tsv    tsvector NOT NULL DEFAULT ''::tsvector,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pages_body_tsv
  ON pages USING GIN (body_tsv);

-- Trigger to keep tsvector in sync on raw INSERT/UPDATE that skips body_tsv.
CREATE OR REPLACE FUNCTION pages_tsv_trigger() RETURNS trigger AS $$
BEGIN
  NEW.body_tsv := to_tsvector('english', NEW.body);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pages_tsv ON pages;
CREATE TRIGGER trg_pages_tsv
  BEFORE INSERT OR UPDATE OF body ON pages
  FOR EACH ROW EXECUTE FUNCTION pages_tsv_trigger();
