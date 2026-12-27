-- Step 33: Security and Compliance as Product Work
-- 100% additive migration (preserves 001-011 tables, RLS policies, and triggers untouched).
-- Enforces:
--   1. Append-only `security_audit_logs` (Forced RLS under `ledger_desk_app`, `BEFORE UPDATE/DELETE`
--      immutability triggers `SEC-AUDIT-APPEND-01`, DB-level zero-PII CHECK guard, 6-year statutory
--      baseline, zero duplication of `dsor_audit_decisions`).
--   2. Monthly per-company `access_reviews` (Forced RLS, `UNIQUE (org_id, review_month)`, 14-day
--      overdue window, snapshots members + masked WhatsApp links + API key prefixes + connectors).
--   3. Append-only `retention_runs` (Forced RLS, `BEFORE UPDATE/DELETE` immutability triggers
--      `RETENTION-RUN-APPEND-01`) proving scheduled data-retention executions per company.
--   4. Optional `companies.cancelled_at` timestamp supporting the 90-day post-cancellation grace
--      period for departing-company personal/book data while retaining 6-year statutory records.
-- Safe to run repeatedly (idempotent).

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

-- ============================================================================
-- 1. Append-Only Security & Admin Audit Log (`security_audit_logs`)
--    Captures what the DSoR door does NOT see (zero DSoR duplication).
-- ============================================================================

CREATE TABLE IF NOT EXISTS security_audit_logs (
  audit_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  actor_user_id TEXT NOT NULL CHECK (char_length(trim(actor_user_id)) BETWEEN 1 AND 128),
  actor_role TEXT NOT NULL CHECK (
    actor_role IN ('owner', 'reviewer', 'viewer', 'system', 'platform_admin')
  ),
  action TEXT NOT NULL CHECK (
    action IN (
      'sign_in',
      'role_change',
      'member_invited',
      'member_removed',
      'approval_decided',
      'data_export',
      'deletion_executed',
      'admin_action',
      'access_review_confirmed',
      'retention_purge'
    )
  ),
  target_type TEXT NOT NULL CHECK (char_length(trim(target_type)) BETWEEN 1 AND 64),
  target_id TEXT NOT NULL CHECK (char_length(trim(target_id)) BETWEEN 1 AND 160),
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed', 'denied', 'completed', 'failed')),
  summary TEXT NOT NULL CHECK (
    char_length(trim(summary)) BETWEEN 1 AND 500
    AND summary !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    AND summary !~ '(\+92|0092|03)[0-9\-\s]{8,14}'
    AND summary !~ '\m[0-9]{5}-[0-9]{7}-[0-9]\M'
  ),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  retention_years INTEGER NOT NULL DEFAULT 6 CHECK (retention_years = 6),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_org_occurred
  ON security_audit_logs(org_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_org_action
  ON security_audit_logs(org_id, action, occurred_at DESC);

CREATE OR REPLACE FUNCTION prevent_security_audit_log_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'security_audit_logs is append-only (SEC-AUDIT-APPEND-01): % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_security_audit_logs_no_update ON security_audit_logs;
CREATE TRIGGER trg_security_audit_logs_no_update
  BEFORE UPDATE ON security_audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_security_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_security_audit_logs_no_delete ON security_audit_logs;
CREATE TRIGGER trg_security_audit_logs_no_delete
  BEFORE DELETE ON security_audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_security_audit_log_mutation();

-- ============================================================================
-- 2. Monthly Per-Company Access Reviews (`access_reviews`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS access_reviews (
  review_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  review_month TEXT NOT NULL CHECK (review_month ~ '^\d{4}-\d{2}$'),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'overdue')),
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  confirmed_at TIMESTAMPTZ,
  confirmed_by_user_id TEXT,
  confirmation_note TEXT,
  members_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  whatsapp_links_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  api_keys_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  connectors_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (org_id, review_month)
);

CREATE INDEX IF NOT EXISTS idx_access_reviews_org_month
  ON access_reviews(org_id, review_month DESC);

CREATE INDEX IF NOT EXISTS idx_access_reviews_org_status
  ON access_reviews(org_id, status, due_at);

-- ============================================================================
-- 3. Append-Only Scheduled Retention Execution Proof (`retention_runs`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS retention_runs (
  run_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cutoff_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  preserved_statutory_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_deleted INTEGER NOT NULL DEFAULT 0 CHECK (total_deleted >= 0)
);

CREATE INDEX IF NOT EXISTS idx_retention_runs_org_executed
  ON retention_runs(org_id, executed_at DESC);

CREATE OR REPLACE FUNCTION prevent_retention_run_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'retention_runs is append-only (RETENTION-RUN-APPEND-01): % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_retention_runs_no_update ON retention_runs;
CREATE TRIGGER trg_retention_runs_no_update
  BEFORE UPDATE ON retention_runs
  FOR EACH ROW EXECUTE FUNCTION prevent_retention_run_mutation();

DROP TRIGGER IF EXISTS trg_retention_runs_no_delete ON retention_runs;
CREATE TRIGGER trg_retention_runs_no_delete
  BEFORE DELETE ON retention_runs
  FOR EACH ROW EXECUTE FUNCTION prevent_retention_run_mutation();

-- ============================================================================
-- 4. Enable AND FORCE Row-Level Security + Least-Privilege Grants
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'security_audit_logs',
    'access_reviews',
    'retention_runs'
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

REVOKE ALL ON security_audit_logs FROM ledger_desk_app;
GRANT SELECT, INSERT ON security_audit_logs TO ledger_desk_app;

REVOKE ALL ON access_reviews FROM ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON access_reviews TO ledger_desk_app;

REVOKE ALL ON retention_runs FROM ledger_desk_app;
GRANT SELECT, INSERT ON retention_runs TO ledger_desk_app;
