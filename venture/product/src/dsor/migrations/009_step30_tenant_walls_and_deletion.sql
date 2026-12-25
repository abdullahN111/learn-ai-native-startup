-- Step 30: Tenant Walls, Per-Company Connectors, Append-Only Erasure & Deletion Lineage Schema
-- 100% additive migration (preserves 001-008 tables and existing append-only triggers untouched).
-- Enforces:
--   1. Forced Row-Level Security (`NOBYPASSRLS` role `ledger_desk_app`) on all 5 new tables.
--   2. Composite `(org_id, ...)` indexes on every table (`DEBT-13` parity).
--   3. Per-company connector credentials (`company_connectors`) with hashed-only secret storage.
--   4. Separate erasable personal-content tables (`case_record_personal_content`,
--      `dsor_personal_content`) so personal text is wiped cleanly without mutating append-only
--      `case_records` (`SSOR-APPEND-03`) or `dsor_audit_decisions` (`DSOR-AUDIT-08`).
--   5. Append-only `erasure_records` and `deletion_lineage_records` with `BEFORE UPDATE/DELETE`
--      immutability triggers proving what was removed, when, at whose request, and what stayed.
-- Safe to run repeatedly (idempotent). Stores ZERO plaintext secrets and ZERO real PII.

-- ============================================================================
-- 1. Per-Company External Connector Credentials (`company_connectors`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS company_connectors (
  connector_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  connector_kind TEXT NOT NULL CHECK (
    connector_kind IN ('bank_feed', 'wallet_feed', 'accounting_sync')
  ),
  label TEXT NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  account_ref TEXT NOT NULL CHECK (char_length(trim(account_ref)) BETWEEN 1 AND 120),
  secret_hash TEXT NOT NULL CHECK (
    secret_hash ~ '^[a-f0-9]{64}$' AND secret_hash NOT LIKE 'ld_conn_%'
  ),
  active BOOLEAN NOT NULL DEFAULT true,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_company_connectors_org_kind
  ON company_connectors(org_id, connector_kind, active);

-- ============================================================================
-- 2. Erasable Personal Content Linked to Append-Only SSoR & DSoR Records
-- ============================================================================

CREATE TABLE IF NOT EXISTS case_record_personal_content (
  record_id TEXT PRIMARY KEY REFERENCES case_records(record_id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  personal_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_case_record_personal_org_created
  ON case_record_personal_content(org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dsor_personal_content (
  decision_id TEXT PRIMARY KEY REFERENCES dsor_audit_decisions(decision_id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  personal_note TEXT NOT NULL DEFAULT '',
  supplier_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dsor_personal_org_created
  ON dsor_personal_content(org_id, created_at DESC);

-- ============================================================================
-- 3. Append-Only Erasure Records & Deletion Lineage Proof
-- ============================================================================

CREATE TABLE IF NOT EXISTS erasure_records (
  erasure_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('conversation', 'company')),
  target_ref TEXT NOT NULL,
  erased_stores JSONB NOT NULL DEFAULT '[]'::jsonb,
  what_was_removed TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  reason TEXT NOT NULL,
  erased_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_erasure_records_org_erased_at
  ON erasure_records(org_id, erased_at DESC);

CREATE TABLE IF NOT EXISTS deletion_lineage_records (
  lineage_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('conversation', 'company')),
  target_ref TEXT NOT NULL,
  erasure_id TEXT NOT NULL REFERENCES erasure_records(erasure_id),
  stores_verified JSONB NOT NULL DEFAULT '[]'::jsonb,
  not_deleted JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deletion_lineage_org_created
  ON deletion_lineage_records(org_id, created_at DESC);

-- Append-only immutability trigger on erasure_records (ERASURE-APPEND-01)
CREATE OR REPLACE FUNCTION prevent_erasure_record_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'erasure_records is append-only (ERASURE-APPEND-01): % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_erasure_records_no_update ON erasure_records;
CREATE TRIGGER trg_erasure_records_no_update
  BEFORE UPDATE ON erasure_records
  FOR EACH ROW EXECUTE FUNCTION prevent_erasure_record_mutation();

DROP TRIGGER IF EXISTS trg_erasure_records_no_delete ON erasure_records;
CREATE TRIGGER trg_erasure_records_no_delete
  BEFORE DELETE ON erasure_records
  FOR EACH ROW EXECUTE FUNCTION prevent_erasure_record_mutation();

-- Append-only immutability trigger on deletion_lineage_records (LINEAGE-APPEND-01)
CREATE OR REPLACE FUNCTION prevent_deletion_lineage_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'deletion_lineage_records is append-only (LINEAGE-APPEND-01): % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_deletion_lineage_no_update ON deletion_lineage_records;
CREATE TRIGGER trg_deletion_lineage_no_update
  BEFORE UPDATE ON deletion_lineage_records
  FOR EACH ROW EXECUTE FUNCTION prevent_deletion_lineage_mutation();

DROP TRIGGER IF EXISTS trg_deletion_lineage_no_delete ON deletion_lineage_records;
CREATE TRIGGER trg_deletion_lineage_no_delete
  BEFORE DELETE ON deletion_lineage_records
  FOR EACH ROW EXECUTE FUNCTION prevent_deletion_lineage_mutation();

-- ============================================================================
-- 4. Enable AND FORCE Row-Level Security on All 5 Step 30 Tables
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'company_connectors',
    'case_record_personal_content',
    'dsor_personal_content',
    'erasure_records',
    'deletion_lineage_records'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = current_setting(''app.current_org_id'', true)) WITH CHECK (org_id = current_setting(''app.current_org_id'', true))',
      tbl
    );
  END LOOP;
END $$;

-- ============================================================================
-- 5. Least-Privilege Runtime Grants for NOBYPASSRLS Role `ledger_desk_app`
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON company_connectors TO ledger_desk_app;
GRANT SELECT, INSERT, DELETE ON case_record_personal_content, dsor_personal_content TO ledger_desk_app;
GRANT SELECT, INSERT ON erasure_records, deletion_lineage_records TO ledger_desk_app;
REVOKE UPDATE, DELETE ON erasure_records, deletion_lineage_records FROM ledger_desk_app;
