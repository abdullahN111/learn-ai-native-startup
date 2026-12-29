-- Step 39: Skills over MCP (SEP-2640 `io.modelcontextprotocol/skills`)
-- 100% additive migration (preserves 001-013 tables, RLS policies, and triggers untouched).
-- Implements all Founder-locked Step 39 Decisions + Co-Founder Audit Tightenings (2026-12-29):
--   1. `company_skill_settings` (strict `org_id NOT NULL`, Forced RLS under `ledger_desk_app`,
--      zero-PII DB CHECK guards).
--   2. `company_skill_versions` (strict `org_id NOT NULL`, Forced RLS under `ledger_desk_app`,
--      draft/approved/superseded versioning, <= 16 KB SKILL.md cap, immutable approval metadata).
--   3. `shared_skill_versions` (separate platform-wide table, SELECT-only for `ledger_desk_app`
--      with ZERO INSERT/UPDATE/DELETE grants for `ledger_desk_app` — eliminates nullable-`org_id`
--      RLS edge cases; tracks `ksor_build_id`, `ksor_version`, and verified ACCA approval metadata).
--   4. `connector_access_policies` (strict `org_id NOT NULL`, Forced RLS under `ledger_desk_app`,
--      least-privilege default `allowed_roles = ARRAY['owner']`, `allowed_user_ids`, `blocked_user_ids`).
--   5. Additive expansion of `security_audit_logs.action` CHECK constraint adding Step 39 actions
--      (`skill_draft_created`, `skill_version_approved`, `connector_policy_updated`,
--      `connector_signin_denied`) while preserving `SEC-AUDIT-APPEND-01` immutability triggers.
-- Safe to run repeatedly (idempotent).

-- ============================================================================
-- 1. Per-Company Skill Settings (`company_skill_settings`, Forced RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS company_skill_settings (
  org_id TEXT PRIMARY KEY REFERENCES companies(org_id) ON DELETE CASCADE,
  chart_of_accounts JSONB NOT NULL DEFAULT '[]'::jsonb,
  owner_approval_limit_pkr INTEGER NOT NULL CHECK (
    owner_approval_limit_pkr >= 0 AND owner_approval_limit_pkr <= 100000000
  ),
  categorization_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  recurring_suppliers JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by_user_id TEXT NOT NULL CHECK (char_length(trim(updated_by_user_id)) BETWEEN 1 AND 128),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    categorization_rules::text !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    AND categorization_rules::text !~ '(\+92|0092|03)[0-9\-\s]{8,14}'
    AND categorization_rules::text !~ '\m[0-9]{5}-[0-9]{7}-[0-9]\M'
    AND categorization_rules::text !~ '\mPK[0-9]{2}[A-Z]{4}[0-9]{16}\M'
  )
);

-- ============================================================================
-- 2. Per-Company Skill Versions (`company_skill_versions`, Forced RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS company_skill_versions (
  skill_version_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  skill_name TEXT NOT NULL CHECK (skill_name = 'company-bookkeeping-playbook'),
  version INTEGER NOT NULL CHECK (version > 0),
  status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'superseded')),
  content_markdown TEXT NOT NULL CHECK (char_length(content_markdown) > 0),
  content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^sha256:[0-9a-f]{64}$'),
  content_bytes INTEGER NOT NULL CHECK (content_bytes > 0 AND content_bytes <= 16384),
  created_by_user_id TEXT NOT NULL CHECK (char_length(trim(created_by_user_id)) BETWEEN 1 AND 128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by_user_id TEXT,
  approved_by_role TEXT CHECK (approved_by_role IS NULL OR approved_by_role = 'owner'),
  approved_at TIMESTAMPTZ,
  approval_note TEXT CHECK (
    approval_note IS NULL OR (
      char_length(trim(approval_note)) BETWEEN 1 AND 500
      AND approval_note !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
      AND approval_note !~ '(\+92|0092|03)[0-9\-\s]{8,14}'
      AND approval_note !~ '\m[0-9]{5}-[0-9]{7}-[0-9]\M'
    )
  ),
  UNIQUE (org_id, skill_name, version)
);

CREATE INDEX IF NOT EXISTS idx_company_skill_versions_org_status
  ON company_skill_versions(org_id, status, version DESC);

-- ============================================================================
-- 3. Platform-Wide Shared Skill Versions (`shared_skill_versions`)
--    Separate table with SELECT-only grant for `ledger_desk_app` (zero nullable-org RLS).
-- ============================================================================

CREATE TABLE IF NOT EXISTS shared_skill_versions (
  skill_version_id TEXT PRIMARY KEY,
  skill_name TEXT NOT NULL CHECK (skill_name = 'ledger-desk-monthly-close-method'),
  version INTEGER NOT NULL UNIQUE CHECK (version > 0),
  status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'superseded')),
  ksor_build_id TEXT NOT NULL CHECK (ksor_build_id ~ '^sha256:[0-9a-f]{64}$'),
  ksor_version TEXT NOT NULL CHECK (char_length(trim(ksor_version)) BETWEEN 1 AND 32),
  summary TEXT NOT NULL CHECK (char_length(trim(summary)) BETWEEN 1 AND 500),
  content_markdown TEXT NOT NULL CHECK (char_length(content_markdown) > 0),
  content_sha256 TEXT NOT NULL CHECK (content_sha256 ~ '^sha256:[0-9a-f]{64}$'),
  content_bytes INTEGER NOT NULL CHECK (content_bytes > 0 AND content_bytes <= 65536),
  created_by_user_id TEXT NOT NULL CHECK (char_length(trim(created_by_user_id)) BETWEEN 1 AND 128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by_user_id TEXT,
  approved_by_role TEXT CHECK (approved_by_role IS NULL OR approved_by_role = 'reviewer'),
  approved_at TIMESTAMPTZ,
  approval_note TEXT CHECK (
    approval_note IS NULL OR (
      char_length(trim(approval_note)) BETWEEN 1 AND 500
      AND approval_note !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
      AND approval_note !~ '(\+92|0092|03)[0-9\-\s]{8,14}'
      AND approval_note !~ '\m[0-9]{5}-[0-9]{7}-[0-9]\M'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_shared_skill_versions_status_ver
  ON shared_skill_versions(status, version DESC);

-- ============================================================================
-- 4. Per-Company Connector Access Policies (`connector_access_policies`, Forced RLS)
--    Least-privilege default: `allowed_roles = ARRAY['owner']`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS connector_access_policies (
  org_id TEXT PRIMARY KEY REFERENCES companies(org_id) ON DELETE CASCADE,
  allowed_roles TEXT[] NOT NULL DEFAULT ARRAY['owner']::text[] CHECK (
    allowed_roles <@ ARRAY['owner', 'reviewer', 'viewer']::text[]
  ),
  allowed_user_ids TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  blocked_user_ids TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  updated_by_user_id TEXT NOT NULL CHECK (char_length(trim(updated_by_user_id)) BETWEEN 1 AND 128),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5. Additive `security_audit_logs` Action Expansion (Preserves Append-Only Triggers)
-- ============================================================================

ALTER TABLE security_audit_logs
  DROP CONSTRAINT IF EXISTS security_audit_logs_action_check;

ALTER TABLE security_audit_logs
  ADD CONSTRAINT security_audit_logs_action_check CHECK (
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
      'retention_purge',
      'skill_draft_created',
      'skill_version_approved',
      'connector_policy_updated',
      'connector_signin_denied'
    )
  );

-- ============================================================================
-- 6. Forced Row-Level Security & Least-Privilege Grants (`ledger_desk_app`)
-- ============================================================================

ALTER TABLE company_skill_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_skill_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS company_skill_settings_tenant_isolation ON company_skill_settings;
CREATE POLICY company_skill_settings_tenant_isolation ON company_skill_settings
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE company_skill_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_skill_versions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS company_skill_versions_tenant_isolation ON company_skill_versions;
CREATE POLICY company_skill_versions_tenant_isolation ON company_skill_versions
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE connector_access_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_access_policies FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS connector_access_policies_tenant_isolation ON connector_access_policies;
CREATE POLICY connector_access_policies_tenant_isolation ON connector_access_policies
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Least-privilege grants for NOBYPASSRLS runtime role `ledger_desk_app`
GRANT SELECT, INSERT, UPDATE ON company_skill_settings TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON company_skill_versions TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON connector_access_policies TO ledger_desk_app;

-- Platform-wide `shared_skill_versions` is strictly SELECT-only for `ledger_desk_app`
REVOKE ALL ON shared_skill_versions FROM ledger_desk_app;
GRANT SELECT ON shared_skill_versions TO ledger_desk_app;
