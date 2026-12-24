# Step 25: Measure Before Launch — Notes

**Done when:** Step 25 is done when `venture/docs/metrics.md` is committed alone with pre-launch targets dated 2026-12-24, `sean-ellis-survey.md` and `decision-log.md` are updated, every job across worker, Workflow, and MCP emits one `correlation_id` and Forced-RLS `usage` rows on Neon `dev`, cross-tenant isolation tests pass, and the weekly report runs cleanly on 50 synthetic jobs at $0.00 cost.

---

## Standing Constraints & Infra Boundary
- **Local + Neon `dev` only:** `wrangler dev`, Vitest Cloudflare Workers pool, and existing free-tier Neon `dev` branch (`$0.00` cost, zero live LLM calls, Step 15 deploy freeze active).
- **Clean handoff verified:** `main` clean at `d35559d`, `step-24-done` verified locally and on `origin` at `adf6ac0`, `.dev.vars` untracked (`git ls-files` empty), zero academy-owned files modified, zero PII / real `PILOT-01` data in Git.

---

## Phase 1 — Pre-Launch Docs & Architecture Decisions (Before Any Code or Migration)

### Deliverables Drafted
- [`venture/docs/metrics.md`](../venture/docs/metrics.md) — Dated `2026-12-24` with founder-set pre-launch definitions, targets, and false positives for Activation, Day 7 Retention, Day 30 Retention, Revenue, and Referral *(to be committed standalone before writing failing-first tests or migration `006`)*.
- [`venture/docs/sean-ellis-survey.md`](../venture/docs/sean-ellis-survey.md) — Main Sean Ellis question + 2 follow-ups, trigger after 2nd completed job, anonymous storage design (`response_id`, `cohort_week`, `completed_jobs_count`, zero PII; no `pmf_survey_responses` table in migration `006`).
- [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) — Logged Step 25 founder decision on pre-launch PMF targets and Decisions 2–7.

### Locked Technical Decisions (Decisions 2–7 — Founder-Confirmed `2026-12-24`)
2. **Dual-store parity:** Clean `src/usage/` port with `NativeNeonUsageAdapter` (Neon migration `006_step25_usage.sql`, Forced RLS, `ledger_desk_app`) + `DoSqliteUsageAdapter` (Workers tests / `OrgProcessStoreDO`), plus tenant-scoped `GET /api/v1/usage` (`owner` and `reviewer` only).
3. **Granularity (`Option A`):** `1` row per `model_call` + `1` deterministic row (`model = 'deterministic-code'`, `tokens_in = 0`, `tokens_out = 0`, `call_kind = 'deterministic_step'`) for pure-code Workflow/approval steps, all sharing `(org_id, job_id, correlation_id)`. Weekly report counts distinct `job_id`s and sums cost per `job_id`.
4. **Verified autonomy states (`accepted_or_corrected`):** `'accepted'`, `'corrected'`, `'pending'`, and `'not_applicable'` (for read-only `ask_books` queries so they never inflate the verified autonomy rate denominator).
5. **Correlation ID policy:** Always generate `corr_<id>` at the Worker boundary (accept incoming `x-correlation-id` only if strictly matching `[a-zA-Z0-9_-]{8,64}` for trace joining, never for auth/tenant identity), echo `x-correlation-id` on HTTP/MCP responses, and propagate through `PiLedgerWorker`, `MonthlyCloseWorkflow`, `OrgProcessStoreDO`, `EVENTS_QUEUE`, and metadata-only structured logs.
6. **50 synthetic jobs dataset:** Seed/run 50 synthetic jobs across 4–5 `org_synth_m25_*` shops and 4–5 weekly cohorts on Neon `dev`, clearly labeled as a **Synthetic Dev Baseline**.
7. **Sean Ellis survey storage:** Document anonymous design in `sean-ellis-survey.md` only for Step 25 (no `pmf_survey_responses` table in migration `006`).

---

## Co-Founder & Domain-Expert Challenge on My Initial Metrics (Recorded Before Launch)

*(Per Step 25 prompt 2 & `AGENTS.md`: my targets in `venture/docs/metrics.md` stay exactly as I decided them; my AI co-founder and domain expert challenged the following weak spots so I can decide whether to tighten any wording before committing `metrics.md` or watch for them at Step 27.)*

1. **Activation (`70%+` completing first full monthly close handover with an ACCA decision within 7 days of signup):**
   - *Domain-expert challenge:* An "ACCA reviewer **decision**" technically includes a **rejection** (`Needs Revision`). A rejected close has not delivered a verified Close Pack yet — watch that we only count a **signed, approved Close Pack** (or distinguish *handover complete* from *pack released*) so a bounced close never inflates activation.
   - *Co-founder challenge:* Starting the 7-day clock at *signup* can penalize a shop that signs up on the 15th of the month and waits for month-end statements (vs. 7 days from complete statement handover, per Step 15 Trigger 2). Also, at 1–2 concurrent Founding Pilot shops, `70%+` is binary (`1/2 = 50%` fails; `2/2 = 100%` passes) — always show `k of n`.
2. **Day 7 Retention (`60%+` submitting ≥ 1 new expense/bank batch or review response in days 5–9):**
   - *Co-founder challenge:* For a **monthly** close product, days 5–9 can create both a **false negative** (a healthy shop that dumps everything once at month-end) and a **false positive** (sending one low-effort `PKR 200` WhatsApp tea receipt in week 1 and still churning before Month 2). Treat Day 7 as an engagement leading indicator, never a substitute for Month-2 close retention.
3. **Day 30 Retention (`50%+` initiating & completing a 2nd consecutive monthly close in days 25–35):**
   - *Co-founder & domain-expert challenge:* `50%` monthly retention implies **50% monthly churn** (average lifetime = 2 months), which barely recovers a free Month-1 Diagnostic (`~PKR 1,214` direct cost) + founder onboarding time. More importantly, because Month 1 is **free** and Month 2 is the first **paid** close (`PKR 3,500`), Month 2 only proves real stickiness if it is **completed AND paid** — a free second close would be a false positive. Acceptable as a small-`n` pilot floor, too low for steady-state bookkeeping PMF (where accountants typically expect `80%+`).
4. **Revenue (`1–2` paying shops with settled invoice post-pilot):**
   - *Co-founder challenge:* Settled cash ≠ silence is sharp and honors Step 15 Trigger 3. Two hidden false positives to watch in Step 27: (a) **warm-network courtesy payment** (100% of Steps 12–15 contacts were warm network — a supportive friend paying once is not market pull), and (b) **negative-margin revenue** (collecting `PKR 3,500` while ACCA review blows past `35 min` / `PKR 1,200` or founder prep exceeds `45 min`, failing Step 15 Trigger 4).
5. **Referral (`1` referral per `4–5` activated shops that starts onboarding):**
   - *Co-founder challenge:* Capped at `1–2` concurrent Founding Pilot shops (`founders.md`), a `1-per-4–5` ratio cannot even be measured until we expand capacity with a backup ACCA reviewer. Also, *"starts onboarding"* without submitting a full month of records can hide polite warm intros — tracking whether the referred shop actually **activates** closes that loophole.

---

## Phase 2 — Implementation, Tests & Synthetic 50-Job Weekly Report
*(Pending — starts only after `venture/docs/metrics.md` is committed standalone and Phase 2 is approved.)*

### Synthetic Dev Baseline (50 Made-Up Jobs on Neon `dev`)
- **Status:** *Pending Phase 2 execution (will be recorded strictly separately from Step 26 real pilot data).*

---

## Co-Founder Talk-Through: Pre-Data Pilot Predictions (Step 25 Prompt 6)
- **Status:** *Pending — to be completed before seeing any real Step 26 data.*

---

## Dr. Gilsdorf Review Rounds
- **Status:** *Pending Phase 2 completion.*

---

## What I Would Do Differently
- *Pending step completion.*

---

## Practice Questions (Unassisted)
- **Score:** *Pending — will answer all 10 questions solo without AI before opening `<details>`.*
- **Domains of misses:** *Pending.*

---

## Reflection
- **Learned:** *Pending.*
- **Hard:** *Pending.*
- **Next on my own:** *Pending.*

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-25-measure-before-launch/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] `metrics.md` defines activation, retention, revenue and referral, with targets and false positives, committed before any user
- [ ] Usage rows with one correlation ID per job, from the worker, the Workflow and the MCP server
- [ ] The weekly report runs and shows the share of jobs accepted without correction
- [ ] The Sean Ellis survey is ready, with answers stored without personal details
- [ ] Tenant isolation: usage rows are under forced row-level security, and a test proves a company reads only its own
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-25-done` and pushed
