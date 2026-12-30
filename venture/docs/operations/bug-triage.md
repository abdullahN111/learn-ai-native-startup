# Bug-Triage Decision Tree — Ledger Desk (`venture/docs/operations/bug-triage.md`)

**Rule:** Every incoming bug, alert, or user report follows this deterministic decision tree (encoded in [`src/operations/bug-triage.ts`](../../product/src/operations/bug-triage.ts) via `triageBugReport()`) from report → severity → owner → **Automated Containment (`< 1 sec`)** + **Solo-Founder Human Response SLA** → action. **A cross-tenant data leak, auth/RLS bypass, or secret exposure is ALWAYS `Sev-0` (top severity).** Linked to [`venture/product/docs/runbook.md`](../../product/docs/runbook.md) and [`founders.md`](../founders.md) §3 (`12–16 hr/wk` solo founder).

---

## 1. Decision Tree (Evaluate Top-to-Bottom — First Match Wins)

```text
Incoming bug report / SLO alert / user issue
 │
 ├─► Q1: Can one company read/modify another company's data (cross-tenant leak),
 │       bypass Better Auth / Forced RLS / SEC-02 ACCA verification, expose a secret/PII,
 │       or release an unapproved/tampered Close Pack (KSoR Rules 06/10 violation)?
 │       └── YES ──► SEV-0 (Critical / Stop-the-Line)  | Auto: < 1s fail-closed | Human: < 30m waking / < 4h overnight
 │
 ├─► Q2: Does it block active Monthly Close delivery, break owner/ACCA approval links,
 │       cause duplicate posting/charging/outreach sending, or spike unit cost > 2x baseline?
 │       └── YES ──► SEV-1 (High / Active-Sprint Break) | Auto: < 1s cap/lock    | Human: Same business day (<= 8h PKT)
 │
 ├─► Q3: Is a feature degraded (e.g., slow ask_books, MCP App formatting glitch,
 │       noisy non-blocking alert) while core close, isolation, and approvals still work?
 │       └── YES ──► SEV-2 (Medium / Next Sprint)       | Owner: Founder (via spec-template.md) | SLA: 48 hr / next sprint
 │
 └─► Q4: Cosmetic copy typo, minor UI alignment, or internal DX polish with zero user impact?
         └── YES ──► SEV-3 (Low / Backlog)              | Owner: Backlog (Friday hygiene)       | SLA: Best-effort
```

---

## 2. Severity Matrix (Automated Containment vs. Realistic Solo-Founder Human SLA)

| Severity | Trigger Examples | Owner | Automated Containment | Solo-Founder Human Response SLA | Immediate Action (`runbook.md` Rail) | Closure Requirement |
| :---: | --- | --- | --- | --- | --- | --- |
| **`Sev-0`** *(Top)* | **Cross-tenant leak**, spoofed `x-org-id` acceptance, Forced RLS bypass, `SEC-02` self-approval bypass, secret/PII leaked to Git/logs/brief, unapproved Close Pack release. | **Founder** *(immediate page)* | **`< 1 sec`** (Forced RLS `ledger_desk_app`, spoof `403`, daily spend cap, fail-closed auth & secret guards) | **Best-effort `< 30 min` waking PKT / `< 4 hr` overnight** *(honest solo-founder SLA; `< 15 min` immediate response once acknowledged)* | 1. Halt fleet via `POST /api/v1/admin/coordinator/global/stop` (`GlobalCoordinatorDO`, `runbook.md` §0).<br>2. Rotate exposed secrets immediately.<br>3. Assess PITR blast radius (`INC-04`) & notify affected tenants out-of-band.<br>4. Freeze all deploys. | Failing cross-tenant/security Vitest test written FIRST → fix verified green in full CI → ordered 6-step canary resume (`runbook.md` §0.5) → postmortem in `decision-log.md`. |
| **`Sev-1`** | Close Workflow stuck (`ALERT_CLOSE_RUNNING_LATE`), broken approval token, duplicate DSoR post / Stripe charge / outreach send, unit cost spike `> PKR 1.054/job` (`> 2×` baseline), KSoR misclassification on live close. | **Founder** *(+ **ACCA Domain Reviewer** if KSoR/accounting)* | **`< 1 sec`** (`api.memo()` / DSoR idempotency keys, per-company spend cap & lock) | **Same business day (`<= 8 hr` PKT)** *(explicit onboarding pause during university exam weeks)* | 1. Isolate affected shop via `CompanyCoordinatorDO` stop switch (`runbook.md` `INC-01`/`INC-02`) without halting healthy shops.<br>2. Inspect `correlationId` OTel trace.<br>3. Hold affected close pack (`Needs Revision`) until verified. | Failing regression test reproduces bug → fix passes `typecheck`, contract & Workers suites → PR merged on protected `main` → affected shop re-verified. |
| **`Sev-2`** | Slow `ask_books` latency, MCP App layout wrap issue, non-critical Cron retry noise, non-blocking export formatting bug. | **Founder** *(scheduled into Monday sprint)* | None needed (core rails healthy) | **`48 hr` triage / Next 1-week sprint** | Log anonymized reproduction steps + `correlationId` (zero PII); verify no `Sev-0`/`Sev-1` escalation; schedule in Monday planning via [`spec-template.md`](spec-template.md). | Spec'd fix + regression test merged cleanly during normal 1-week sprint cycle. |
| **`Sev-3`** | Wording typo, minor table alignment, optional internal helper cleanup. | **Backlog** | None needed | **Best-effort backlog** | Record in backlog; drop automatically if it fails [`scope.md`](../scope.md) §3 or threatens the `16 hr/wk` cap. | Batched during Friday 45-min hygiene or closed as Won't Fix. |

---

## 3. Anti-Bottleneck & Safety Rules

- **Zero Founder Triage Queue for Routine Reports:** Any user or automated alert matching `Sev-2` or `Sev-3` logs directly into the weekly backlog without interrupting deep work; the founder sees aggregate alert counts automatically in Monday's `08:00 PKT` Weekly Metrics Brief.
- **Zero PII in Bug Reports:** Every bug ticket references only anonymized `orgId`, `correlationId`, `jobId`, and error codes — never real shop names, phone numbers, receipt photos, or ledger rupee amounts.
- **Escalation Override:** When severity is ambiguous between two adjacent tiers, **always escalate up one tier** (fail closed) until verified.
