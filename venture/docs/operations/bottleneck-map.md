# Founder Bottleneck Map — Ledger Desk (`venture/docs/operations/bottleneck-map.md`)

**Step:** Step 46 — The Company Runs on Workers  
**Last Updated:** `2026-12-31`  
**Inputs Audited:** [`founder-audit.md`](founder-audit.md) · [`cadence.md`](cadence.md) · [`bug-triage.md`](bug-triage.md) · [`founders.md`](../founders.md) · [`contract-of-success.md`](../contract-of-success.md) · [`decision-log.md`](../decision-log.md)  
**Privacy Rail:** Roles only — zero real names, emails, phones, or customer data.

---

## 1. Current Company Baseline (Honest Starting Point)

- **Team Structure Today:** Solo Founder (`12–16 hr/wk`, Technical / Product / Ops) + `1` Committed ACCA Domain Reviewer (`1–2 hr/wk`, `human:expert` accounting veto; **`0` backup ACCA** until Paid Shop #2 triggers Backup ACCA #2 recruitment per [`cadence.md`](cadence.md) §3).
- **What Already Runs Unattended (Built in Steps 18–45):**
  - Monday `08:00 PKT` Weekly Metrics Brief (`"0 3 * * 1"` Cron + [`src/operations/weekly-brief.ts`](../../product/src/operations/weekly-brief.ts)).
  - Daily `09:00 PKT` Platform Hygiene Cron (`"0 4 * * *"` — outbox crash recovery, Step 33 TTL retention purge, draft-only outreach batches, 1st-working-day close kick-off, monthly access review).
  - Sunday `06:00 PKT` Weekly Dreaming & Held-Out Evaluation Gate (`"0 1 * * 0"` `DreamWorkflow` + canary auto-rollback).
  - Automated `< 1 sec` fail-closed containment (`Forced RLS`, spoof `403`, per-company spend cap/lock, `api.memo()` / DSoR idempotency, `triageBugReport()` rules).
  - Blocking CI on protected `main` (`typecheck`, `ksor:check`, `npm audit --omit=dev`, contract + Workers suites, MCP & edge-case evals).
- **What Still Routes Through the Founder:** Everything below still waits on the founder's inbox, calendar, or manual approval. If the founder is completely unreachable for **five working days**, these items determine whether Ledger Desk keeps serving customers or freezes.

---

## 2. Complete Founder Bottleneck Inventory (Ranked by 1-Week Stall Cost)

| Rank | Workflow, Decision, or Approval Still Routing Through Founder | Frequency | What Stalls If Founder Is Unreachable for 5 Working Days | 1-Week Stall Cost & Blast Radius | Candidate for Internal Worker? |
| :-: | --- | --- | --- | --- | --- |
| **1** | **Customer Support Questions, Status Lookups & Incoming Bug/Exception Triage** *(answering docs/KSoR/close-status inquiries, classifying `Sev-0`..`Sev-3`, routing accounting vs. infra issues)* | **Daily** *(3–10 touches/wk per active pilot cohort)* | Shop owners wait up to 5 business days for simple how-to/KSoR/status answers; `Sev-1` close blockers sit unclassified; `Sev-2`/`Sev-3` noise buries urgent accounting escalations that should reach `acca_domain_reviewer` within `< 4h`. | **CRITICAL — Immediate SLA & Trust Loss.** Directly risks blowing the 3-business-day month-end close SLA ([`contract-of-success.md`](../contract-of-success.md) §3) and triggering Month-2 churn. | **YES — Hand Off First (#1: `internal-support-triage`)** |
| **2** | **Renewal Tracking, Pilot Month-1 → Month-2 Transitions & Contract-of-Success Reviews** *(checking 30-day renewal dates, verifying close SLA / `< 10` questions / `<= 35 min` ACCA cap, drafting renewal reminders & check-in packs)* | **Weekly / Monthly** *(every active pilot & renewing shop within 30 days of period end)* | Pilot Month-1 free diagnostic shops pass their 7-day post-pack payment window without a reminder or Contract-of-Success review; upcoming 30-day renewals silently lapse; SLA breaches (`> 35 min` ACCA or `>= 10` questions) go unnoticed until the shop cancels. | **HIGH — Direct Revenue & Retention Loss.** Per [`contract-of-success.md`](../contract-of-success.md) §4, cleared payment (never silence) confirms continuation — missed follow-up equals `PKR 3,500–5,000/mo` lost per shop plus unspotted churn risk. | **YES — Hand Off First (#2: `internal-renewal-tracker`)** |
| **3** | **`Sev-0` Incident Emergency Stop-Switch & Post-Incident Canary Resume** *(GlobalCoordinatorDO stop, secret rotation, PITR blast-radius assessment per [`runbook.md`](../../product/docs/runbook.md))* | **Rare / Ad-Hoc** *(0–1/yr target)* | Automated containment (`< 1 sec` Forced RLS / spoof `403` / spend caps) stops active damage, but formal global halt, secret rotation, and out-of-band tenant notice wait if no emergency paging channel exists. | **CRITICAL (Low Frequency).** High severity when triggered, but unsuitable for full AI autonomy; requires automated detection + `founder_emergency_only` (`< 30m` waking / `< 4h` overnight) escalation path. | **NO (Human Emergency Only — Escalation Target of Worker #1)** |
| **4** | **PR Diff Review, Protected `main` Merge, Tagging & Production Deploy Sign-Off** *(Git boundary in [`venture/CLAUDE.md`](../../CLAUDE.md) §1)* | **Weekly** *(1–2 PRs/wk)* | New feature releases and non-urgent `Sev-2` fixes pause for 5 days; live production closes continue uninterrupted on the already-deployed immutable worker release. | **LOW during a 5-day week away.** Planned feature freeze during absence is safe; mandatory human-in-the-loop rail stays Founder-only. | **NO (Permanent Human-in-the-Loop Rail)** |
| **5** | **Outreach Batch Approval & Partner/Discovery Calls** *(Step 41 `"0 4 * * *"` daily draft batches + live ACCA/shop conversations)* | **Weekly** *(1 batch/wk + 2–3 calls/wk)* | New outbound prospect drafts sit cleanly in `pending_approval` without sending unapproved messages; active paying shops are unaffected. | **LOW–MEDIUM.** Acquisition pauses for 5 days (acceptable during a week away); zero unapproved messages sent. | **NO (Approval Gate Stays Human; Drafting Already Automated)** |
| **6** | **Refunds, Pricing Concessions, Fee Waivers & Legal/Terms Sign-Off** *(custom discounts below `PKR 3,500` floor, billing disputes, data-deletion legal confirmation)* | **Monthly / Ad-Hoc** | Requests cannot be self-approved by an AI Worker; without an escalation delegate (`ops_backup_delegate`), customers hear nothing for 5 days. | **MEDIUM.** Must never be granted autonomously by AI, but must route within `< 24h` to `ops_backup_delegate` via signed escalation links so the customer gets a timely human response. | **NO (Delegate via Escalation Path of Workers #1 & #2)** |
| **7** | **KSoR Rule Admissions, Monthly Close Pack Sign-Off & Backup ACCA Capacity Gate** *(owned by `acca_domain_reviewer` `human:expert`, coordinated by Founder)* | **Weekly (Wed `18:00` PKT)** | ACCA Domain Reviewer already owns accounting judgment and signs packs directly via signed approval links; however, if an accounting support ticket or close-quality breach arrives and routes only to Founder, it misses Wednesday's batched window. | **HIGH if misrouted.** Direct worker escalation to `acca_domain_reviewer` (`< 4h` SLA) removes the founder as middleman while preserving the strict `human:expert` veto. | **NO (Stays `human:expert`; Workers Escalate Directly)** |
| **8** | **Stage-Gate Verdicts, Strategy & Pricing Floor Changes** *(`idea-gate.md`, `pmf-verdict.md`, `launch-gate.md`, PPP pivot triggers in `moat.md`)* | **Quarterly / Per Gate** | Zero operational impact during a 5-day absence. | **NONE (5-day window).** Strategic founder judgment never belongs in an autonomous worker. | **NO (Permanent Founder-Only)** |

---

## 3. Why Support Triage & Renewal Tracking Go First (Founder Decision #1)

Logged in [`venture/docs/decision-log.md`](../decision-log.md) (`2026-12-31`, `Who Decided: Me`):

1. **Rank #1 (`internal-support-triage`):** High frequency, clear written rules ([`bug-triage.md`](bug-triage.md) + admitted KSoR Rules 01–20 + product docs), and the single largest source of avoidable inbox interruptions. Handing routine doc/KSoR/status answers and `Sev-2`/`Sev-3` bug classification to a contract-bound internal worker — while escalating `Sev-0`/`Sev-1`, billing/refunds, and unapproved accounting advice to the right human role with hard SLAs — removes the founder from daily triage without giving AI unchecked authority.
2. **Rank #2 (`internal-renewal-tracker`):** Directly protects Month-1 → Month-2 pilot conversion and recurring revenue under [`contract-of-success.md`](../contract-of-success.md). Tracking 30-day renewal windows, checking Contract-of-Success metrics (`< 10` questions, `<= 35 min` ACCA review, on-time delivery), and drafting replay-safe renewal reminders + review packs runs deterministically on Ledger Desk's platform while escalating pricing concessions, SLA breaches, and churn signals to named human roles.
3. **Why Not Other Candidates First:** `Sev-0` incident halts, Git merges/deploys, pricing concessions, and KSoR/Close Pack approvals are **high-stakes human accountability gates** — they are governed via explicit **escalation paths** from Workers #1 and #2 rather than automated away.

---

## 4. Remaining Human-Only Coverage Needed During a 5-Day Absence

To prevent escalations from bouncing back into an unreachable founder's inbox, every escalation from the two internal workers routes strictly by **role** (zero PII in code or Git) with explicit SLAs enforced through `src/approvals/signed-links.ts`:

| Named Escalation Role | Handles During Founder Absence | Response SLA | Fail-Closed Rule If Missed |
| --- | --- | :-: | --- |
| **`ops_backup_delegate`** *(or `trusted_helper`)* | Routine support escalations, non-accounting `Sev-1` follow-up, billing/refund inquiries, pricing-concession/churn escalations, and approval of drafted renewal communications. | **`< 24 hours`** | Token expires; escalation marked `sla_breached`; zero unapproved action or message executes. |
| **`acca_domain_reviewer`** *(`human:expert`)* | Urgent accounting/KSoR edge-case support escalations, `Sev-1` KSoR misclassification alerts, and Contract-of-Success quality/SLA breaches (`> 35 min` or pack accuracy dispute). | **`< 4 hours`** | Token expires; escalation marked `sla_breached`; affected close pack stays held (`Needs Revision`), never released unapproved. |
| **`founder_emergency_only`** | `Sev-0` stop-the-line emergencies ONLY (cross-tenant leak, auth/RLS bypass, secret/PII exposure, unapproved Close Pack release). | **`< 30 min` waking PKT / `< 4 hours` overnight** | Automated `< 1 sec` containment rails already hold; escalation marked `sla_breached` for immediate post-incident audit. |
