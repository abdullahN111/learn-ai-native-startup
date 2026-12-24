-- Step 25: Weekly Cohort Activation & Retention Query (Neon Postgres)
-- Parameter $1 (TEXT[] | NULL): optional array of org_ids to scope the report (NULL = all orgs).
-- Definitions aligned with `venture/docs/metrics.md`:
--   - Cohort week: ISO Monday week of the shop's first recorded signup/usage activity (`companies.created_at` or first usage row).
--   - Activation: shop completed its first full monthly close handover with an ACCA decision
--     (`work_kind IN ('monthly_close_signoff', 'approve_or_reject_close')` AND `accepted_or_corrected IN ('accepted', 'corrected')`)
--     within 7 days of signup/first activity.
--   - Day 7 Retention: activated shop submitted >= 1 new expense/bank batch or review response between days 5 and 9 after activation.
--   - Day 30 Retention: activated shop initiated & completed a second consecutive monthly close cycle (days 25-35 after activation).

WITH scoped_companies AS (
  SELECT
    c.org_id,
    LEAST(c.created_at, COALESCE(MIN(u.created_at), c.created_at)) AS signup_at
  FROM companies c
  LEFT JOIN usage u ON u.org_id = c.org_id
  WHERE ($1::text[] IS NULL OR c.org_id = ANY($1::text[]))
  GROUP BY c.org_id, c.created_at
),
per_job AS (
  SELECT
    u.org_id,
    u.job_id,
    MIN(u.created_at) AS job_at,
    BOOL_OR(u.work_kind IN ('monthly_close_signoff', 'approve_or_reject_close')) AS is_acca_close_decision,
    BOOL_OR(u.work_kind IN ('record_expense', 'record_expense_receipt', 'record_expense_petty_edge', 'record_owner_answer', 'start_close', 'start_close_tieout')) AS is_active_submission,
    CASE
      WHEN BOOL_OR(u.accepted_or_corrected = 'corrected') THEN 'corrected'
      WHEN BOOL_OR(u.accepted_or_corrected = 'accepted') THEN 'accepted'
      WHEN BOOL_OR(u.accepted_or_corrected = 'pending') THEN 'pending'
      ELSE 'not_applicable'
    END AS job_outcome
  FROM usage u
  WHERE ($1::text[] IS NULL OR u.org_id = ANY($1::text[]))
  GROUP BY u.org_id, u.job_id
),
company_activation AS (
  SELECT
    sc.org_id,
    DATE_TRUNC('week', sc.signup_at)::DATE AS cohort_week,
    sc.signup_at,
    MIN(pj.job_at) FILTER (
      WHERE pj.is_acca_close_decision
        AND pj.job_outcome IN ('accepted', 'corrected')
        AND pj.job_at <= sc.signup_at + INTERVAL '7 days'
    ) AS activated_at
  FROM scoped_companies sc
  LEFT JOIN per_job pj ON pj.org_id = sc.org_id
  GROUP BY sc.org_id, sc.signup_at
),
company_retention AS (
  SELECT
    ca.org_id,
    ca.cohort_week,
    ca.activated_at IS NOT NULL AS is_activated,
    EXISTS (
      SELECT 1
      FROM per_job pj
      WHERE pj.org_id = ca.org_id
        AND ca.activated_at IS NOT NULL
        AND pj.is_active_submission
        AND pj.job_at >= ca.activated_at + INTERVAL '5 days'
        AND pj.job_at <= ca.activated_at + INTERVAL '9 days'
    ) AS retained_d7,
    EXISTS (
      SELECT 1
      FROM per_job pj
      WHERE pj.org_id = ca.org_id
        AND ca.activated_at IS NOT NULL
        AND pj.is_acca_close_decision
        AND pj.job_outcome IN ('accepted', 'corrected')
        AND pj.job_at >= ca.activated_at + INTERVAL '25 days'
        AND pj.job_at <= ca.activated_at + INTERVAL '35 days'
    ) AS retained_d30
  FROM company_activation ca
)
SELECT
  TO_CHAR(cohort_week, 'YYYY-MM-DD') AS cohort_week,
  COUNT(*)::INTEGER AS onboarded_shops,
  COUNT(*) FILTER (WHERE is_activated)::INTEGER AS activated_shops,
  ROUND(
    CASE
      WHEN COUNT(*) = 0 THEN 0
      ELSE (COUNT(*) FILTER (WHERE is_activated)::NUMERIC / COUNT(*)::NUMERIC) * 100.0
    END,
    1
  ) AS activation_rate_pct,
  COUNT(*) FILTER (WHERE retained_d7)::INTEGER AS d7_retained_shops,
  ROUND(
    CASE
      WHEN COUNT(*) FILTER (WHERE is_activated) = 0 THEN 0
      ELSE (COUNT(*) FILTER (WHERE retained_d7)::NUMERIC / COUNT(*) FILTER (WHERE is_activated)::NUMERIC) * 100.0
    END,
    1
  ) AS d7_retention_pct,
  COUNT(*) FILTER (WHERE retained_d30)::INTEGER AS d30_retained_shops,
  ROUND(
    CASE
      WHEN COUNT(*) FILTER (WHERE is_activated) = 0 THEN 0
      ELSE (COUNT(*) FILTER (WHERE retained_d30)::NUMERIC / COUNT(*) FILTER (WHERE is_activated)::NUMERIC) * 100.0
    END,
    1
  ) AS d30_retention_pct
FROM company_retention
GROUP BY cohort_week
ORDER BY cohort_week ASC;
