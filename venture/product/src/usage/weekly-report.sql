-- Step 25: Weekly Executive Usage & Verified Autonomy Summary Query (Neon Postgres)
-- Parameter $1 (TEXT[] | NULL): optional array of org_ids to scope the report (NULL = all orgs).
-- Option A safe aggregation:
--   - Groups by (org_id, job_id) first so a single job emitting both `model_call` and
--     `deterministic_step` rows is counted ONCE as 1 job with its summed total cost.
--   - Computes Verified Autonomy Rate strictly over finalized human-decided jobs
--     (`accepted` / (`accepted` + `corrected`)), excluding `pending` and read-only `not_applicable`.

WITH per_job AS (
  SELECT
    u.org_id,
    u.job_id,
    MIN(u.created_at) AS started_at,
    SUM(u.tokens_in) AS total_tokens_in,
    SUM(u.tokens_out) AS total_tokens_out,
    SUM(u.cost_usd) AS job_cost_usd,
    SUM(u.cost_pkr) AS job_cost_pkr,
    MAX(u.review_minutes) AS job_review_minutes,
    -- Priority order per job if multiple rows exist: corrected > accepted > pending > not_applicable
    CASE
      WHEN BOOL_OR(u.accepted_or_corrected = 'corrected') THEN 'corrected'
      WHEN BOOL_OR(u.accepted_or_corrected = 'accepted') THEN 'accepted'
      WHEN BOOL_OR(u.accepted_or_corrected = 'pending') THEN 'pending'
      ELSE 'not_applicable'
    END AS job_outcome
  FROM usage u
  WHERE ($1::text[] IS NULL OR u.org_id = ANY($1::text[]))
  GROUP BY u.org_id, u.job_id
)
SELECT
  COUNT(DISTINCT org_id)::INTEGER AS active_companies,
  COUNT(*)::INTEGER AS total_jobs,
  COUNT(*) FILTER (WHERE job_outcome = 'accepted')::INTEGER AS accepted_jobs,
  COUNT(*) FILTER (WHERE job_outcome = 'corrected')::INTEGER AS corrected_jobs,
  COUNT(*) FILTER (WHERE job_outcome = 'pending')::INTEGER AS pending_jobs,
  COUNT(*) FILTER (WHERE job_outcome = 'not_applicable')::INTEGER AS not_applicable_jobs,
  CASE
    WHEN COUNT(*) FILTER (WHERE job_outcome IN ('accepted', 'corrected')) = 0 THEN NULL
    ELSE ROUND(
      (
        COUNT(*) FILTER (WHERE job_outcome = 'accepted')::NUMERIC
        / COUNT(*) FILTER (WHERE job_outcome IN ('accepted', 'corrected'))::NUMERIC
      ) * 100.0,
      2
    )
  END AS verified_autonomy_rate_pct,
  ROUND(COALESCE(AVG(job_cost_usd), 0), 6) AS avg_cost_usd_per_job,
  ROUND(COALESCE(AVG(job_cost_pkr), 0), 4) AS avg_cost_pkr_per_job,
  ROUND(COALESCE(SUM(job_cost_pkr), 0), 4) AS total_cost_pkr,
  ROUND(AVG(job_review_minutes) FILTER (WHERE job_review_minutes IS NOT NULL), 2) AS avg_review_minutes
FROM per_job;
