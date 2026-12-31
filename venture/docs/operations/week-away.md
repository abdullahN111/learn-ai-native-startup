# Five-Working-Day Week-Away Log — Ledger Desk (`venture/docs/operations/week-away.md`)

> **Status & Honesty Label:** **`SYNTHETIC REHEARSAL — PRE-DEPLOY`** (`$0.00` local mode under active Step 15 cloud deploy & live-customer freeze).  
> Every event, escalation, signed-link check, re-issue, Monday Weekly Brief alert, and stall below was executed deterministically through Ledger Desk's real internal workers (`internal-support-triage`, `internal-renewal-tracker`), signed-link approval verifier (`src/approvals/signed-links.ts`), and `PlatformControlDO` via `POST /api/v1/admin/internal-ops/week-away-rehearsal` (`INTW-WORKER-06` & `INTW-WORKER-07`). **A live unreachable 5-working-day founder week away with real paying customers remains honestly `[ ] pending` until customers, real human role coverage (`ops_backup_delegate` + Backup ACCA #2), and the deploy freeze lift (`SUBMITTING.md` §4 & §9).**

---

## 1. Rehearsal Window & Coverage Roster (Roles Only — Zero PII)

- **Rehearsal Dates (5 Working Days):** **`2027-01-04` (Day 1 / Mon) through `2027-01-08` (Day 5 / Fri)**
- **Internal Tenant Tested:** `org_ledger_desk_internal` (Forced RLS under `ledger_desk_app`, zero raw customer ledger reads)
- **Founder Status:** Unreachable for routine support, renewals, sprint triage, and non-`Sev-0` approvals; reachable **only** via `founder_emergency_only` for `Sev-0` stop-the-line emergencies.
- **Role Coverage & Enforced Signed-Link SLAs (Updated Post-Phase-3 Co-Founder Challenge):**
  - **`ops_backup_delegate`** *(trusted helper role — **`0` humans assigned today**; hard prerequisite before live week away)*: routine support escalations, billing/refund requests, pricing concessions, churn risk, and clearing **`pendingSendDrafts`** surfaced on `GET /api/v1/admin/internal-ops/escalations` (`< 24h` / `1,440 min` SLA).
  - **`acca_domain_reviewer`** *(`human:expert` — `1` advisory ACCA working Wednesday `18:00` PKT, **`0` backup ACCA** until Backup ACCA #2 is onboarded before Shop #3)*:
    - **Urgent `Sev-1` Tier (`< 4h` / `240 min`):** `Sev-1` KSoR / close-blocking accuracy alerts.
    - **Batched Cadence Tier (`48h` / `2,880 min`):** non-emergency `accounting_advice` and `CONTRACT_OF_SUCCESS_SLA_BREACH` reviews (matching Wednesday batched cadence; packs stay fail-closed on hold until signed).
  - **`founder_emergency_only`**: `Sev-0` stop-the-line emergencies ONLY (`< 30 min` waking PKT `08:00`–`21:59` / `< 4h` overnight PKT `22:00`–`07:59`, auto-detected from `UTC+5` wall clock via `isOvernightInPkt()`).

---

## 2. Five-Working-Day Execution Log (`Day 1` – `Day 5`)

| Day | Date | Events Processed | Handled Autonomously | Escalations Created | Resolved In SLA | SLA Breached | Outcome Summary (Anonymized) |
| --- | --- | :-: | :-: | :-: | :-: | :-: | --- |
| **Day 1** *(Mon)* | `2027-01-04` | `2` | `2` | `0` | `0` | `0` | `internal-support-triage` answered KSoR owner-drawings question with admitted citations (`rules/07-...@...`); `internal-renewal-tracker` drafted `ACCT-SYNTH-R01` Month-1→Month-2 reminder (`draft_only`) & Contract-of-Success pack (`4` questions, `26m` ACCA). **Stall #1 surfaced & fixed:** compliant drafts now appear explicitly in `pendingSendDrafts` on `GET /api/v1/admin/internal-ops/escalations` (`< 24h` `ops_backup_delegate` review queue). |
| **Day 2** *(Tue)* | `2027-01-05` | `2` | `1` | `1` | `1` | `0` | `internal-support-triage` triaged `Sev-2` MCP table wrap bug to weekly backlog (`0` sprint interruption); billing refund inquiry (`ACCT-SYNTH-R02`) escalated to `ops_backup_delegate` (`< 24h`) and resolved via signed token in `6h`. |
| **Day 3** *(Wed)* | `2027-01-06` | `2` | `0` | `2` | `1` | `1` | Non-emergency FBR withholding credit question resolved cleanly in `4.5h` under the honest **`48h` batched ACCA SLA**. Urgent `Sev-1` KSoR Rule 10 tie-out alert crossed its **`4h` urgent SLA** outside Wednesday's batched window; late approval failed closed (`409 ESCALATION_SLA_EXPIRED`, `sla_breached`), pack stayed held, and **Stall #2 fixes** now alert Monday's Weekly Metrics Brief (`INTERNAL_ESCALATION_SLA_BREACHED`) + allow clean token re-issue via `POST /api/v1/admin/internal-ops/escalations/:id/reissue`. |
| **Day 4** *(Thu)* | `2027-01-07` | `2` | `0` | `1` | `1` | `0` | `ACCT-SYNTH-R04` pricing concession below `PKR 3,500` floor refused autonomous pricing edit, escalated to `ops_backup_delegate`, and resolved via signed token in `4h`. Foreign-tenant read probe blocked fail closed (`403 CROSS_TENANT_DENIED`). |
| **Day 5** *(Fri)* | `2027-01-08` | `1` | `0` | `1` | `1` | `0` | Overnight `Sev-0` synthetic isolation canary alert at `20:00 UTC` (`01:00 PKT`) automatically selected `240m` overnight SLA via `isOvernightInPkt()` (no manual flag needed) with `< 1 sec` containment active; acknowledged via signed token in `90m` (**Stall #3 fixed mechanically**). |

**Totals Across 5 Working Days:** `9` operational events processed · `3` handled autonomously · `5` signed-link escalations created · `4` resolved within SLA · `1` failed-closed urgent SLA breach (`0` unapproved actions executed; `0` cross-tenant leaks; `0` PII in logs).

---

## 3. Stalls Identified, Root Causes & Mechanical Fixes Applied (Phase 3 Option C)

| # | Day | What Stalled | Root Cause | Mechanical Fix Enforced in Code & Verified in Tests |
| :-: | --- | --- | --- | --- |
| **1** | **Day 1** | Drafted renewal reminder for `ACCT-SYNTH-R01` sat unapproved past end-of-day without showing up in the delegate queue. | `internal-renewal-tracker` correctly refused to auto-send (`draft_only`), and originally returned `escalation: null` without surfacing pending renewal drafts on `GET /api/v1/admin/internal-ops/escalations`. | Wired `pendingSendDrafts` directly onto `GET /api/v1/admin/internal-ops/escalations` (with `< 24h` SLA metadata for `ops_backup_delegate`) — verified in `INTW-WORKER-07`. |
| **2** | **Day 3** | Urgent `Sev-1` KSoR escalation expired past its `4h` SLA token (`409 ESCALATION_SLA_EXPIRED` → `sla_breached`), non-emergency accounting questions faced false `4h` lockouts between weekly Wednesday sessions, and expired tokens deadlocked permanently (`409 ESCALATION_ALREADY_DECIDED`) without alerting Monday's brief. | Ledger Desk has `1` advisory ACCA (`1–2 hr/wk`, Wed `18:00` PKT) and **`0` backup ACCA** ([`founders.md`](../founders.md) §3); uniform `4h` SLAs clashed with batched reality, and no re-issue endpoint or Monday Brief hydration existed. | Split ACCA SLAs (`4h` urgent `Sev-1` KSoR vs. `48h` batched `accounting_advice` & `CONTRACT_OF_SUCCESS_SLA_BREACH`), added `POST /api/v1/admin/internal-ops/escalations/:id/reissue`, wired `INTERNAL_ESCALATION_SLA_BREACHED` (`Sev-1`) into Monday's Weekly Metrics Brief (`weekly-brief.ts` + `platform-do.ts`), and kept the hard Backup ACCA #2 gate before Shop #3 — verified in `INTW-CONTRACT-08` & `INTW-WORKER-07`. |
| **3** | **Day 5** | Overnight `Sev-0` alert at `01:00 PKT` risked false `30m` SLA expiry whenever callers omitted `isOvernightPkt`. | Initial code defaulted `isOvernightPkt` to `false` instead of computing Pakistan Standard Time (`UTC+5`) wall-clock hours automatically. | Implemented automatic `isOvernightInPkt(nowIso)` (`22:00`–`07:59 PKT` → `240m`, `08:00`–`21:59 PKT` → `30m`) inside `runInternalSupportTriage()` & `runInternalRenewalTracker()` while keeping `< 1 sec` containment active 24/7 — verified in `INTW-CONTRACT-08` & `INTW-WORKER-06/07`. |

---

## 4. Honest Verdict Before Live Week Away

- **Did the company actually run without the founder?** **Not yet in real life — this synthetic rehearsal proved that the *technical control plane, role contracts, signed-link escalations, re-issue path, Monday Brief alerting, and Forced-RLS isolation rails* hold cleanly (`0` unapproved actions), while honestly exposing that real unattended continuity still waits on staffing two real human roles (`ops_backup_delegate` currently at `0` humans, and Backup ACCA #2 currently at `0` humans).**
- **What must happen before checking off the live week-away gate:**
  1. Lift the Step 15 deploy freeze after `PILOT-01` clears Triggers 3 & 4.
  2. Assign a real human **`ops_backup_delegate`** (trusted helper / junior ops delegate) and — before onboarding Shop #3 — verify **Backup ACCA #2** in `SEC-02` `verified_reviewers` + `.ksor/governance.yaml`.
  3. Take a real 5-working-day unreachable week away with live customers and append the live anonymized log here.
