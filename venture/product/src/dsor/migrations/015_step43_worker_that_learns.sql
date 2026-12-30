-- Step 43: The Worker That Learns — Additive Neon Postgres Migration 015.
-- Creates Forced-RLS `experience` (FLOW-15), `memory` (`pgvector` `vector(1024)` + HNSW, FLOW-14),
-- and `memory_candidates` (including `candidate_kind = 'ksor_draft'` for de-identified SSoR -> KSoR
-- draft proposals per Founder Decisions 1, 3, and 4).
-- 100% additive migration (preserves 001-014 tables, triggers, and policies untouched).
-- Safe to run repeatedly (idempotent).

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Per-finished-assignment experience records (FLOW-15 masked before write)
CREATE TABLE IF NOT EXISTS experience (
  experience_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  assignment_id TEXT NOT NULL CHECK (char_length(trim(assignment_id)) BETWEEN 1 AND 128),
  worker_name TEXT NOT NULL CHECK (char_length(trim(worker_name)) BETWEEN 1 AND 128),
  period_month TEXT NOT NULL CHECK (period_month ~ '^\d{4}-\d{2}$'),
  transaction_id TEXT NOT NULL CHECK (char_length(trim(transaction_id)) BETWEEN 1 AND 128),
  topic TEXT NOT NULL CHECK (char_length(trim(topic)) BETWEEN 1 AND 160),
  correlation_id TEXT NOT NULL CHECK (char_length(trim(correlation_id)) BETWEEN 8 AND 64),
  input_summary TEXT NOT NULL CHECK (char_length(trim(input_summary)) >= 1),
  worker_output TEXT NOT NULL CHECK (char_length(trim(worker_output)) >= 1),
  outcome_status TEXT NOT NULL CHECK (outcome_status IN ('accepted', 'corrected')),
  human_correction TEXT,
  evidence_source TEXT NOT NULL CHECK (
    evidence_source IN (
      'owner_suspense_answer',
      'acca_review_correction',
      'human_verified_acceptance',
      'customer_document',
      'supplier_text',
      'receipt_ocr',
      'unverified_chat',
      'model_self_score'
    )
  ),
  cost_pkr NUMERIC(12, 4) NOT NULL DEFAULT 0 CHECK (cost_pkr >= 0),
  privacy_flow_id TEXT NOT NULL DEFAULT 'FLOW-15' CHECK (privacy_flow_id = 'FLOW-15'),
  privacy_masked_count INTEGER NOT NULL DEFAULT 0 CHECK (privacy_masked_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, assignment_id)
);

CREATE INDEX IF NOT EXISTS idx_experience_org_created
  ON experience(org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_experience_org_topic
  ON experience(org_id, topic);

-- 2. Approved company-scoped worker memory with pgvector(1024) + provenance + scope + version
--    Automated `shared` promotion is blocked at the schema boundary (`scope = 'company'`);
--    cross-company procedures flow exclusively through `ksor_draft` + human:expert sign-off.
CREATE TABLE IF NOT EXISTS memory (
  memory_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  lesson_key TEXT NOT NULL CHECK (char_length(trim(lesson_key)) BETWEEN 1 AND 160),
  lesson_text TEXT NOT NULL CHECK (char_length(trim(lesson_text)) >= 1),
  embedding vector(1024) NOT NULL,
  scope TEXT NOT NULL DEFAULT 'company' CHECK (scope = 'company'),
  provenance_experience_ids TEXT[] NOT NULL CHECK (array_length(provenance_experience_ids, 1) >= 1),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  privacy_flow_id TEXT NOT NULL DEFAULT 'FLOW-14' CHECK (privacy_flow_id = 'FLOW-14'),
  privacy_masked_count INTEGER NOT NULL DEFAULT 0 CHECK (privacy_masked_count >= 0),
  approved_by_gate_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, lesson_key, version)
);

CREATE INDEX IF NOT EXISTS idx_memory_org_status
  ON memory(org_id, status);

CREATE INDEX IF NOT EXISTS idx_memory_embedding_hnsw
  ON memory USING hnsw (embedding vector_cosine_ops);

-- 3. Candidate lessons & KSoR draft proposals written by DreamWorkflow (never writes `memory`)
CREATE TABLE IF NOT EXISTS memory_candidates (
  candidate_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  candidate_kind TEXT NOT NULL DEFAULT 'company_lesson' CHECK (
    candidate_kind IN ('company_lesson', 'ksor_draft')
  ),
  iso_week TEXT NOT NULL CHECK (iso_week ~ '^\d{4}-W\d{2}$'),
  topic TEXT NOT NULL CHECK (char_length(trim(topic)) BETWEEN 1 AND 160),
  proposed_lesson_text TEXT NOT NULL CHECK (char_length(trim(proposed_lesson_text)) >= 1),
  scope TEXT NOT NULL DEFAULT 'company' CHECK (scope IN ('company', 'ksor_draft')),
  proposer_model TEXT NOT NULL CHECK (char_length(trim(proposer_model)) BETWEEN 1 AND 128),
  provenance_experience_ids TEXT[] NOT NULL DEFAULT '{}',
  source_matter_ids TEXT[] NOT NULL DEFAULT '{}',
  distinct_transaction_count INTEGER NOT NULL DEFAULT 0 CHECK (distinct_transaction_count >= 0),
  evidence_sources TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending_gate' CHECK (
    status IN ('pending_gate', 'rejected_pre_gate', 'gate_passed', 'gate_failed', 'draft')
  ),
  rejection_code TEXT,
  gate_judge_model TEXT,
  gate_result_json JSONB,
  ksor_draft_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memory_candidates_org_week
  ON memory_candidates(org_id, iso_week);

CREATE INDEX IF NOT EXISTS idx_memory_candidates_org_kind
  ON memory_candidates(org_id, candidate_kind);

-- Forced Row-Level Security on all three Step 43 tenant tables (`NOBYPASSRLS` role `ledger_desk_app`)
ALTER TABLE experience ENABLE ROW LEVEL SECURITY;
ALTER TABLE experience FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON experience;
CREATE POLICY tenant_isolation ON experience
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE memory FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON memory;
CREATE POLICY tenant_isolation ON memory
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE memory_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE memory_candidates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON memory_candidates;
CREATE POLICY tenant_isolation ON memory_candidates
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

GRANT SELECT, INSERT, DELETE ON experience TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON memory TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON memory_candidates TO ledger_desk_app;
