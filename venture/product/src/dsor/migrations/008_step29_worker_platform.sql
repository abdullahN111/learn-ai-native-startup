-- Step 29: The Worker Platform Schema (Neon Postgres, Dev Branch & Ephemeral CI Postgres)
-- 100% additive migration (preserves Step 18's `worker_assignments` untouched).
-- Enforces Forced Row-Level Security (`NOBYPASSRLS` role `ledger_desk_app`) on all 5
-- tenant-scoped tables, composite `(org_id, ...)` secondary indexes (DEBT-13 parity),
-- hashed-only API keys (`key_hash` 64-hex SHA-256, never plaintext `ld_live_*`),
-- DB-level reinforcement of the autonomous-worker `approve_or_reject_close` veto,
-- and `UNIQUE (subscription_id, event_id)` for idempotent outbound webhook delivery.
-- Safe to run repeatedly (idempotent). Stores ZERO PII and ZERO plaintext secrets.

CREATE TABLE IF NOT EXISTS worker_definitions (
  definition_id TEXT PRIMARY KEY,
  worker_key TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'retired')),
  instructions_ref TEXT NOT NULL,
  allowed_tools TEXT[] NOT NULL DEFAULT '{}'::text[],
  allowed_workflows TEXT[] NOT NULL DEFAULT '{}'::text[],
  allowed_data_classes TEXT[] NOT NULL DEFAULT '{}'::text[],
  default_activity TEXT NOT NULL CHECK (default_activity IN ('categorize_lines', 'close_draft', 'owner_qa')),
  token_budget INTEGER NOT NULL CHECK (token_budget > 0 AND token_budget <= 128000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (worker_key, version),
  CHECK (NOT ('approve_or_reject_close' = ANY(allowed_tools)))
);

CREATE INDEX IF NOT EXISTS idx_worker_definitions_key_version
  ON worker_definitions(worker_key, version DESC);

CREATE TABLE IF NOT EXISTS platform_assignments (
  assignment_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  correlation_id TEXT NOT NULL CHECK (correlation_id ~ '^[a-zA-Z0-9_-]{8,64}$'),
  worker_key TEXT NOT NULL,
  worker_version INTEGER NOT NULL CHECK (worker_version >= 1),
  activity TEXT NOT NULL CHECK (activity IN ('categorize_lines', 'close_draft', 'owner_qa')),
  data_class TEXT NOT NULL CHECK (data_class IN ('public', 'customer-financial', 'personal')),
  status TEXT NOT NULL CHECK (status IN ('completed', 'refused', 'failed')),
  token_budget INTEGER NOT NULL DEFAULT 6000 CHECK (token_budget > 0),
  planned_tokens INTEGER NOT NULL DEFAULT 0 CHECK (planned_tokens >= 0),
  cost_usd NUMERIC(14, 6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
  cost_pkr NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (cost_pkr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_assignments_org_created
  ON platform_assignments(org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_assignments_org_correlation
  ON platform_assignments(org_id, correlation_id);

CREATE TABLE IF NOT EXISTS routing_events (
  event_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  correlation_id TEXT NOT NULL CHECK (correlation_id ~ '^[a-zA-Z0-9_-]{8,64}$'),
  worker_key TEXT NOT NULL,
  model_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  activity TEXT NOT NULL CHECK (activity IN ('categorize_lines', 'close_draft', 'owner_qa')),
  data_class TEXT NOT NULL CHECK (data_class IN ('public', 'customer-financial', 'personal')),
  fallback_from TEXT,
  fallback_reason TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('routed', 'fallback_succeeded', 'fallback_refused')),
  cost_usd NUMERIC(14, 6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
  cost_pkr NUMERIC(14, 4) NOT NULL DEFAULT 0 CHECK (cost_pkr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_routing_events_org_created
  ON routing_events(org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_routing_events_org_worker_model
  ON routing_events(org_id, worker_key, model_id);

CREATE TABLE IF NOT EXISTS api_keys (
  key_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE CHECK (
    key_hash ~ '^[a-f0-9]{64}$' AND key_hash NOT LIKE 'ld_live_%'
  ),
  role TEXT NOT NULL CHECK (role IN ('owner', 'reviewer', 'viewer')),
  scopes TEXT[] NOT NULL DEFAULT '{}'::text[] CHECK (
    NOT ('close:approve' = ANY(scopes))
  ),
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 60 CHECK (
    rate_limit_per_minute >= 1 AND rate_limit_per_minute <= 120
  ),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_org_created
  ON api_keys(org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS outbound_webhooks (
  subscription_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  url TEXT NOT NULL CHECK (url ~ '^https://'),
  events TEXT[] NOT NULL DEFAULT '{}'::text[],
  signing_secret_hash TEXT NOT NULL CHECK (signing_secret_hash ~ '^[a-f0-9]{64}$'),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outbound_webhooks_org_active
  ON outbound_webhooks(org_id, active);

CREATE TABLE IF NOT EXISTS outbound_webhook_deliveries (
  delivery_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  subscription_id TEXT NOT NULL REFERENCES outbound_webhooks(subscription_id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('close.ready', 'close.blocked', 'suspense.pending')),
  status TEXT NOT NULL CHECK (status IN ('queued', 'delivered', 'retrying', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, event_id)
);

CREATE INDEX IF NOT EXISTS idx_outbound_webhook_deliveries_org_created
  ON outbound_webhook_deliveries(org_id, created_at DESC);

-- Enable AND FORCE Row-Level Security on all 5 tenant-scoped tables
ALTER TABLE platform_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON platform_assignments;
CREATE POLICY tenant_isolation ON platform_assignments
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE routing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE routing_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON routing_events;
CREATE POLICY tenant_isolation ON routing_events
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON api_keys;
CREATE POLICY tenant_isolation ON api_keys
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE outbound_webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbound_webhooks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON outbound_webhooks;
CREATE POLICY tenant_isolation ON outbound_webhooks
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE outbound_webhook_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbound_webhook_deliveries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON outbound_webhook_deliveries;
CREATE POLICY tenant_isolation ON outbound_webhook_deliveries
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Seed default v1 platform policy definitions (idempotent; zero PII)
INSERT INTO worker_definitions (
  definition_id, worker_key, version, status, instructions_ref,
  allowed_tools, allowed_workflows, allowed_data_classes, default_activity, token_budget
) VALUES
  (
    'wdef_categorizer_v1',
    'categorizer',
    1,
    'active',
    'ksor:rules-01-20@v1',
    ARRAY['record_expense', 'list_open_questions', 'list_exceptions', 'query_monthly_close_summary'],
    ARRAY[]::text[],
    ARRAY['public', 'customer-financial'],
    'categorize_lines',
    6000
  ),
  (
    'wdef_monthly_close_v1',
    'monthly-close',
    1,
    'active',
    'ksor:rules-01-20@v1',
    ARRAY['start_close', 'query_monthly_close_summary', 'list_open_questions', 'list_exceptions', 'get_job_status', 'halt_close'],
    ARRAY['MonthlyCloseWorkflow'],
    ARRAY['public', 'customer-financial'],
    'close_draft',
    10000
  ),
  (
    'wdef_owner_questions_v1',
    'owner-questions',
    1,
    'active',
    'ksor:rules-01-20@v1',
    ARRAY['ask_books', 'query_monthly_close_summary', 'list_open_questions', 'review_open_questions', 'record_owner_answer', 'get_job_status'],
    ARRAY[]::text[],
    ARRAY['public', 'customer-financial', 'personal'],
    'owner_qa',
    8000
  )
ON CONFLICT (worker_key, version) DO NOTHING;

-- Least-privilege grants for NOBYPASSRLS runtime role ledger_desk_app
GRANT SELECT, INSERT, UPDATE ON worker_definitions TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON platform_assignments TO ledger_desk_app;
GRANT SELECT, INSERT ON routing_events TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON api_keys TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON outbound_webhooks TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON outbound_webhook_deliveries TO ledger_desk_app;

REVOKE DELETE ON platform_assignments FROM ledger_desk_app;
REVOKE DELETE ON routing_events FROM ledger_desk_app;
REVOKE DELETE ON outbound_webhook_deliveries FROM ledger_desk_app;
