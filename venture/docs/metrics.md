# Pre-Launch Measurement Framework & PMF Targets — Ledger Desk (`venture/docs/metrics.md`)

**Date Written:** `2026-12-24` *(written and committed standalone **before** any real user arrives or Step 25 instrumentation code is written)*  
**Status:** Locked Pre-Launch Baseline (Founder-Decided Before Launch; Step 27 PMF Verdict Anchor)  
**Product Scope:** Ledger Desk MVP Slice A — Cash-Basis Monthly Close Pack (delivered within 3 business days of month-end, NDA-bound ACCA `human:expert` sign-off) + `record_expense` + `ask_books` across Face 1 (Pi Durable Worker / WhatsApp / Web) and Face 2 (Stateless `/mcp` & MCP App `ui://`).  
**Related Docs:** [`idea-gate.md`](idea-gate.md) · [`first-price.md`](first-price.md) · [`pilot-terms.md`](pilot-terms.md) · [`sean-ellis-survey.md`](sean-ellis-survey.md) · [`decision-log.md`](decision-log.md)

> **Why this file is committed on its own before any user arrives:**  
> After launch, every number looks like good news if you want it to. Locking definitions, targets, and false positives on `2026-12-24`—with `0` active users and `PKR 0` collected—prevents moving the goalposts during Step 26 pilots and Step 27's PMF verdict.

---

## 1. The Four Core PMF Metrics (Founder Pre-Launch Targets)

| Metric | Exact Definition for Ledger Desk | Pre-Launch Target | What a False Positive Looks Like |
| --- | --- | --- | --- |
| **Activation** | A shop completes its **first full monthly close handover with an ACCA reviewer decision within 7 days of signup**. | **`70%+`** of onboarded shops *(report exact `k of n` alongside `%` during the 1–2 shop Founding Pilot)* | Logging a partial cash/Easypaisa diary or running a read-only `ask_books` query without a completed close handover (or signing up without ever handing over a full month of records). |
| **Day 7 Retention** | An activated shop submits at least **1 new expense/bank batch or review response between days 5 and 9** after activation. | **`60%+`** of activated shops *(report exact `k of n`)* | Automated system/Cron heartbeats, passive dashboard opens, or the founder nudging the owner on WhatsApp with no self-initiated entry. |
| **Day 30 Retention** | An activated shop **initiates and completes a second consecutive monthly close cycle (days 25–35)**. | **`50%+`** of activated shops by weekly cohort *(report exact `k of n`)* | Opening a signed approval link or logging in passively without initiating and completing the second monthly close. |
| **Revenue** | A **paid invoice settled** (bank transfer, Easypaisa, or Stripe) for a monthly close subscription (`PKR 3,500/close` Founding Pilot rate per [`pilot-terms.md`](pilot-terms.md)) after trial/pilot terms. | **First `1–2` paying shops** post-pilot (Step 26+, matching [`founders.md`](founders.md)'s 1–2 concurrent shop cap and Step 15 Trigger 3) | Free Month-1 Diagnostic pilots, verbal *"looks great"* promises, or silence / not texting `"stop"` after a quote or Month-1 pack delivery. |
| **Referral** | An activated shop **introduces another independent 2–10 staff retail shop that starts onboarding**. | **`1` referral per `4–5` activated shops** *(evaluates once active shop count reaches 4–5+)* | Social likes, casual WhatsApp forwards, or sharing a link with zero onboarding/signup attempt. |

---

## 2. False Product-Market Fit Checklist (Playbook Trap Guardrails)

Before calling any Step 26–27 result "product-market fit," every signal must pass the four playbook false-positive checks:

1. **Sign-ups without activation:** Multiple shops creating accounts, linking WhatsApp, or running read-only `ask_books` tests without completing a full continuous monthly statement handover and close cycle.
2. **Activation without retention:** A shop enjoying a free Month-1 Diagnostic Close Pack (`PKR 0`) and never coming back for Month 2 (`days 25–35`) or submitting any new entries unprompted.
3. **Revenue from a friend / courtesy payment:** Because 100% of our Steps 12–15 contacts came from our warm network ([`idea-gate.md`](idea-gate.md)), a one-off `PKR 3,500` payment made out of personal courtesy—or revenue earned at negative Contribution I (`> 35 min` ACCA review / `> PKR 1,200` reviewer fee / `> 45 min` founder prep per Step 15 Trigger 4)—must be flagged honestly, not counted as repeatable PMF.
4. **Praise without use:** Polite WhatsApp compliments (*"good idea"*, *"very useful"*), clicking a link once, or non-committal shares that never convert into a complete record handover, a second close, or settled cash.

---

## 3. Operational, Quality & Unit-Economics Metrics (Measured Every Job)

In addition to the four customer PMF metrics above, every job across the Pi Durable worker, `MonthlyCloseWorkflow`, and stateless `/mcp` server records Forced-RLS `usage` rows joined by one `correlation_id`:

| Operational Metric | Formula / Source | Pre-Launch Guardrail (Linked to Step 13 & Step 15) |
| --- | --- | --- |
| **Verified Autonomy Rate** | `accepted_jobs / (accepted_jobs + corrected_jobs)` across jobs with a human decision (`pending` and read-only `not_applicable` queries excluded from denominator) | Establish synthetic dev baseline in Step 25; real baseline starts in Step 26. Target trend: climbing over releases without sacrificing KSoR accuracy. |
| **Cost per Job & per Close** | Sum of `cost_usd` / `cost_pkr` across all `usage` rows sharing a `job_id` / close cycle (AI tokens + marginal runtime) | Keep AI + runtime well below Step 13's `PKR 380.60/close` estimate (`PKR 284.00` AI + `PKR 96.60` runtime in [`first-price.md`](first-price.md)). |
| **Human Review Minutes** | `review_minutes` logged on ACCA sign-off / review rows | **`≤ 35 min` ACCA reviewer time** (`≤ PKR 1,200/close`) and **`≤ 45 min` founder intake prep** (`≤ 80 min` total; Step 15 Trigger 4). |
| **Sean Ellis Signal** | Share of respondents answering **"Very disappointed"** on [`sean-ellis-survey.md`](sean-ellis-survey.md) after their 2nd completed job | **`40%+` "very disappointed"** is the standard signal bar — always reported with exact **`k of n`** sample size as one signal among others. |

---

## 4. Reporting & Data Hygiene Rules

- **Synthetic vs. real separation:** Step 25's 50-job weekly report on Neon `dev` uses `org_synth_m25_*` synthetic shops and is permanently labeled **"Synthetic Dev Baseline — Not Real Pilot Data."** Real pilot metrics start cleanly in Step 26.
- **Small-sample honesty:** With `1–2` concurrent Founding Pilot shops, percentages swing wildly (`1/2 = 50%`, `2/2 = 100%`). Every weekly report and Step 27 gate table must report **exact numerators and denominators (`k / n`)** beside every percentage.
- **Zero PII in telemetry or Git:** `usage` rows and correlation-ID logs record only IDs, work kinds, models, token counts, costs, review minutes, and outcome enums—never receipt text, supplier names, phone numbers, or customer book amounts.
