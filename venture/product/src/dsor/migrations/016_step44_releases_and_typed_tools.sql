-- Step 44: Releases and Typed Tools — Additive Neon Postgres Migration 016.
-- Creates immutable `worker_releases` (enforced by BEFORE UPDATE/DELETE trigger),
-- mutable `company_release_rollouts` pointers, `release_canary_observations`,
-- `learning_budgets`, and adds candidate lifecycle states (`proposed -> gated ->
-- approved -> released -> retired`) on `memory_candidates` under Forced RLS
-- (`ledger_desk_app`, NOBYPASSRLS).
-- 100% additive migration (preserves 001-015 tables, triggers, and policies untouched).
-- Safe to run repeatedly (idempotent).

-- 1. Extend Step 43 `memory_candidates` with explicit release lifecycle state
ALTER TABLE memory_candidates
  ADD COLUMN IF NOT EXISTS lifecycle_state TEXT NOT NULL DEFAULT 'proposed'
  CHECK (lifecycle_state IN ('proposed', 'gated', 'approved', 'released', 'retired'));

-- 2. Immutable numbered releases with JSONB manifest + SHA-256 hash
--    - `scope = 'company'` strictly belongs to one `org_id` under Forced RLS.
--    - `scope = 'shared'` is strictly founder-approved non-tenant manifests (`org_id IS NULL`
--      and `cardinality(memory_ids) = 0`, preserving Step 43's ban on automated tenant -> shared memory).
--    - `privacy_canary_passed = TRUE` enforces Step 31 privacy canary gating at the schema layer.
CREATE TABLE IF NOT EXISTS worker_releases (
  release_id TEXT PRIMARY KEY,
  org_id TEXT REFERENCES companies(org_id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('company', 'shared')),
  release_number INTEGER NOT NULL CHECK (release_number >= 1),
  instructions_version TEXT NOT NULL CHECK (char_length(trim(instructions_version)) BETWEEN 1 AND 64),
  approved_by TEXT NOT NULL CHECK (char_length(trim(approved_by)) BETWEEN 1 AND 128),
  candidate_ids TEXT[] NOT NULL DEFAULT '{}',
  memory_ids TEXT[] NOT NULL DEFAULT '{}',
  tool_versions TEXT[] NOT NULL DEFAULT '{}',
  ksor_rule_refs TEXT[] NOT NULL DEFAULT '{}',
  gate_summary TEXT NOT NULL CHECK (char_length(trim(gate_summary)) >= 1),
  privacy_canary_passed BOOLEAN NOT NULL CHECK (privacy_canary_passed = TRUE),
  manifest_json JSONB NOT NULL,
  manifest_hash TEXT NOT NULL CHECK (manifest_hash ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (scope = 'company' AND org_id IS NOT NULL)
    OR (scope = 'shared' AND org_id IS NULL)
  ),
  CHECK (scope = 'company' OR cardinality(memory_ids) = 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_worker_releases_company_num
  ON worker_releases(org_id, release_number)
  WHERE scope = 'company';

CREATE UNIQUE INDEX IF NOT EXISTS idx_worker_releases_shared_num
  ON worker_releases(release_number)
  WHERE scope = 'shared';

CREATE INDEX IF NOT EXISTS idx_worker_releases_org_created
  ON worker_releases(org_id, created_at DESC);

-- Immutability trigger: once created, a release and its manifest can NEVER be updated or deleted
CREATE OR REPLACE FUNCTION reject_worker_release_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'worker_releases is immutable: updates and deletes are forbidden (release_id=%)', OLD.release_id;
END;
$$;

DROP TRIGGER IF EXISTS trg_worker_releases_immutable ON worker_releases;
CREATE TRIGGER trg_worker_releases_immutable
  BEFORE UPDATE OR DELETE ON worker_releases
  FOR EACH ROW
  EXECUTE FUNCTION reject_worker_release_mutation();

-- 3. Mutable per-company rollout pointers (active, previous_active, canary)
--    Rollback swaps pointers here in one atomic UPDATE without ever mutating `worker_releases`.
CREATE TABLE IF NOT EXISTS company_release_rollouts (
  org_id TEXT PRIMARY KEY REFERENCES companies(org_id) ON DELETE CASCADE,
  active_release_id TEXT NOT NULL REFERENCES worker_releases(release_id),
  previous_active_release_id TEXT REFERENCES worker_releases(release_id),
  canary_release_id TEXT REFERENCES worker_releases(release_id),
  canary_share_pct INTEGER NOT NULL DEFAULT 10 CHECK (canary_share_pct BETWEEN 0 AND 100),
  min_canary_sample_size INTEGER NOT NULL DEFAULT 10 CHECK (min_canary_sample_size >= 1),
  last_rollback_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Per-assignment canary vs. active observations (strictly tenant-isolated)
CREATE TABLE IF NOT EXISTS release_canary_observations (
  observation_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  assignment_id TEXT NOT NULL CHECK (char_length(trim(assignment_id)) BETWEEN 1 AND 128),
  release_id TEXT NOT NULL REFERENCES worker_releases(release_id),
  lane TEXT NOT NULL CHECK (lane IN ('active', 'canary')),
  verified_autonomous BOOLEAN NOT NULL,
  cost_usd_cents INTEGER NOT NULL DEFAULT 0 CHECK (cost_usd_cents >= 0),
  privacy_canary_failed BOOLEAN NOT NULL DEFAULT FALSE,
  safety_or_ksor_failed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, assignment_id)
);

CREATE INDEX IF NOT EXISTS idx_release_canary_obs_org_rel
  ON release_canary_observations(org_id, release_id, lane);

-- 5. Per-company monthly learning budget ($1.00/mo = 100 USD cents default) + 3-dream dry-streak stop state
CREATE TABLE IF NOT EXISTS learning_budgets (
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  period_month TEXT NOT NULL CHECK (period_month ~ '^\d{4}-\d{2}$'),
  monthly_cap_usd_cents INTEGER NOT NULL DEFAULT 100 CHECK (monthly_cap_usd_cents >= 0),
  spent_usd_cents INTEGER NOT NULL DEFAULT 0 CHECK (spent_usd_cents >= 0),
  consecutive_zero_pass_dreams INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_zero_pass_dreams >= 0),
  paused_reason TEXT,
  paused_at_period TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, period_month)
);

-- Forced Row-Level Security on all four Step 44 tables (`NOBYPASSRLS` role `ledger_desk_app`)
ALTER TABLE worker_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_releases FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON worker_releases;
CREATE POLICY tenant_isolation ON worker_releases
  USING (
    scope = 'shared'
    OR org_id = current_setting('app.current_org_id', true)
  )
  WITH CHECK (
    scope = 'company'
    AND org_id = current_setting('app.current_org_id', true)
  );

ALTER TABLE company_release_rollouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_release_rollouts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON company_release_rollouts;
CREATE POLICY tenant_isolation ON company_release_rollouts
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE release_canary_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE release_canary_observations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON release_canary_observations;
CREATE POLICY tenant_isolation ON release_canary_observations
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE learning_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_budgets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON learning_budgets;
CREATE POLICY tenant_isolation ON learning_budgets
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

GRANT SELECT, INSERT ON worker_releases TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON company_release_rollouts TO ledger_desk_app;
GRANT SELECT, INSERT, DELETE ON release_canary_observations TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON learning_budgets TO ledger_desk_app;
