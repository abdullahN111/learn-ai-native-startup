-- Step 24: Security Review Hardening Migration (Neon Postgres, Dev Branch)
-- Implements:
--   1. SEC-02 (Binding Step 20 Rail — Option A): Platform-managed `verified_reviewers` registry
--      so shop owners cannot invite or promote unverified emails as ACCA `reviewer` accounts.
--      Runtime role `ledger_desk_app` receives strictly read-only SELECT access (never INSERT/UPDATE/DELETE).
--   2. SEC-19: Enable AND FORCE Row-Level Security on `whatsapp_links` (closing the Step 20
--      missing-RLS gap), add a narrow `SECURITY DEFINER` lookup function for exact inbound phone
--      matching, and grant RLS-scoped DELETE so owners can immediately unlink a lost/SIM-swapped phone.
-- Safe to run repeatedly (idempotent). Uses 100% synthetic data only.

-- ============================================================================
-- 1. Platform-Managed Verified ACCA Reviewer Registry (SEC-02 — Option A)
-- ============================================================================

CREATE TABLE IF NOT EXISTS verified_reviewers (
  email TEXT PRIMARY KEY,
  credential_ref TEXT NOT NULL,
  verified_by TEXT NOT NULL DEFAULT 'platform:operator',
  active BOOLEAN NOT NULL DEFAULT true,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  CONSTRAINT verified_reviewers_email_lowercase CHECK (email = lower(trim(email)))
);

CREATE INDEX IF NOT EXISTS idx_verified_reviewers_active
  ON verified_reviewers(email)
  WHERE active = true;

-- Least-privilege runtime grants: runtime app role may ONLY verify status, NEVER self-register
GRANT SELECT ON verified_reviewers TO ledger_desk_app;
REVOKE INSERT, UPDATE, DELETE ON verified_reviewers FROM ledger_desk_app;

-- ============================================================================
-- 2. Forced Row-Level Security on `whatsapp_links` + Narrow Phone Lookup (SEC-19)
-- ============================================================================

ALTER TABLE whatsapp_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_links FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON whatsapp_links;
CREATE POLICY tenant_isolation ON whatsapp_links
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Allow RLS-scoped DELETE so an owner or member can immediately unlink a lost/SIM-swapped phone
GRANT SELECT, INSERT, UPDATE, DELETE ON whatsapp_links TO ledger_desk_app;

-- Narrow SECURITY DEFINER lookup for Meta inbound webhooks (where org_id is derived from exact phone_e164)
CREATE OR REPLACE FUNCTION resolve_whatsapp_link_by_phone(p_phone_e164 TEXT)
RETURNS TABLE (
  org_id TEXT,
  user_id TEXT,
  opted_in BOOLEAN,
  last_inbound_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT wl.org_id, wl.user_id, wl.opted_in, wl.last_inbound_at
  FROM public.whatsapp_links AS wl
  WHERE wl.phone_e164 = trim(p_phone_e164)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION resolve_whatsapp_link_by_phone(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_whatsapp_link_by_phone(TEXT) TO ledger_desk_app;
