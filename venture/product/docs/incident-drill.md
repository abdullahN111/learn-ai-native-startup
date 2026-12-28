# Incident Drill Record (`venture/product/docs/incident-drill.md`)

**Date:** `2026-12-28`  
**Runbook Tested:** [`venture/product/docs/runbook.md`](runbook.md)  
**Honest Status (`SUBMITTING.md` §4 & Founder Decision 5):**
- **Part 1 — Co-Founder 2:00 a.m. Tabletop Incident Drill (Step 35 #6):** **COMPLETED (`2026-12-28`)** — exposed **5 concrete runbook & code gaps**, all fixed immediately in code, automated tests (`LOAD-HARDEN-04`), `runbook.md`, and `security-page.md`.
- **Part 2 — External Partner / Friend Live Drill (following ONLY `runbook.md`):** **`[ ] PENDING`** — honestly unchecked until an external partner or friend runs the timed drill against `runbook.md` and records timing, friction points, and fixes below.

---

## Part 1: Co-Founder 2:00 a.m. Tabletop Incident Drill (`2026-12-28`, Completed)

| Field | Value |
| --- | --- |
| **Date** | `2026-12-28` |
| **Scenario** | 2:03 a.m. PKT on the 2nd working day of month-end close week (18 active shops, 6 ACCA reviewers due by morning). Simultaneous `ALERT_CLOSE_RUNNING_LATE` (4 stalling closes on `reconcile_accounts`/`post_matches` with `503`s) + `ALERT_UNIT_COST_SPIKE` (`PKR 2.40/job`, `4.5×` baseline; `Shop #07` burning `PKR 310` in 25 min), escalating to multi-shop `503` storm, a night-owl ACCA reviewer clicking Approve on `Shop #03` during global halt, and discovering 2 shops (`Shop #07`, `Shop #11`) with corrupted `2026-11` entries while 16 shops wrote valid entries during the same 35-minute window. |
| **Runbook Sections Exercised** | `§0`, `INC-01`, `INC-02`, `INC-03`, `INC-04`, `/status` |
| **Decisions Logged** | Logged in [`venture/docs/decision-log.md`](../../docs/decision-log.md) (`2026-12-28`, `Who Decided: Me`) |

### Minute-by-Minute Tabletop Timeline & Decisions

1. **02:03 a.m. (Find & First Stop — Q1):** Founder immediately pulled `CompanyCoordinatorDO` on `Shop #07` to stop the `PKR 310/25-min` burn without interrupting 14 healthy shops, then used a 2-minute `correlationId` trace + `usage` breakdown by `org_id` to confirm whether `503`s were isolated to `Shop #07` or fleet-wide.
2. **02:05 a.m. (Fleet Escalation — Q1 Gap Found):** Traces showed 4 distinct `org_id`s failing → escalate to `GlobalCoordinatorDO`. **Drill caught real production bug:** `/worker/coordinator/global/stop` sat behind `ENABLE_LEGACY_TEST_ROUTES` (`404` in production!).
3. **02:08–02:12 a.m. (In-Flight Workflows & Night-Owl ACCA — Q2 Gaps Found):** **Drill caught two more gaps:** (a) `MonthlyCloseWorkflow.run()` never checked `CompanyCoordinatorDO`/`GlobalCoordinatorDO` stop state before `reconcile_accounts` or `deliver_close_pack`; (b) `POST /api/v1/approvals/:id/respond` did not fail closed during a global halt. Founder locked: halt in-flight workflows cleanly at checkpoints (`status: 'halted'`, `closePackReleased: false`, zero busy-retry), fail closed with `HTTP 503` + zero-PII maintenance notice on approvals during global stop (protecting book integrity over short-window SLO 2), and enforce a **6-step ordered resume sequence**.
4. **02:18–02:35 a.m. (PITR Blast Radius & Status Fate Sharing — Q3 Gaps Found):** **Drill caught two final gaps:** (a) `INC-04` previously implied cutting Hyperdrive over to an older PITR branch, which would have wiped 35 minutes of valid writes and append-only audit rows for 16 healthy shops when only 2 shops were corrupted; (b) in-Worker `/status` shares fate with `ledger-desk-prod`. Founder locked an explicit **few-tenant vs. fleet-wide PITR decision tree** (forensic PITR branch + forward compensating DSoR entries for few-tenant corruption; full cutover strictly for verified fleet-wide corruption with unaffected-tenant delta replay) plus a post-freeze decoupled static `status.ledgerdesk.pk` plan and a **15-minute out-of-band Karachi pilot WhatsApp Business + external email fallback**.

### Gaps Discovered & Exact Fixes Applied (`2026-12-28`)

| # | Gap Found by 2 a.m. Drill | Exact Code / Runbook Fix Applied | Verification |
| :---: | --- | --- | --- |
| **1** | `GlobalCoordinatorDO` stop route `/worker/coordinator/global/stop` returned `404` in production (`ENABLE_LEGACY_TEST_ROUTES` unset) | Added production route **`POST /api/v1/admin/coordinator/global/stop`** in [`src/index.ts`](../src/index.ts) strictly gated by `PLATFORM_ADMIN_SECRET` (blocks tenant roles), requiring `confirmGlobalStop: true` + `reason`, recording append-only `_global_audit_log` in [`src/coordinator/index.ts`](../src/coordinator/index.ts) + OTel span, and updated `runbook.md` §0 | `LOAD-HARDEN-04` (`step35-production-ready.workers.test.ts`) |
| **2** | In-flight `MonthlyCloseWorkflow` ignored coordinator stop switches before `reconcile_accounts` & `deliver_close_pack` | Added `#checkCoordinatorStopGate` + durable steps `check_stop_gate_before_reconcile` & `check_stop_gate_before_deliver` in [`src/workflows/monthly-close.ts`](../src/workflows/monthly-close.ts) returning `status: 'halted'`, `closePackReleased: false`, `reasonCode: 'coordinator_stopped'` + OTel span & `close.halted` event | `typecheck` + full `--project workers` suite |
| **3** | Night-owl ACCA approval links could still attempt writes during `GlobalCoordinatorDO` halt | Added fail-closed `GlobalCoordinatorDO` check on `POST /api/v1/approvals/:id/respond` in [`src/index.ts`](../src/index.ts) returning `HTTP 503` (`GLOBAL_STOP_ACTIVE`) + zero-PII maintenance notice preserving 48h link validity, plus 6-step resume sequence in `runbook.md` §0.5 | `LOAD-HARDEN-04` (`step35-production-ready.workers.test.ts`) |
| **4** | `INC-04` lacked a few-tenant vs. fleet-wide PITR blast-radius rule (risked wiping 16 healthy shops) | Updated `runbook.md` `INC-04` with explicit blast-radius decision tree: few-tenant → read-only forensic PITR branch (`restore-drill-forensic-YYYY-MM-DD`) + forward compensating DSoR entries (zero mutation of append-only audit/case tables); full Hyperdrive cutover strictly for verified fleet-wide corruption with unaffected-tenant delta replay | `PROD-DOCS-04` + `runbook.md` review |
| **5** | In-Worker `/status` shares fate with `ledger-desk-prod` during bad deploys/Workers outage | Documented fate-sharing honestly in `runbook.md` §0 & [`security-page.md`](../../docs/security/security-page.md) §7, locked post-freeze decoupled static `status.ledgerdesk.pk`, and added 15-minute out-of-band Karachi pilot WhatsApp Business ops + external email fallback | `PROD-DOCS-04` + `security-page.md` §7 |

---

## Part 2: External Partner / Friend Runbook Drill *(Pending — `[ ]`)*

> **Privacy Rule (`docs/privacy-and-evidence.md`):** Record only the participant's role (e.g., *"Technical peer / friend — zero personal name or contact details"*), elapsed time, exact steps where `runbook.md` was unclear or missing information, and the fixes committed afterward.

| Field | Value |
| --- | --- |
| **Status** | **`[ ] PENDING`** |
| **Operator Role (Anonymized)** | `[e.g., Technical peer following only venture/product/docs/runbook.md]` |
| **Incident Simulated** | `[Pending]` |
| **Total Time to Find → Stop → Fix → Communicate** | `[Pending]` |
| **Where the Operator Got Stuck (Runbook Gaps)** | `[Pending]` |
| **Runbook Fixes Made & Re-Drill Result** | `[Pending]` |
