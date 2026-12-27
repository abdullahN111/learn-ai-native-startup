-- Step 32: Search by Meaning — pgvector, Tenant-Scoped `documents` & `passages` (Forced RLS),
-- and Read-Only `knowledge_passages` for `ksor build`-Admitted Rules.
-- 100% additive migration (preserves 001-010 tables and triggers untouched).
-- Safe to run repeatedly (idempotent).

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Tenant-scoped uploaded shop documents (expense policies, accountant past rulings)
CREATE TABLE IF NOT EXISTS documents (
  document_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  doc_name TEXT NOT NULL CHECK (char_length(trim(doc_name)) BETWEEN 1 AND 256),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 256),
  content_sha256 TEXT NOT NULL CHECK (char_length(content_sha256) = 64),
  uploaded_by TEXT NOT NULL CHECK (char_length(trim(uploaded_by)) BETWEEN 1 AND 128),
  privacy_flow_id TEXT NOT NULL DEFAULT 'FLOW-13' CHECK (privacy_flow_id = 'FLOW-13'),
  privacy_masked_count INTEGER NOT NULL DEFAULT 0 CHECK (privacy_masked_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, doc_name)
);

CREATE INDEX IF NOT EXISTS idx_documents_org_doc
  ON documents(org_id, doc_name);

-- 2. Tenant-scoped passages with 1,024-dimension bge-m3 embeddings + Postgres full-text search
CREATE TABLE IF NOT EXISTS passages (
  passage_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(document_id) ON DELETE CASCADE,
  doc_name TEXT NOT NULL CHECK (char_length(trim(doc_name)) BETWEEN 1 AND 256),
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  start_line INTEGER NOT NULL CHECK (start_line >= 1),
  end_line INTEGER NOT NULL CHECK (end_line >= start_line),
  heading TEXT NOT NULL DEFAULT '',
  passage_text TEXT NOT NULL CHECK (char_length(trim(passage_text)) >= 1),
  content_sha256 TEXT NOT NULL CHECK (char_length(content_sha256) = 64),
  embedding vector(1024) NOT NULL,
  search_tsv tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(heading, '') || ' ' || passage_text)
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_passages_org_doc
  ON passages(org_id, document_id);

CREATE INDEX IF NOT EXISTS idx_passages_org_name
  ON passages(org_id, doc_name);

CREATE INDEX IF NOT EXISTS idx_passages_search_tsv
  ON passages USING GIN (search_tsv);

CREATE INDEX IF NOT EXISTS idx_passages_embedding_hnsw
  ON passages USING hnsw (embedding vector_cosine_ops);

-- Forced Row-Level Security on both tenant tables (`NOBYPASSRLS` role `ledger_desk_app`)
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON documents;
CREATE POLICY tenant_isolation ON documents
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

ALTER TABLE passages ENABLE ROW LEVEL SECURITY;
ALTER TABLE passages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON passages;
CREATE POLICY tenant_isolation ON passages
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO ledger_desk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON passages TO ledger_desk_app;

-- 3. Shared read-only KSoR knowledge passages (admitted rules ONLY; no tool can write)
CREATE TABLE IF NOT EXISTS knowledge_passages (
  knowledge_passage_id TEXT PRIMARY KEY,
  doc_path TEXT NOT NULL CHECK (char_length(trim(doc_path)) BETWEEN 1 AND 256),
  doc_sha256 TEXT NOT NULL CHECK (char_length(doc_sha256) = 64),
  ksor_build_id TEXT NOT NULL CHECK (char_length(trim(ksor_build_id)) BETWEEN 1 AND 128),
  rule_number INTEGER NOT NULL CHECK (rule_number >= 1),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 256),
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  start_line INTEGER NOT NULL CHECK (start_line >= 1),
  end_line INTEGER NOT NULL CHECK (end_line >= start_line),
  passage_text TEXT NOT NULL CHECK (char_length(trim(passage_text)) >= 1),
  embedding vector(1024) NOT NULL,
  search_tsv tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || passage_text)
  ) STORED,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (doc_path, doc_sha256, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_passages_doc
  ON knowledge_passages(doc_path, doc_sha256);

CREATE INDEX IF NOT EXISTS idx_knowledge_passages_tsv
  ON knowledge_passages USING GIN (search_tsv);

CREATE INDEX IF NOT EXISTS idx_knowledge_passages_embedding_hnsw
  ON knowledge_passages USING hnsw (embedding vector_cosine_ops);

-- Strictly READ-ONLY for the application / Worker / MCP tool role (`ledger_desk_app`)
REVOKE ALL ON knowledge_passages FROM ledger_desk_app;
GRANT SELECT ON knowledge_passages TO ledger_desk_app;
