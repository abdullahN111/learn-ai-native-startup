# Sprint Cadence & Operating Rhythm — Ledger Desk (`venture/docs/operations/cadence.md`)

**Sprint Length:** **1-Week Sprints (Monday–Friday)** · **Capacity Envelope:** Solo Founder `12–16 hr/wk` + Committed ACCA Domain Reviewer `1–2 hr/wk` ([`founders.md`](../founders.md) §3) · **Rule:** Work moves on a predictable weekly rhythm without founder pushing or synchronous interruptions.

---

## 1. Weekly Operating Rhythm (PKT / UTC+5)

| Day & Time (PKT) | Ritual / Automated Event | Owner | Duration | Output / Gate |
| --- | --- | --- | :-: | --- |
| **Monday `08:00`** *(03:00 UTC)* | **Automated Weekly Metrics Brief** (`"0 3 * * 1"` Cron Trigger) | **AI Worker (Automated)** | `0 min` founder | Replay-safe, zero-PII 1-page brief stored in `PlatformControlDO` (`shops closed on time`, `open exceptions`, `cost/close`, `ACCA min`, `Contribution I/II`, `funnel/CAC`, `biggest mover`, threshold alerts). |
| **Monday `09:00`** | **Weekly Sprint Planning & Triage Check** | **Founder** | `30 min` | Read Monday brief; resolve any `Sev-1` alerts; select **at most 1–2 features** that pass [`scope.md`](../scope.md) §3 and have a completed [`spec-template.md`](spec-template.md) file; approve/reject queued Step 41 outreach draft batch. |
| **Tue–Thu** *(deep blocks)* | **Spec-First Build, Tests & Partner/Pilot Execution** | **Founder + AI Developer** | `8–10 hr` | Failing-first Vitest contract & Workers tests → implementation → `typecheck`, `ksor:check`, `privacy-check`; run scheduled partner discovery / `EXP-01..03` calls (post-freeze) with zero unspec'd scope creep. |
| **Wednesday `18:00`** *(batched window)* | **Batched ACCA Domain Reviewer Pass** | **ACCA Domain Reviewer (`human:expert`)** | `1–2 hr` | Reviews queued Monthly Close Packs, Suspense escalations, and KSoR rule drafts in **one batched pass** (zero ad-hoc daily pings; keeps ACCA time `<= 35 min/close` per Trigger 4 & Step 32 decision). |
| **Friday `16:00`** | **Sprint Review, PR Merge, Decision Log & Retro** | **Founder** | `45 min` | Inspect full Git diff (zero secrets/PII), verify hosted **Ledger Desk CI** green on protected `main`, merge feature PR, log week's main decisions in [`decision-log.md`](../decision-log.md), and record 1 process friction to automate next week. |
| **Daily `09:00`** *(04:00 UTC)* | **Daily Platform Hygiene Cron** (`"0 4 * * *"`) | **AI Worker (Automated)** | `0 min` founder | Outbox crash-recovery sweep, Step 33 TTL retention purge, Step 41 draft-only outreach batch (`pending_approval`), and 1st-working-day month-end close kick-off + monthly access review. |

---

## 2. Who Does What (Clear Ownership Boundaries)

| Role | Owns (Without Waiting on Others) | Escalates / Never Does Alone |
| --- | --- | --- |
| **AI Workers, Cron & CI** | Monday `08:00` Weekly Metrics Brief (`"0 3 * * 1"`), daily `09:00` retention/outbox/outreach-draft Cron (`"0 4 * * *"`), deterministic dedup/KSoR classification, Forced-RLS queries, PR CI gates (`typecheck`, tests, evals, `npm audit`). | Never commits/pushes Git, never deploys, never sends unapproved external outreach, never approves KSoR rules or Monthly Close Packs, never alters scope. |
| **ACCA Domain Reviewer (`human:expert`)** | Cash-basis accounting judgment, KSoR rule sign-off (`venture/ksor/knowledge/rules/`), Monthly Close Pack quality veto (`Needs Revision` vs. `Approved`), batched Wednesday review window. | Never writes product code or overrides commercial pricing/channel decisions; strict veto applies to accounting accuracy and close-pack release. |
| **Founder (Technical, Product & Ops)** | Sprint selection (only spec'd items), `Sev-0`/`Sev-1` incident stop-switch execution (`runbook.md`), customer/partner calls, outreach batch approval, final PR merge & deploy sign-off, stage-gate verdicts. | Never overrides ACCA accounting veto, never bypasses [`spec-template.md`](spec-template.md) for product features, never exceeds the `1–2` active pilot shop cap until a vetted backup ACCA is onboarded (`founders.md` §3). |

---

## 3. Decisions Delegated to Rules & Backup-ACCA Capacity Gate (Phase 3 Q1–Q2 Option C)

- **Decisions Delegated to Rules (Never Wait for Founder):**
  1. **Transitive `npm audit` overrides:** Non-breaking patch/minor overrides passing `typecheck` + `audit --omit=dev` + tests apply automatically (escalate only on breaking major bumps).
  2. **Pre-PR verification bundle:** Always run affected contract/Workers suites + `privacy-check --working-tree` + `.dev.vars` untracked check automatically before every PR.
  3. **Routine `Sev-2`/`Sev-3` routing & Monday brief hydration:** `Sev-2`/`Sev-3` route automatically to next sprint/backlog; `PlatformControlDO` computes WoW `biggestMover` unattended every Monday `08:00 PKT`.
- **Hard Backup-ACCA Recruitment Trigger (Mandatory Before Shop #3):**
  - Because Ledger Desk currently has **`0` backup ACCA reviewers** ([`founders.md`](../founders.md) §3), mandatory vetting and recruitment of **Backup ACCA #2** starts **the moment Paid Shop #2 signs** (reinforced mechanically by `CAPACITY_SINGLE_REVIEWER_RISK` in [`src/operations/weekly-brief.ts`](../../product/src/operations/weekly-brief.ts) whenever `shopsScheduled >= 2 && !backupAccaActive` or `avgAccaReviewMinutes >= 30`).
  - **Zero Shop #3 onboarding** is allowed until Backup ACCA #2 is active in `SEC-02` `verified_reviewers` AND approved in `.ksor/governance.yaml` (`human:expert`).

## 4. Cadence Guardrails (Preventing Founder Bottleneck Regression)

- **WIP Limit = 2:** Never more than 2 active specs in flight during a 1-week sprint; unfinished work is cut or carried cleanly to Monday planning, never crammed past the `16 hr/wk` cap.
- **No Spec, No Code:** If a bug is `Sev-2`/`Sev-3` or a new feature idea appears mid-week, log it in the backlog and run [`spec-template.md`](spec-template.md) on Monday — only `Sev-0` and `Sev-1` break into an active sprint.
- **Exam / Capacity Valve (`founders.md` §3):** During founder university exam weeks or ACCA exam windows, pause new shop onboarding and new feature sprints; existing paid monthly close SLAs and automated Cron monitoring take 100% priority.
