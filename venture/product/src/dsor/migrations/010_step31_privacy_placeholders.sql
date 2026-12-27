-- Step 31: Tenant-Scoped Privacy Placeholder Mapping Table (`privacy_placeholder_mappings`)
-- 100% additive migration (preserves 001-009 tables and triggers untouched).
-- Enforces:
--   1. `org_id` tenant key + Forced Row-Level Security (`NOBYPASSRLS` role `ledger_desk_app`).
--   2. Composite `(org_id, ...)` indexes (`DEBT-13` parity) for conversation lookup & TTL purge.
--   3. Founder-locked 14-day retention TTL (`expires_at`, matching `ReviewDraftDO` in privacy-notice.md)
--      with scheduled cleanup + immediate erasure via `delete-conversation.ts` & `delete-company.ts`.
-- Safe to run repeatedly (idempotent).

CREATE TABLE IF NOT EXISTS privacy_placeholder_mappings (
  mapping_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL CHECK (char_length(trim(conversation_id)) BETWEEN 1 AND 128),
  flow_id TEXT NOT NULL CHECK (
    flow_id IN (
      'FLOW-01', 'FLOW-02', 'FLOW-03', 'FLOW-04', 'FLOW-05',
      'FLOW-06', 'FLOW-07', 'FLOW-08', 'FLOW-09', 'FLOW-10',
      'FLOW-11', 'FLOW-12', 'FLOW-13', 'FLOW-14'
    )
  ),
  placeholder TEXT NOT NULL CHECK (char_length(trim(placeholder)) BETWEEN 3 AND 64),
  label TEXT NOT NULL CHECK (
    label IN (
      'private_person',
      'private_address',
      'private_email',
      'private_phone',
      'private_url',
      'private_date',
      'account_number',
      'secret'
    )
  ),
  original_value TEXT NOT NULL CHECK (char_length(original_value) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  UNIQUE (org_id, conversation_id, placeholder)
);

CREATE INDEX IF NOT EXISTS idx_privacy_placeholders_org_conv
  ON privacy_placeholder_mappings(org_id, conversation_id);

CREATE INDEX IF NOT EXISTS idx_privacy_placeholders_org_expires
  ON privacy_placeholder_mappings(org_id, expires_at);

ALTER TABLE privacy_placeholder_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_placeholder_mappings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON privacy_placeholder_mappings;
CREATE POLICY tenant_isolation ON privacy_placeholder_mappings
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON privacy_placeholder_mappings TO ledger_desk_app;
