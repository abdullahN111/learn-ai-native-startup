-- Step 19: Ledger Desk SSoR Case File, Transactional Outbox & Accept-Once Consumer Schema
-- Enforces Forced Row-Level Security (NOBYPASSRLS app role `ledger_desk_app`) on all 4 tables
-- and append-only immutability triggers + REVOKE UPDATE, DELETE on `case_records`.
-- Safe to run repeatedly (idempotent). Uses 100% synthetic tenants.

CREATE TABLE IF NOT EXISTS matters (
  matter_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  workflow_id TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'initialized',
  ledger_snapshot_hash TEXT,
  close_pack_released BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, workflow_id)
);

CREATE TABLE IF NOT EXISTS case_records (
  record_id TEXT PRIMARY KEY,
  matter_id TEXT NOT NULL REFERENCES matters(matter_id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('episode', 'claim', 'decision')),
  origin TEXT NOT NULL CHECK (origin IN ('observed', 'confirmed', 'reported', 'inferred')),
  effective_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  supersedes_record_id TEXT REFERENCES case_records(record_id),
  summary TEXT NOT NULL,
  ksor_citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  dsor_evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS outbox_events (
  outbox_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispatched', 'processed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  dispatched_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  UNIQUE (org_id, event_id)
);

CREATE TABLE IF NOT EXISTS processed_events (
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, event_id)
);

-- Append-only trigger guard on case_records (SSOR-APPEND-03):
-- Corrections must append superseding rows; UPDATE or DELETE is permanently forbidden.
CREATE OR REPLACE FUNCTION prevent_case_record_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'case_records is append-only (SSOR-APPEND-03): % is forbidden; append a superseding record instead', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_case_records_no_update ON case_records;
CREATE TRIGGER trg_case_records_no_update
  BEFORE UPDATE ON case_records
  FOR EACH ROW EXECUTE FUNCTION prevent_case_record_mutation();

DROP TRIGGER IF EXISTS trg_case_records_no_delete ON case_records;
CREATE TRIGGER trg_case_records_no_delete
  BEFORE DELETE ON case_records
  FOR EACH ROW EXECUTE FUNCTION prevent_case_record_mutation();

-- Enable AND FORCE Row-Level Security on every Step 19 tenant-scoped table
ALTER TABLE matters ENABLE ROW LEVEL SECURITY;
ALTER TABLE matters FORCE ROW LEVEL SECURITY;

ALTER TABLE case_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_records FORCE ROW LEVEL SECURITY;

ALTER TABLE outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbox_events FORCE ROW LEVEL SECURITY;

ALTER TABLE processed_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE processed_events FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'matters',
    'case_records',
    'outbox_events',
    'processed_events'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = current_setting(''app.current_org_id'', true)) WITH CHECK (org_id = current_setting(''app.current_org_id'', true))',
      tbl
    );
  END LOOP;
END $$;

-- Least-privilege grants for NOBYPASSRLS runtime role ledger_desk_app
GRANT SELECT, INSERT, UPDATE ON matters, outbox_events TO ledger_desk_app;
GRANT SELECT, INSERT ON case_records, processed_events TO ledger_desk_app;
REVOKE UPDATE, DELETE ON case_records FROM ledger_desk_app;
