-- Step 25: Per-Job Usage Telemetry & Verified Autonomy Rate Schema (Neon Postgres, Dev Branch)
-- Enforces Forced Row-Level Security (NOBYPASSRLS app role `ledger_desk_app`) on `usage`.
-- Implements locked Option A granularity (`model_call` + `deterministic_step` sharing org_id,
-- job_id, and correlation_id) and locked `accepted_or_corrected` states
-- (`accepted`, `corrected`, `pending`, `not_applicable`).
-- Safe to run repeatedly (idempotent). Stores ZERO PII, ZERO receipt text, ZERO customer amounts.

CREATE TABLE IF NOT EXISTS usage (
  usage_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  job_id TEXT NOT NULL,
  correlation_id TEXT NOT NULL CHECK (correlation_id ~ '^[a-zA-Z0-9_-]{8,64}$'),
  channel TEXT NOT NULL CHECK (channel IN ('worker', 'workflow', 'mcp', 'http', 'whatsapp')),
  call_kind TEXT NOT NULL CHECK (call_kind IN ('model_call', 'deterministic_step')),
  work_kind TEXT NOT NULL,
  model TEXT NOT NULL,
  tokens_in INTEGER NOT NULL DEFAULT 0 CHECK (tokens_in >= 0),
  tokens_out INTEGER NOT NULL DEFAULT 0 CHECK (tokens_out >= 0),
  cost_usd NUMERIC(14, 6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
  cost_pkr NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (cost_pkr >= 0),
  review_minutes NUMERIC(10, 2) CHECK (review_minutes IS NULL OR review_minutes >= 0),
  accepted_or_corrected TEXT NOT NULL CHECK (
    accepted_or_corrected IN ('accepted', 'corrected', 'pending', 'not_applicable')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_org_created
  ON usage(org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_usage_org_correlation
  ON usage(org_id, correlation_id);

CREATE INDEX IF NOT EXISTS idx_usage_org_job
  ON usage(org_id, job_id);

-- Enable AND FORCE Row-Level Security on `usage`
ALTER TABLE usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON usage;
CREATE POLICY tenant_isolation ON usage
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Least-privilege grants for NOBYPASSRLS runtime role ledger_desk_app:
-- SELECT, INSERT, and RLS-scoped UPDATE (for stamping human review outcome/minutes); NEVER DELETE.
GRANT SELECT, INSERT, UPDATE ON usage TO ledger_desk_app;
REVOKE DELETE ON usage FROM ledger_desk_app;
