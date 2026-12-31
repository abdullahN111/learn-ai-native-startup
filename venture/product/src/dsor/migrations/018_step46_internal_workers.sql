-- Step 46: The Company Runs on Workers — Additive Neon Postgres Migration 018.
-- Registers Ledger Desk's own internal tenant (`org_ledger_desk_internal`),
-- extends `worker_definitions` / `platform_assignments` / `routing_events` activity checks
-- for `internal_support_triage` and `internal_renewal_tracking`, seeds the two versioned
-- internal worker definitions (`wdef_internal_support_triage_v1` and
-- `wdef_internal_renewal_tracker_v1`, preserving the DB-level `approve_or_reject_close` veto),
-- and creates Forced-RLS tables (`internal_renewal_accounts`, `internal_worker_runs`,
-- `internal_worker_escalations`) under `NOBYPASSRLS` role `ledger_desk_app`.
-- 100% additive & idempotent. Zero PII and zero raw customer data.

-- 1. Distinguish internal company tenant from customer tenants on `companies`
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS tenant_kind TEXT NOT NULL DEFAULT 'customer'
  CHECK (tenant_kind IN ('customer', 'internal'));

-- Idempotently register `org_ledger_desk_internal` as Ledger Desk's internal tenant
DO $$
BEGIN
  PERFORM set_config('app.current_org_id', 'org_ledger_desk_internal', true);
  INSERT INTO companies (org_id, adapter_kind, tenant_kind)
  VALUES ('org_ledger_desk_internal', 'native-neon', 'internal')
  ON CONFLICT (org_id) DO UPDATE
    SET tenant_kind = 'internal';
END $$;

-- 2. Extend activity CHECK constraints to allow Step 46 internal operations activities
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT conname INTO v_conname
    FROM pg_constraint
   WHERE conrelid = 'worker_definitions'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%default_activity%';
  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE worker_definitions DROP CONSTRAINT %I', v_conname);
  END IF;
  ALTER TABLE worker_definitions
    ADD CONSTRAINT worker_definitions_default_activity_check
    CHECK (default_activity IN (
      'categorize_lines',
      'close_draft',
      'owner_qa',
      'internal_support_triage',
      'internal_renewal_tracking'
    ));

  SELECT conname INTO v_conname
    FROM pg_constraint
   WHERE conrelid = 'platform_assignments'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%activity%';
  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE platform_assignments DROP CONSTRAINT %I', v_conname);
  END IF;
  ALTER TABLE platform_assignments
    ADD CONSTRAINT platform_assignments_activity_check
    CHECK (activity IN (
      'categorize_lines',
      'close_draft',
      'owner_qa',
      'internal_support_triage',
      'internal_renewal_tracking'
    ));

  SELECT conname INTO v_conname
    FROM pg_constraint
   WHERE conrelid = 'routing_events'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%activity%';
  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE routing_events DROP CONSTRAINT %I', v_conname);
  END IF;
  ALTER TABLE routing_events
    ADD CONSTRAINT routing_events_activity_check
    CHECK (activity IN (
      'categorize_lines',
      'close_draft',
      'owner_qa',
      'internal_support_triage',
      'internal_renewal_tracking'
    ));
END $$;

-- Seed Step 46 internal worker definitions in `worker_definitions` (idempotent; public data only)
INSERT INTO worker_definitions (
  definition_id, worker_key, version, status, instructions_ref,
  allowed_tools, allowed_workflows, allowed_data_classes, default_activity, token_budget
) VALUES
  (
    'wdef_internal_support_triage_v1',
    'internal-support-triage',
    1,
    'active',
    'docs:internal-workers#support-triage@v1',
    ARRAY[
      'search_admitted_ksor_docs',
      'read_internal_status_summary',
      'triage_bug_report',
      'draft_support_reply',
      'create_internal_escalation'
    ],
    ARRAY[]::text[],
    ARRAY['public'],
    'internal_support_triage',
    6000
  ),
  (
    'wdef_internal_renewal_tracker_v1',
    'internal-renewal-tracker',
    1,
    'active',
    'docs:internal-workers#renewal-tracker@v1',
    ARRAY[
      'list_internal_renewal_accounts',
      'evaluate_contract_of_success',
      'draft_renewal_reminder',
      'draft_contract_review_pack',
      'create_internal_escalation'
    ],
    ARRAY[]::text[],
    ARRAY['public'],
    'internal_renewal_tracking',
    6000
  )
ON CONFLICT (worker_key, version) DO NOTHING;

-- 3. Sanitized renewal & Contract-of-Success tracking table (owned strictly by internal tenant)
CREATE TABLE IF NOT EXISTS internal_renewal_accounts (
  account_ref TEXT NOT NULL CHECK (account_ref ~ '^[A-Za-z0-9_-]{3,64}$'),
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN (
    'pilot_month_1',
    'pilot_month_2',
    'active_monthly',
    'at_risk',
    'churned'
  )),
  renewal_due_date DATE NOT NULL,
  monthly_fee_pkr INTEGER NOT NULL CHECK (monthly_fee_pkr >= 0),
  on_time_close_met BOOLEAN NOT NULL DEFAULT true,
  clarifying_questions_count INTEGER NOT NULL DEFAULT 0 CHECK (clarifying_questions_count >= 0),
  acca_review_minutes INTEGER NOT NULL DEFAULT 0 CHECK (acca_review_minutes >= 0),
  founder_prep_minutes INTEGER NOT NULL DEFAULT 0 CHECK (founder_prep_minutes >= 0),
  payment_cleared BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, account_ref)
);

CREATE INDEX IF NOT EXISTS idx_internal_renewal_accounts_org_due
  ON internal_renewal_accounts(org_id, renewal_due_date ASC);

-- 4. Replay-safe internal worker execution log
CREATE TABLE IF NOT EXISTS internal_worker_runs (
  run_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  worker_key TEXT NOT NULL CHECK (worker_key IN (
    'internal-support-triage',
    'internal-renewal-tracker'
  )),
  worker_version INTEGER NOT NULL DEFAULT 1 CHECK (worker_version >= 1),
  idempotency_key TEXT NOT NULL CHECK (char_length(trim(idempotency_key)) BETWEEN 1 AND 128),
  correlation_id TEXT NOT NULL CHECK (correlation_id ~ '^[a-zA-Z0-9_-]{8,64}$'),
  decision_outcome TEXT NOT NULL CHECK (decision_outcome IN (
    'handled_autonomously',
    'escalated',
    'refused_by_contract'
  )),
  escalation_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, worker_key, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_internal_worker_runs_org_created
  ON internal_worker_runs(org_id, created_at DESC);

-- 5. Tracked signed-link escalations with role-based SLA enforcement (zero PII)
CREATE TABLE IF NOT EXISTS internal_worker_escalations (
  escalation_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  worker_key TEXT NOT NULL CHECK (worker_key IN (
    'internal-support-triage',
    'internal-renewal-tracker'
  )),
  run_id TEXT NOT NULL REFERENCES internal_worker_runs(run_id) ON DELETE CASCADE,
  target_role TEXT NOT NULL CHECK (target_role IN (
    'ops_backup_delegate',
    'acca_domain_reviewer',
    'founder_emergency_only'
  )),
  sla_minutes INTEGER NOT NULL CHECK (sla_minutes BETWEEN 1 AND 10080),
  due_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'approved',
    'rejected',
    'sla_breached'
  )),
  reason_code TEXT NOT NULL CHECK (char_length(trim(reason_code)) BETWEEN 1 AND 128),
  summary TEXT NOT NULL CHECK (
    summary !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    AND summary !~ '03[0-9]{2}[[:space:].-]?[0-9]{7}'
    AND summary !~ '[0-9]{5}-[0-9]{7}-[0-9]'
  ),
  approval_token_hash TEXT NOT NULL CHECK (approval_token_hash ~ '^[a-f0-9]{64}$'),
  resolved_by_role TEXT,
  resolution_note TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_internal_worker_escalations_org_status
  ON internal_worker_escalations(org_id, status, due_at ASC);

-- Enable AND FORCE Row-Level Security on all 3 new Step 46 tables (`ledger_desk_app` NOBYPASSRLS)
ALTER TABLE internal_renewal_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE internal_renewal_accounts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON internal_renewal_accounts;
CREATE POLICY tenant_isolation ON internal_renewal_accounts
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE internal_worker_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE internal_worker_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON internal_worker_runs;
CREATE POLICY tenant_isolation ON internal_worker_runs
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE internal_worker_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE internal_worker_escalations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON internal_worker_escalations;
CREATE POLICY tenant_isolation ON internal_worker_escalations
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Least-privilege grants for `ledger_desk_app`
GRANT SELECT, INSERT, UPDATE, DELETE ON internal_renewal_accounts TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON internal_worker_runs TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON internal_worker_escalations TO ledger_desk_app;
