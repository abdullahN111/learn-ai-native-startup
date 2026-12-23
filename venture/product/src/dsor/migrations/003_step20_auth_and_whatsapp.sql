-- Step 20: Better Auth + Organization Plugin + WhatsApp Channel Schema (Neon Postgres, Dev Branch)
-- Creates all 7 Better Auth 1.7.x tables (core + organization plugin), aligns role/approval constraints
-- with Step 20's canonical roles (owner, reviewer, viewer), and adds WhatsApp number-linking and
-- accept-once message tracking tables with Forced RLS on tenant-scoped tables.
-- Safe to run repeatedly (idempotent). Uses 100% synthetic data only.

-- ============================================================================
-- 1. Better Auth Core Tables (exact column names for better-auth@1.7.x Kysely/pg)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT false,
  "image" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "activeOrganizationId" TEXT
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. Better Auth Organization Plugin Tables (companies, members, invitations)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "organization" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "logo" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "metadata" TEXT
);

CREATE TABLE IF NOT EXISTS "member" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "role" TEXT NOT NULL DEFAULT 'viewer',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("organizationId", "userId")
);

CREATE TABLE IF NOT EXISTS "invitation" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
  "email" TEXT NOT NULL,
  "role" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "inviterId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_session_user_id ON "session"("userId");
CREATE INDEX IF NOT EXISTS idx_member_org_user ON "member"("organizationId", "userId");
CREATE INDEX IF NOT EXISTS idx_invitation_org_email ON "invitation"("organizationId", "email");

-- ============================================================================
-- 3. Align Step 18 Role & Approval Constraints for Step 20 Roles & Named Reviewer
-- ============================================================================

ALTER TABLE company_members DROP CONSTRAINT IF EXISTS company_members_role_check;
ALTER TABLE company_members
  ADD CONSTRAINT company_members_role_check
  CHECK (role IN ('owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'));

ALTER TABLE worker_approvals DROP CONSTRAINT IF EXISTS worker_approvals_required_role_check;
ALTER TABLE worker_approvals
  ADD CONSTRAINT worker_approvals_required_role_check
  CHECK (required_role IN ('owner', 'reviewer', 'reviewer:expert'));

ALTER TABLE worker_approvals
  ADD COLUMN IF NOT EXISTS target_user_id TEXT;

-- ============================================================================
-- 4. Step 20 WhatsApp Cloud API Number-Linking & Accept-Once Delivery Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_link_codes (
  code_hash TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One phone number -> at most one verified member globally (PRIMARY KEY on phone_e164).
CREATE TABLE IF NOT EXISTS whatsapp_links (
  phone_e164 TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  opted_in BOOLEAN NOT NULL DEFAULT true,
  last_inbound_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS whatsapp_processed_messages (
  wamid TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable AND FORCE Row-Level Security on tenant-scoped WhatsApp tables
ALTER TABLE whatsapp_link_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_link_codes FORCE ROW LEVEL SECURITY;

ALTER TABLE whatsapp_processed_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_processed_messages FORCE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'whatsapp_link_codes',
    'whatsapp_processed_messages'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = current_setting(''app.current_org_id'', true)) WITH CHECK (org_id = current_setting(''app.current_org_id'', true))',
      tbl
    );
  END LOOP;
END $$;

-- Least-privilege runtime grants for NOBYPASSRLS role ledger_desk_app
GRANT SELECT ON "organization", "member" TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON whatsapp_link_codes, whatsapp_links TO ledger_desk_app;
GRANT SELECT, INSERT ON whatsapp_processed_messages TO ledger_desk_app;
