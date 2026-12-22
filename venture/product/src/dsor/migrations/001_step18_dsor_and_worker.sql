-- Step 18: Ledger Desk DSoR & Durable Worker Schema (Neon Postgres, Dev Branch)
-- Enforces Forced Row-Level Security (NOBYPASSRLS app role) and append-only audit table.
-- Safe to run repeatedly (idempotent). Uses 100% synthetic test seed tenants.

CREATE TABLE IF NOT EXISTS companies (
  org_id TEXT PRIMARY KEY,
  adapter_kind TEXT NOT NULL DEFAULT 'native-neon' CHECK (adapter_kind IN ('native-neon', 'fake')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS company_members (
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'staff', 'reviewer:expert')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE IF NOT EXISTS dsor_audit_decisions (
  decision_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  resolved_role TEXT NOT NULL,
  operation TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  outcome TEXT NOT NULL,
  reason TEXT NOT NULL,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  recorded_before_answer BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dsor_intents (
  intent_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  decision_id TEXT NOT NULL REFERENCES dsor_audit_decisions(decision_id),
  operation TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'committed', 'OUTCOME_UNKNOWN', 'failed')),
  entry_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  entry_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  amount_minor BIGINT NOT NULL,
  amount_pkr TEXT NOT NULL,
  currency TEXT NOT NULL,
  category TEXT NOT NULL,
  supplier TEXT NOT NULL,
  status TEXT NOT NULL,
  suspense_flag TEXT,
  receipt_key TEXT,
  receipt_sha256 TEXT,
  linked_original_ref TEXT,
  note TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS close_periods (
  close_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  status TEXT NOT NULL,
  close_pack_released BOOLEAN NOT NULL DEFAULT false,
  reviewer_note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, month)
);

CREATE TABLE IF NOT EXISTS worker_approvals (
  approval_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  month TEXT NOT NULL,
  required_role TEXT NOT NULL CHECK (required_role IN ('owner', 'reviewer:expert')),
  subject TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  decided_by TEXT,
  reviewer_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS worker_assignments (
  assignment_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS worker_steps (
  step_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  assignment_id TEXT NOT NULL REFERENCES worker_assignments(assignment_id) ON DELETE CASCADE,
  step_name TEXT NOT NULL,
  outcome TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Append-only trigger guard on dsor_audit_decisions (DSOR-AUDIT-08):
-- Prevents UPDATE or DELETE even if connected as table owner.
CREATE OR REPLACE FUNCTION prevent_audit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'dsor_audit_decisions is append-only (DSOR-AUDIT-08): % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_dsor_audit_no_update ON dsor_audit_decisions;
CREATE TRIGGER trg_dsor_audit_no_update
  BEFORE UPDATE ON dsor_audit_decisions
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_dsor_audit_no_delete ON dsor_audit_decisions;
CREATE TRIGGER trg_dsor_audit_no_delete
  BEFORE DELETE ON dsor_audit_decisions
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

-- Enable AND FORCE Row-Level Security on every tenant-scoped table
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies FORCE ROW LEVEL SECURITY;

ALTER TABLE company_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_members FORCE ROW LEVEL SECURITY;

ALTER TABLE dsor_audit_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dsor_audit_decisions FORCE ROW LEVEL SECURITY;

ALTER TABLE dsor_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE dsor_intents FORCE ROW LEVEL SECURITY;

ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries FORCE ROW LEVEL SECURITY;

ALTER TABLE close_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE close_periods FORCE ROW LEVEL SECURITY;

ALTER TABLE worker_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_approvals FORCE ROW LEVEL SECURITY;

ALTER TABLE worker_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_assignments FORCE ROW LEVEL SECURITY;

ALTER TABLE worker_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_steps FORCE ROW LEVEL SECURITY;

-- Tenant isolation policies keyed strictly on transaction-local app.current_org_id
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'companies',
    'company_members',
    'dsor_audit_decisions',
    'dsor_intents',
    'ledger_entries',
    'close_periods',
    'worker_approvals',
    'worker_assignments',
    'worker_steps'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = current_setting(''app.current_org_id'', true)) WITH CHECK (org_id = current_setting(''app.current_org_id'', true))',
      tbl
    );
  END LOOP;
END $$;

-- Dedicated NOBYPASSRLS application role (used at runtime; never superuser/owner)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ledger_desk_app') THEN
    CREATE ROLE ledger_desk_app NOLOGIN NOBYPASSRLS;
  ELSE
    ALTER ROLE ledger_desk_app NOBYPASSRLS;
  END IF;
  -- PostgreSQL 16+ requires explicit role membership grant so CURRENT_USER can SET LOCAL ROLE ledger_desk_app
  EXECUTE format('GRANT ledger_desk_app TO %I', current_user);
END $$;

GRANT USAGE ON SCHEMA public TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON companies, company_members, dsor_intents, ledger_entries, close_periods, worker_approvals, worker_assignments, worker_steps TO ledger_desk_app;
GRANT SELECT, INSERT ON dsor_audit_decisions TO ledger_desk_app;
REVOKE UPDATE, DELETE ON dsor_audit_decisions FROM ledger_desk_app;

-- Synthetic Step 18 dev-branch test tenants (100% synthetic, zero PII/customer data)
DO $$
BEGIN
  PERFORM set_config('app.current_org_id', 'org_synth_alpha', true);
  INSERT INTO companies (org_id, adapter_kind) VALUES ('org_synth_alpha', 'native-neon') ON CONFLICT (org_id) DO NOTHING;
  INSERT INTO company_members (org_id, user_id, role) VALUES
    ('org_synth_alpha', 'usr_owner_alpha', 'owner'),
    ('org_synth_alpha', 'usr_staff_alpha', 'staff'),
    ('org_synth_alpha', 'usr_acca_alpha', 'reviewer:expert')
  ON CONFLICT (org_id, user_id) DO NOTHING;

  PERFORM set_config('app.current_org_id', 'org_synth_beta', true);
  INSERT INTO companies (org_id, adapter_kind) VALUES ('org_synth_beta', 'native-neon') ON CONFLICT (org_id) DO NOTHING;
  INSERT INTO company_members (org_id, user_id, role) VALUES
    ('org_synth_beta', 'usr_owner_beta', 'owner'),
    ('org_synth_beta', 'usr_acca_beta', 'reviewer:expert')
  ON CONFLICT (org_id, user_id) DO NOTHING;
END $$;
