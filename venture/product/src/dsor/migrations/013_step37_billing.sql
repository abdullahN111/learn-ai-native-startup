-- Step 37: Get Paid — Metered Billing, Disputes, Append-Only Credits & Forced RLS
-- 100% additive migration (preserves 001-012 tables, RLS policies, and triggers untouched).
-- Enforces at the Postgres engine layer:
--   1. `billing_accounts` (1 row per org, Forced RLS under `ledger_desk_app`, plan limits,
--      `active` / `past_due` / `suspended` / `unpaid` status, Option C split release flags,
--      and anti-ghost-shop rolling 30d interactive call / open unclosed month counters).
--   2. `billing_meter_events` (Forced RLS, `UNIQUE (org_id, idempotency_key)` guaranteeing
--      a repeated usage report is NEVER charged twice, linked to `usage.job_id` without ever
--      mutating or deleting `usage` rows).
--   3. `billing_disputes` (Forced RLS, dispute lifecycle bound to `billing_meter_events`).
--   4. `billing_credits` (Forced RLS, **APPEND-ONLY** via `BEFORE UPDATE/DELETE` immutability
--      triggers `BILLING-CREDIT-APPEND-01`, `UNIQUE (org_id, idempotency_key)`).
-- Safe to run repeatedly (idempotent).

-- ============================================================================
-- 1. Per-Company Billing Accounts (`billing_accounts`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS billing_accounts (
  org_id TEXT PRIMARY KEY REFERENCES companies(org_id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL DEFAULT 'starter_clean_close' CHECK (
    plan_code IN (
      'founding_pilot_m1',
      'starter_clean_close',
      'growth_multi_account',
      'custom_multi_branch',
      'practice_wholesale'
    )
  ),
  billing_status TEXT NOT NULL DEFAULT 'active' CHECK (
    billing_status IN ('active', 'past_due', 'suspended', 'unpaid')
  ),
  payment_rail TEXT NOT NULL DEFAULT 'manual_bank_raast' CHECK (
    payment_rail IN ('stripe_card', 'manual_bank_raast', 'manual_easypaisa')
  ),
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT,
  has_payment_method_on_file BOOLEAN NOT NULL DEFAULT FALSE,
  repeat_net7_release_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  cleared_invoices_on_time INTEGER NOT NULL DEFAULT 0 CHECK (cleared_invoices_on_time >= 0),
  open_invoice_id TEXT,
  open_invoice_issued_at TIMESTAMPTZ,
  open_invoice_due_at TIMESTAMPTZ,
  open_invoice_amount_pkr INTEGER NOT NULL DEFAULT 0 CHECK (open_invoice_amount_pkr >= 0),
  max_monthly_transactions INTEGER NOT NULL DEFAULT 150 CHECK (max_monthly_transactions > 0),
  max_accounts INTEGER NOT NULL DEFAULT 1 CHECK (max_accounts > 0),
  unpaid_interactive_calls_30d INTEGER NOT NULL DEFAULT 0 CHECK (unpaid_interactive_calls_30d >= 0),
  open_unclosed_months INTEGER NOT NULL DEFAULT 0 CHECK (open_unclosed_months >= 0),
  open_dispute_opened_at TIMESTAMPTZ,
  dispute_pause_used_invoice_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE billing_accounts
  ADD COLUMN IF NOT EXISTS open_dispute_opened_at TIMESTAMPTZ;

ALTER TABLE billing_accounts
  ADD COLUMN IF NOT EXISTS dispute_pause_used_invoice_id TEXT;

CREATE INDEX IF NOT EXISTS idx_billing_accounts_status
  ON billing_accounts(billing_status, updated_at DESC);

-- ============================================================================
-- 2. Metered Accepted-Result Events (`billing_meter_events`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS billing_meter_events (
  meter_event_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL CHECK (char_length(trim(idempotency_key)) BETWEEN 4 AND 160),
  close_month TEXT NOT NULL CHECK (close_month ~ '^\d{4}-\d{2}$'),
  usage_job_id TEXT NOT NULL CHECK (char_length(trim(usage_job_id)) BETWEEN 1 AND 160),
  approval_id TEXT NOT NULL CHECK (char_length(trim(approval_id)) BETWEEN 1 AND 160),
  plan_code TEXT NOT NULL CHECK (
    plan_code IN (
      'founding_pilot_m1',
      'starter_clean_close',
      'growth_multi_account',
      'custom_multi_branch',
      'practice_wholesale'
    )
  ),
  event_name TEXT NOT NULL DEFAULT 'ledger_desk.accepted_monthly_close',
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity = 1),
  unit_amount_pkr INTEGER NOT NULL CHECK (unit_amount_pkr >= 0),
  currency TEXT NOT NULL DEFAULT 'PKR' CHECK (currency IN ('PKR', 'USD', 'AED', 'GBP')),
  status TEXT NOT NULL DEFAULT 'metered' CHECK (
    status IN ('metered', 'invoiced', 'paid', 'disputed', 'credited')
  ),
  provider_event_id TEXT,
  provider_invoice_id TEXT,
  pdf_release_state TEXT NOT NULL DEFAULT 'held_pending_payment' CHECK (
    pdf_release_state IN ('released', 'held_pending_payment')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_billing_meter_events_org_month
  ON billing_meter_events(org_id, close_month DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_billing_meter_events_org_invoice
  ON billing_meter_events(org_id, provider_invoice_id);

-- ============================================================================
-- 3. Customer Billing Disputes (`billing_disputes`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS billing_disputes (
  dispute_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  meter_event_id TEXT NOT NULL REFERENCES billing_meter_events(meter_event_id) ON DELETE RESTRICT,
  opened_by_user_id TEXT NOT NULL CHECK (char_length(trim(opened_by_user_id)) BETWEEN 1 AND 128),
  reason TEXT NOT NULL CHECK (
    char_length(trim(reason)) BETWEEN 3 AND 1000
    AND reason !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    AND reason !~ '(\+92|0092|03)[0-9\-\s]{8,14}'
    AND reason !~ '\m[0-9]{5}-[0-9]{7}-[0-9]\M'
  ),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'upheld', 'denied')),
  resolution_note TEXT,
  resolved_by_user_id TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_billing_disputes_org_status
  ON billing_disputes(org_id, status, opened_at DESC);

-- Phase 3 Hardening: At most 1 dispute per (org_id, meter_event_id) — prevents repeat-dispute clock gaming
CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_disputes_one_per_event
  ON billing_disputes(org_id, meter_event_id);

-- ============================================================================
-- 4. Append-Only Billing Credits (`billing_credits`)
--    Immutability enforced by DB trigger (`BILLING-CREDIT-APPEND-01`).
-- ============================================================================

CREATE TABLE IF NOT EXISTS billing_credits (
  credit_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE,
  dispute_id TEXT NOT NULL REFERENCES billing_disputes(dispute_id) ON DELETE RESTRICT,
  meter_event_id TEXT NOT NULL REFERENCES billing_meter_events(meter_event_id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL CHECK (char_length(trim(idempotency_key)) BETWEEN 4 AND 160),
  amount_pkr INTEGER NOT NULL CHECK (amount_pkr > 0),
  currency TEXT NOT NULL DEFAULT 'PKR' CHECK (currency IN ('PKR', 'USD', 'AED', 'GBP')),
  provider_credit_note_id TEXT,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 500),
  issued_by_user_id TEXT NOT NULL CHECK (char_length(trim(issued_by_user_id)) BETWEEN 1 AND 128),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_billing_credits_org_issued
  ON billing_credits(org_id, issued_at DESC);

CREATE OR REPLACE FUNCTION prevent_billing_credit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'billing_credits is append-only (BILLING-CREDIT-APPEND-01): % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_billing_credits_no_update ON billing_credits;
CREATE TRIGGER trg_billing_credits_no_update
  BEFORE UPDATE ON billing_credits
  FOR EACH ROW EXECUTE FUNCTION prevent_billing_credit_mutation();

DROP TRIGGER IF EXISTS trg_billing_credits_no_delete ON billing_credits;
CREATE TRIGGER trg_billing_credits_no_delete
  BEFORE DELETE ON billing_credits
  FOR EACH ROW EXECUTE FUNCTION prevent_billing_credit_mutation();

-- ============================================================================
-- 5. Enable AND FORCE Row-Level Security + Least-Privilege Grants (`NOBYPASSRLS`)
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'billing_accounts',
    'billing_meter_events',
    'billing_disputes',
    'billing_credits'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (org_id = current_setting(''app.current_org_id'', true)) WITH CHECK (org_id = current_setting(''app.current_org_id'', true))',
      tbl
    );
  END LOOP;
END $$;

REVOKE ALL ON billing_accounts FROM ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON billing_accounts TO ledger_desk_app;

REVOKE ALL ON billing_meter_events FROM ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON billing_meter_events TO ledger_desk_app;

REVOKE ALL ON billing_disputes FROM ledger_desk_app;
GRANT SELECT, INSERT, UPDATE ON billing_disputes TO ledger_desk_app;

REVOKE ALL ON billing_credits FROM ledger_desk_app;
GRANT SELECT, INSERT ON billing_credits TO ledger_desk_app;
