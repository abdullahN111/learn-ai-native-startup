-- Step 26: Zero-PII Structured Feedback Intake & Native-First Chart of Accounts Schema
-- Enforces Forced Row-Level Security (NOBYPASSRLS app role `ledger_desk_app`) on both
-- `feedback_items` (append-only, zero PII columns + DB-level PII CHECK guards) and
-- `chart_of_accounts` (governed DSoR import target for Native-First pilot shops).
-- Safe to run repeatedly (idempotent). Stores ZERO names, emails, phones, or contact details.

CREATE TABLE IF NOT EXISTS feedback_items (
  feedback_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('bug', 'request', 'praise', 'confusion')),
  correlation_id TEXT CHECK (
    correlation_id IS NULL OR correlation_id ~ '^[a-zA-Z0-9_-]{8,64}$'
  ),
  description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 3 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT feedback_no_email CHECK (
    description !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
  ),
  CONSTRAINT feedback_no_phone CHECK (
    description !~ '(\+92[\s.-]?[0-9]{2,3}[\s.-]?[0-9]{7}|03[0-9]{2}[\s.-]?[0-9]{7}|\+[0-9]{1,3}[\s.-]?[0-9]{3}[\s.-]?[0-9]{3,4}[\s.-]?[0-9]{3,4}|\b[0-9]{3}[-.\s][0-9]{3}[-.\s][0-9]{4}\b)'
  ),
  CONSTRAINT feedback_no_cnic CHECK (
    description !~ '\b[0-9]{5}-[0-9]{7}-[0-9]\b'
  )
);

CREATE INDEX IF NOT EXISTS idx_feedback_items_org_created
  ON feedback_items(org_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_items_org_corr
  ON feedback_items(org_id, correlation_id);

CREATE TABLE IF NOT EXISTS chart_of_accounts (
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  account_code TEXT NOT NULL CHECK (char_length(trim(account_code)) BETWEEN 1 AND 32),
  account_name TEXT NOT NULL CHECK (char_length(trim(account_name)) BETWEEN 1 AND 120),
  category TEXT NOT NULL CHECK (
    category IN (
      'online_transfer',
      'local_delivery_cod',
      'counter_cash',
      'supplier_stock_packaging',
      'delivery_rider_fee',
      'shop_ops',
      'cash_wages',
      'staff_advances',
      'owner_drawing_personal',
      'own_account_raast_transfer',
      'suspense'
    )
  ),
  idempotency_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, account_code)
);

CREATE INDEX IF NOT EXISTS idx_chart_of_accounts_org_cat
  ON chart_of_accounts(org_id, category);

-- Enable AND FORCE Row-Level Security on both tables
ALTER TABLE feedback_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback_items FORCE ROW LEVEL SECURITY;

ALTER TABLE chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE chart_of_accounts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON feedback_items;
CREATE POLICY tenant_isolation ON feedback_items
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

DROP POLICY IF EXISTS tenant_isolation ON chart_of_accounts;
CREATE POLICY tenant_isolation ON chart_of_accounts
  USING (org_id = current_setting('app.current_org_id', true))
  WITH CHECK (org_id = current_setting('app.current_org_id', true));

-- Least-privilege grants for NOBYPASSRLS runtime role ledger_desk_app:
-- feedback_items is strictly append-only (SELECT + INSERT only; UPDATE & DELETE revoked).
GRANT SELECT, INSERT ON feedback_items TO ledger_desk_app;
REVOKE UPDATE, DELETE ON feedback_items FROM ledger_desk_app;

GRANT SELECT, INSERT, UPDATE ON chart_of_accounts TO ledger_desk_app;
REVOKE DELETE ON chart_of_accounts FROM ledger_desk_app;
