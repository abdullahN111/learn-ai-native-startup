-- Step 45: Your Moat — Additive Neon Postgres Migration 017.
-- Extends `companies.adapter_kind` to support `'qbo'` (QuickBooks Online external DSoR adapter),
-- creates Forced-RLS `external_adapter_tokens` (keyed `org:<orgId>:<adapter_kind>`),
-- creates Forced-RLS `external_mirror_sync_state` (24-hour staleness guard for mirrored
-- search embeddings & audit sync), and adds structured reviewer `decision_reason` to
-- `experience` (masked via Step 31 FLOW-15 before persistence).
-- 100% additive migration (preserves 001-016 tables, triggers, and policies untouched).
-- Safe to run repeatedly (idempotent).

-- 1. Allow `'qbo'` in `companies.adapter_kind` without mutating existing rows
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT conname INTO v_conname
    FROM pg_constraint
   WHERE conrelid = 'companies'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%adapter_kind%';
  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE companies DROP CONSTRAINT %I', v_conname);
  END IF;
  ALTER TABLE companies
    ADD CONSTRAINT companies_adapter_kind_check
    CHECK (adapter_kind IN ('native-neon', 'fake', 'qbo'));
END $$;

-- 2. Per-company encrypted OAuth tokens for external DSoR adapters (`org:<orgId>:qbo`)
--    Tokens are AES-256-GCM encrypted in application code with `org_id` bound as AAD;
--    raw access/refresh tokens NEVER appear in tool input, logs, or plaintext DB columns.
CREATE TABLE IF NOT EXISTS external_adapter_tokens (
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  adapter_kind TEXT NOT NULL CHECK (adapter_kind IN ('qbo', 'xero')),
  storage_key TEXT NOT NULL CHECK (storage_key = 'org:' || org_id || ':' || adapter_kind),
  realm_id TEXT NOT NULL CHECK (char_length(trim(realm_id)) BETWEEN 1 AND 128),
  encrypted_bundle TEXT NOT NULL CHECK (char_length(encrypted_bundle) >= 24),
  token_expires_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, adapter_kind),
  UNIQUE (storage_key)
);

CREATE INDEX IF NOT EXISTS idx_external_adapter_tokens_org
  ON external_adapter_tokens(org_id, active);

-- 3. External mirror sync & 24-hour staleness tracking (Neon holds audit, search embeddings
--    with source_id + last_synced_at, and golden-set fixtures; vendor records stay truth)
CREATE TABLE IF NOT EXISTS external_mirror_sync_state (
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  adapter_kind TEXT NOT NULL CHECK (adapter_kind IN ('qbo', 'xero', 'native-neon')),
  source_id TEXT NOT NULL CHECK (char_length(trim(source_id)) BETWEEN 1 AND 128),
  last_synced_at TIMESTAMPTZ NOT NULL,
  sync_source TEXT NOT NULL CHECK (
    sync_source IN ('webhook_change_feed', 'nightly_sync', 'manual_refresh')
  ),
  staleness_limit_hours INTEGER NOT NULL DEFAULT 24 CHECK (staleness_limit_hours BETWEEN 1 AND 168),
  mirrored_record_count INTEGER NOT NULL DEFAULT 0 CHECK (mirrored_record_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, adapter_kind)
);

CREATE INDEX IF NOT EXISTS idx_external_mirror_sync_org_synced
  ON external_mirror_sync_state(org_id, last_synced_at DESC);

-- 4. Extend Step 43 `experience` with structured reviewer accept/reject reason (FLOW-15 masked)
ALTER TABLE experience
  ADD COLUMN IF NOT EXISTS decision_reason TEXT;

-- Forced Row-Level Security on both new Step 45 tables (`NOBYPASSRLS` role `ledger_desk_app`)
ALTER TABLE external_adapter_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_adapter_tokens FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON external_adapter_tokens;
CREATE POLICY tenant_isolation ON external_adapter_tokens
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE external_mirror_sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_mirror_sync_state FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON external_mirror_sync_state;
CREATE POLICY tenant_isolation ON external_mirror_sync_state
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Least-privilege grants to `ledger_desk_app`
GRANT SELECT, INSERT, UPDATE, DELETE ON external_adapter_tokens TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON external_mirror_sync_state TO ledger_desk_app;
