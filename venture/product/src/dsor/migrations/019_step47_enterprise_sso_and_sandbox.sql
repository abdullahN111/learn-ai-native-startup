-- Step 47: Enterprise Ready — Additive Neon Postgres Migration 019.
-- 1. Creates Better Auth `@better-auth/sso` `"ssoProvider"` table (OIDC & SAML 2.0 per company)
--    with DB-level unique case-insensitive domain guard preventing cross-org domain hijacking.
-- 2. Extends `companies.tenant_kind` CHECK to include `'sandbox'` and idempotently registers
--    `org_ledger_desk_sandbox` (`tenant_kind = 'sandbox'`).
-- 3. Creates Forced-RLS `sandbox_reset_runs` under `NOBYPASSRLS` role `ledger_desk_app`
--    recording nightly deterministic sandbox resets (`0 4 * * *`).
-- 100% additive & idempotent. Zero PII and zero real customer data.

-- 1. Better Auth SSO Plugin Table (`@better-auth/sso` 1.7.x exact schema)
CREATE TABLE IF NOT EXISTS "ssoProvider" (
  "id" TEXT PRIMARY KEY,
  "issuer" TEXT NOT NULL,
  "oidcConfig" TEXT,
  "samlConfig" TEXT,
  "userId" TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  "providerId" TEXT NOT NULL UNIQUE,
  "organizationId" TEXT REFERENCES "organization"("id") ON DELETE CASCADE,
  "domain" TEXT NOT NULL,
  "domainVerified" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sso_provider_org_id
  ON "ssoProvider"("organizationId");

CREATE UNIQUE INDEX IF NOT EXISTS idx_sso_provider_domain_unique
  ON "ssoProvider"(lower("domain"));

-- 2. Extend `companies.tenant_kind` to support `'sandbox'` and register `org_ledger_desk_sandbox`
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT conname INTO v_conname
    FROM pg_constraint
   WHERE conrelid = 'companies'::regclass
     AND contype = 'c'
     AND pg_get_constraintdef(oid) ILIKE '%tenant_kind%';
  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE companies DROP CONSTRAINT %I', v_conname);
  END IF;
  ALTER TABLE companies
    ADD CONSTRAINT companies_tenant_kind_check
    CHECK (tenant_kind IN ('customer', 'internal', 'sandbox'));
END $$;

DO $$
BEGIN
  PERFORM set_config('app.current_org_id', 'org_ledger_desk_sandbox', true);
  INSERT INTO companies (org_id, adapter_kind, tenant_kind)
  VALUES ('org_ledger_desk_sandbox', 'native-neon', 'sandbox')
  ON CONFLICT (org_id) DO UPDATE
    SET tenant_kind = 'sandbox';
END $$;

-- 3. Forced-RLS table tracking nightly sandbox resets (sandbox-only CHECK)
CREATE TABLE IF NOT EXISTS sandbox_reset_runs (
  reset_run_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE
    CHECK (org_id = 'org_ledger_desk_sandbox'),
  triggered_by TEXT NOT NULL CHECK (char_length(trim(triggered_by)) BETWEEN 1 AND 128),
  seed_period TEXT NOT NULL CHECK (seed_period ~ '^\d{4}-\d{2}$'),
  entries_seeded INTEGER NOT NULL CHECK (entries_seeded >= 0),
  open_suspense_seeded INTEGER NOT NULL CHECK (open_suspense_seeded >= 0),
  wiped_mutations_count INTEGER NOT NULL DEFAULT 0 CHECK (wiped_mutations_count >= 0),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sandbox_reset_runs_org_created
  ON sandbox_reset_runs(org_id, created_at DESC);

ALTER TABLE sandbox_reset_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE sandbox_reset_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON sandbox_reset_runs;
CREATE POLICY tenant_isolation ON sandbox_reset_runs
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON sandbox_reset_runs TO ledger_desk_app;
