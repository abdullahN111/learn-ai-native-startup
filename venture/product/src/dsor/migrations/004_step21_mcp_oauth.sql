-- Step 21: Better Auth MCP OAuth 2.1 + JWKS + Safe MCP Audit Logs (Neon Postgres, Dev Branch)
-- Exact table and column definitions verified directly from `better-auth@1.7.31` `jwt()`
-- and `@better-auth/mcp@1.7.31` (`@better-auth/oauth-provider@1.7.31`) via `getAuthTables()`.
-- Adds tenant-scoped `mcp_audit_logs` under Forced RLS (correlation ID, org, user, role, tool,
-- outcome, duration — ZERO record/note contents) with least-privilege grants for `ledger_desk_app`.
-- Safe to run repeatedly (idempotent). Uses 100% synthetic data only.

-- ============================================================================
-- 1. Better Auth JWT Plugin Table (`jwks`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "jwks" (
  "id" TEXT PRIMARY KEY,
  "publicKey" TEXT NOT NULL,
  "privateKey" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "expiresAt" TIMESTAMPTZ,
  "alg" TEXT,
  "crv" TEXT
);

-- ============================================================================
-- 2. Better Auth MCP / OAuth 2.1 Provider Tables (@better-auth/mcp@1.7.31)
-- ============================================================================

CREATE TABLE IF NOT EXISTS "oauthClient" (
  "id" TEXT PRIMARY KEY,
  "clientId" TEXT NOT NULL UNIQUE,
  "clientSecret" TEXT,
  "clientDiscoveryId" TEXT,
  "disabled" BOOLEAN DEFAULT false,
  "skipConsent" BOOLEAN DEFAULT false,
  "enableEndSession" BOOLEAN DEFAULT false,
  "subjectType" TEXT,
  "scopes" TEXT[],
  "clientCredentialsScopes" TEXT[],
  "userId" TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  "name" TEXT,
  "uri" TEXT,
  "icon" TEXT,
  "contacts" TEXT[],
  "tos" TEXT,
  "policy" TEXT,
  "softwareId" TEXT,
  "softwareVersion" TEXT,
  "softwareStatement" TEXT,
  "redirectUris" TEXT[] NOT NULL,
  "postLogoutRedirectUris" TEXT[],
  "backchannelLogoutUri" TEXT,
  "backchannelLogoutSessionRequired" BOOLEAN,
  "tokenEndpointAuthMethod" TEXT,
  "applicationType" TEXT,
  "jwks" TEXT,
  "jwksUri" TEXT,
  "grantTypes" TEXT[],
  "responseTypes" TEXT[],
  "requirePKCE" BOOLEAN,
  "dpopBoundAccessTokens" BOOLEAN,
  "referenceId" TEXT,
  "metadata" JSONB
);

CREATE TABLE IF NOT EXISTS "oauthResource" (
  "id" TEXT PRIMARY KEY,
  "identifier" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "accessTokenTtl" INTEGER,
  "refreshTokenTtl" INTEGER,
  "signingAlgorithm" TEXT,
  "signingKeyId" TEXT,
  "allowedScopes" TEXT[],
  "customClaims" JSONB,
  "dpopBoundAccessTokensRequired" BOOLEAN,
  "disabled" BOOLEAN DEFAULT false,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  "policyVersion" INTEGER,
  "metadata" JSONB
);

CREATE TABLE IF NOT EXISTS "oauthClientResource" (
  "id" TEXT PRIMARY KEY,
  "clientId" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "oauthRefreshToken" (
  "id" TEXT PRIMARY KEY,
  "token" TEXT NOT NULL UNIQUE,
  "clientId" TEXT NOT NULL,
  "sessionId" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "referenceId" TEXT,
  "authorizationCodeId" TEXT,
  "resources" TEXT[],
  "requestedUserInfoClaims" TEXT[],
  "expiresAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "revoked" TIMESTAMPTZ,
  "rotatedAt" TIMESTAMPTZ,
  "rotationReplayResponse" TEXT,
  "rotationReplayExpiresAt" TIMESTAMPTZ,
  "authTime" TIMESTAMPTZ,
  "confirmation" JSONB,
  "scopes" TEXT[] NOT NULL
);

CREATE TABLE IF NOT EXISTS "oauthAccessToken" (
  "id" TEXT PRIMARY KEY,
  "token" TEXT UNIQUE,
  "clientId" TEXT NOT NULL,
  "sessionId" TEXT,
  "userId" TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  "referenceId" TEXT,
  "authorizationCodeId" TEXT,
  "resources" TEXT[],
  "requestedUserInfoClaims" TEXT[],
  "refreshId" TEXT,
  "expiresAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "revoked" TIMESTAMPTZ,
  "confirmation" JSONB,
  "scopes" TEXT[] NOT NULL
);

CREATE TABLE IF NOT EXISTS "oauthConsent" (
  "id" TEXT PRIMARY KEY,
  "clientId" TEXT NOT NULL,
  "userId" TEXT REFERENCES "user"("id") ON DELETE CASCADE,
  "referenceId" TEXT,
  "resources" TEXT[],
  "requestedUserInfoClaims" TEXT[],
  "scopes" TEXT[] NOT NULL,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "oauthClientAssertion" (
  "id" TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_oauth_client_client_id ON "oauthClient"("clientId");
CREATE INDEX IF NOT EXISTS idx_oauth_access_token_user_id ON "oauthAccessToken"("userId");
CREATE INDEX IF NOT EXISTS idx_oauth_refresh_token_user_id ON "oauthRefreshToken"("userId");
CREATE INDEX IF NOT EXISTS idx_oauth_consent_client_user ON "oauthConsent"("clientId", "userId");

-- ============================================================================
-- 3. Tenant-Scoped MCP Call Audit Logs (Forced RLS — ZERO Record Contents)
-- ============================================================================

CREATE TABLE IF NOT EXISTS mcp_audit_logs (
  correlation_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  method TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  outcome TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mcp_audit_logs_org_created
  ON mcp_audit_logs(org_id, created_at DESC);

ALTER TABLE mcp_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcp_audit_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON mcp_audit_logs;
CREATE POLICY tenant_isolation ON mcp_audit_logs
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Least-privilege runtime grants for NOBYPASSRLS role ledger_desk_app
GRANT SELECT, INSERT ON mcp_audit_logs TO ledger_desk_app;
