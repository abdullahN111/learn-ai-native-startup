# Step 46: The Company Runs on Workers — Notes

**Done when:** Step 46 is done when `bottleneck-map.md`, `internal-workers.md`, internal tenant `org_ledger_desk_internal`, the Support Triage and Renewal & Contract-of-Success Tracking workers (role contracts enforced in code with fail-closed `403` refusals, signed-link escalations & SLAs, idempotent replay, and Forced RLS tenant isolation), the clearly labeled synthetic 5-working-day week-away rehearsal (`week-away.md`), and additive migration `018` are complete and verified by failing-first Vitest contract + Workers tests at `$0.00`, wired into CI with `privacy-check` clean — keeping a live unreachable week away and carried-forward Step 24–45 live/external gates honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-31`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 46 commits land on feature branch `step-46-the-company-runs-on-workers` and merge via PR once hosted CI is green.
- **Verified Pre-Step Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main` *(founder creates/switches to `step-46-the-company-runs-on-workers` before committing Phase 1)*
  - `git log -1 --oneline`: `212f3ca Merge pull request #18 from abdullahN111/step-45-your-moat`
  - Latest tag: `step-45-done` confirmed directly on `212f3ca1be82eed903800cf7206b2d74459e541b`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into Step 46's Feature Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-45-your-moat/NOTES.md`](../step-45-your-moat/NOTES.md) citing `PR #18 / 212f3ca / step-45-done`, while keeping Step 45's 2 honest live-freeze items (live paid frontier-LLM Promptfoo edge-case comparison & live Intuit Developer Sandbox OAuth execution) unchecked `[ ]`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 46 real live unreachable 5-working-day founder week away with live customers — **`[ ] pending`** under `$0.00` deploy & live-customer freeze (deterministic 5-working-day `SYNTHETIC REHEARSAL — PRE-DEPLOY` logged in `venture/docs/operations/week-away.md` with real stalls caught and fixed at `$0.00`).
  - Carried forward: Step 24–45 live/external gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-31`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, `src/` implementation code, or migration `018`:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — First Two Internal Operations on Workers *(Founder Call First)*** | **Option A:** Hand **Support Triage Worker** (`internal-support-triage`: answers routine docs/KSoR/status questions, runs `triageBugReport()` for `Sev-2`/`Sev-3`; must escalate `Sev-0`/`Sev-1`, billing/refunds, or unapproved accounting advice) and **Renewal & Contract-of-Success Tracking Worker** (`internal-renewal-tracker`: tracks upcoming 30-day renewals and pilot Month-1→Month-2 transitions, drafts replay-safe renewal reminders and contract-of-success review packs; must escalate pricing concessions, SLA breaches, or churn risks) to internal AI Workers first. |
| **2** | **Internal Tenant & Cross-Tenant Read Boundary** | Register **`org_ledger_desk_internal`** on our own platform under the exact same Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) walls and DO isolation (`company:org_ledger_desk_internal:platform`) as customer tenants, with **zero raw customer ledger, receipt, PII, or foreign `org_id` reads** (reads strictly internal tenant tables, public admitted KSoR docs, and sanitized contract-scoped metadata). |
| **3** | **Escalation Roles & Response SLAs** | Escalate by role only (zero PII) through `src/approvals/signed-links.ts` (failing closed if unapproved, wrong role, tampered, or expired): **`ops_backup_delegate`** / **`trusted_helper`** (`< 24h` routine renewal/support escalations), **`acca_domain_reviewer`** (`< 4h` urgent accounting/review escalations), and **`founder_emergency_only`** (`< 30m` waking PKT / `< 4h` overnight for `Sev-0` emergencies). |
| **4** | **Honest 5-Working-Day Week Away (Option A)** | Run and log a deterministic 5-working-day synthetic week-away rehearsal (`Day 1`–`Day 5`) in `venture/docs/operations/week-away.md` clearly labeled **`SYNTHETIC REHEARSAL — PRE-DEPLOY`**, capturing real stalls surfaced with root causes and fixes, while keeping the live unreachable 5-working-day week away honestly **`[ ] pending`** until customers and the deploy freeze lift. |
| **5** | **Additive Migration `018` & 3-Phase Plan** | Approve additive Neon migration **`018_step46_internal_workers.sql`** (Forced RLS under `ledger_desk_app`, wired into `stores.md`, `delete-company.ts`, and `PlatformControlDO /internal/purge-org`) on feature branch `step-46-the-company-runs-on-workers` (Phase 1: housekeeping + decision log + docs + failing-first tests, zero `src/` edits/migration run; Phase 2: migration `018` + implementation + `week-away.md` + CI; Phase 3: co-founder challenge + Dr. Gilsdorf audit + founder solo closeout). |

---

## Phase 1 Summary — Housekeeping, Decision Log, Specs & Failing-First Tests (`2026-12-31`, Zero `src/` Code & Zero Migration `018` Execution Yet)

- Folded Step 45's final 2 `[x]` commit/tag boxes into [`step-45-your-moat/NOTES.md`](../step-45-your-moat/NOTES.md) (`PR #18` / `212f3ca` / `step-45-done`), keeping Step 45's 2 honest live-freeze items (live paid frontier-LLM Promptfoo edge-case comparison & live Intuit Developer Sandbox OAuth execution) unchecked `[ ]`.
- Logged all 5 Step 46 Locked Founder Decisions (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, `src/` implementation, or migration `018`.
- Authored Phase 1 operational and role-contract specs (zero PII, roles & anonymized slugs only):
  - [`venture/docs/operations/bottleneck-map.md`](../venture/docs/operations/bottleneck-map.md) — complete 8-item founder bottleneck inventory ranked by 1-week stall cost, rationale for handing off Support Triage & Renewal Tracking first, and named escalation roles/SLAs during a 5-day absence.
  - [`venture/product/docs/internal-workers.md`](../venture/product/docs/internal-workers.md) — `org_ledger_desk_internal` Forced-RLS isolation boundary (`ledger_desk_app`, zero raw customer reads), signed HMAC-SHA256 escalation SLAs (`ops_backup_delegate < 24h`, `acca_domain_reviewer < 4h`, `founder_emergency_only < 30m waking / < 4h overnight`), exact allowlists/hard refusals for `internal-support-triage` & `internal-renewal-tracker`, and planned migration `018` & `/api/v1/admin/internal-ops/*` API contract.
- Wrote failing-first contract & Neon Forced-RLS suite [`venture/product/test/contract/step46-internal-workers.contract.test.ts`](../venture/product/test/contract/step46-internal-workers.contract.test.ts) (`INTW-CONTRACT-01`..`07`) and failing-first Cloudflare Workers runtime suite [`venture/product/test/operations/internal-workers.workers.test.ts`](../venture/product/test/operations/internal-workers.workers.test.ts) (`INTW-WORKER-01`..`06`) with **zero `src/` edits, zero migration `018` creation/execution, and zero `vitest.config.ts` edits** (already matched by `test/contract/**/*.test.ts` and `test/operations/**/*.workers.test.ts`).
- **Verified Phase 1 Checks (`2026-12-31`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step46-internal-workers.contract.test.ts`: **RED PROOF CONFIRMED (`7 failed (7)` — `INTW-CONTRACT-01..02` missing `018_step46_internal_workers.sql`; `INTW-CONTRACT-03..06` missing `src/operations/internal-workers.ts`; `INTW-CONTRACT-07` missing `venture/docs/operations/week-away.md`)**
  - `npm --prefix venture/product run test -- --project workers test/operations/internal-workers.workers.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `INTW-WORKER-01` returning `404` on unimplemented `/api/v1/admin/internal-ops/bootstrap`; `INTW-WORKER-02..06` returning `401` on unimplemented `/api/v1/admin/internal-ops/*`, with `POST /api/v1/expenses` setup in `INTW-WORKER-05` cleanly succeeding)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `7` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `src/` files edited, `0` academy-owned files edited, `0` SQL migrations created/run)**

---

## Phase 2 Summary — Migration `018`, Internal Tenant `org_ledger_desk_internal`, Support Triage & Renewal Workers, Signed-Link Escalation SLAs, Synthetic Week-Away Rehearsal & CI (`2026-12-31`, `$0.00`)

- **Additive Neon Postgres Migration ([`018_step46_internal_workers.sql`](../venture/product/src/dsor/migrations/018_step46_internal_workers.sql)):** Applied cleanly to Neon `dev` branch via `npm run db:migrate` (`001`–`018`). Adds `companies.tenant_kind`, idempotently registers `org_ledger_desk_internal` (`tenant_kind = 'internal'`), extends activity CHECK constraints and seeds `wdef_internal_support_triage_v1` + `wdef_internal_renewal_tracker_v1` in `worker_definitions` (`allowed_data_classes = ['public']`, DB `approve_or_reject_close` veto preserved), and creates Forced-RLS tables `internal_renewal_accounts`, `internal_worker_runs` (`UNIQUE (org_id, worker_key, idempotency_key)`), and `internal_worker_escalations` (with DB zero-PII `CHECK`) under `ledger_desk_app` (`NOBYPASSRLS`) — wired into [`stores.md`](../venture/product/docs/stores.md), [`scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts), and `PlatformControlDO /internal/purge-org`.
- **Internal Operations Workers & Role Contracts ([`src/operations/internal-workers.ts`](../venture/product/src/operations/internal-workers.ts), [`src/approvals/signed-links.ts`](../venture/product/src/approvals/signed-links.ts), [`src/platform/{types,registry,platform-do}.ts`](../venture/product/src/platform/platform-do.ts), [`src/router/index.ts`](../venture/product/src/router/index.ts), [`src/index.ts`](../venture/product/src/index.ts)):**
  - Enforces `org_ledger_desk_internal`-only isolation (`403 CROSS_TENANT_DENIED` on any foreign `org_id`), `public`-only data class (`403 DATA_CLASS_DENIED` on `customer-financial`/`personal`), allowlisted tools (`403 ROLE_CONTRACT_DENIED` on forbidden tools including `approve_or_reject_close`, `read_customer_ledger`, `issue_refund`, `change_pricing_tier`, `send_external_renewal_message`), and zero-PII validation (`400`).
  - Routes escalations through Web Crypto HMAC-SHA256 signed links (`src/approvals/signed-links.ts`) strictly by role (`ops_backup_delegate < 24h`, `acca_domain_reviewer < 4h`, `founder_emergency_only < 30m waking PKT / < 4h overnight`), failing closed on tampering (`403`), wrong role (`403`), or SLA expiry (`409 ESCALATION_SLA_EXPIRED` → `sla_breached`), with idempotent replay (`duplicate: true`) and constant-time `x-platform-admin-secret` auth (`401` unauthenticated / `403` customer tenant cookies).
- **Synthetic 5-Working-Day Week-Away Rehearsal ([`venture/docs/operations/week-away.md`](../venture/docs/operations/week-away.md)):** Executed deterministically through both internal workers (`Day 1`–`Day 5`, clearly labeled **`SYNTHETIC REHEARSAL — PRE-DEPLOY`**): `9` events processed, `3` autonomous, `5` signed-link escalations, `4` resolved in SLA, `1` failed-closed SLA breach (`0` unapproved actions executed), documenting `3` concrete stalls, causes, and fixes while keeping the real live unreachable 5-working-day week away honestly `[ ] pending`.
- **Blocking CI Wiring ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):** Updated migration step (`001`–`018+`), contract/Workers suite labels, and added `test/operations/internal-workers.workers.test.ts` to the explicit cross-tenant/CI suite gate.

### Verified Phase 2 Test Scoreboard (`2026-12-31`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` | **PASS (`001`–`018` applied cleanly to Neon `dev` branch)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)** |
| `npm --prefix venture/product run test -- --project contract test/contract/step46-internal-workers.contract.test.ts` | **PASS (`7 / 7` — `INTW-CONTRACT-01..07`, live Neon `dev` bidirectional Forced RLS, role contracts, signed-link SLAs & docs/deletion wiring)** |
| `npm --prefix venture/product run test -- --project workers test/operations/internal-workers.workers.test.ts` | **PASS (`6 / 6` — `INTW-WORKER-01..06`, bootstrap auth wall, support triage, renewal tracker, signed-link expiry, tenant isolation & 5-day rehearsal)** |
| `npm --prefix venture/product run test -- --project workers test/privacy/` | **PASS (`6 / 6` — Step 31 privacy canaries green)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(+ solo rerun of `step33-neon-compliance.contract.test.ts` `3/3` after transient Neon `ECONNRESET`)* | **PASS (`25 / 25` files, `140 / 140` tests, `0` failed, `0` skipped)** |
| Full Cloudflare Workers regression (`--project workers --no-file-parallelism` split cleanly in 2 × 16-file batches + solo reruns of timeout-sensitive `step35-production-ready` `4/4` & `long-work` `8/8`) | **PASS (`32 / 32` files, `202 / 202` tests, `0` failed, `0` skipped)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |
| `git ls-files venture/product/.dev.vars` | **PASS (empty — confirmed untracked)** |

---

## Phase 3: Co-Founder Challenge (Q1–Q3) + Option C Mechanical Hardenings (`2026-12-31`, 3 / 3 Cleared, Zero New SQL Migrations)

Cleared all 3 skeptical co-founder rounds (`Q1`, `Q2`, `Q3`) with plain disagreement and chose **Option C** — logging all decisions in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) (`Who Decided: Me`), updating [`bottleneck-map.md`](../venture/docs/operations/bottleneck-map.md), [`founders.md`](../venture/docs/founders.md), [`internal-workers.md`](../venture/product/docs/internal-workers.md), and [`week-away.md`](../venture/docs/operations/week-away.md), and mechanically enforcing all 4 upgrades in code & tests at `$0.00` with **zero new SQL migrations**:

1. **Q1 — Prioritization, Honest `ops_backup_delegate` Staffing & Day 1 `pendingSendDrafts` Queue (`INTW-WORKER-07`):**
   - Kept **Support Triage** and **Renewal Tracking** as Workers #1–#2 (queueing **Intake Completeness Check** as Worker #3 once pilot volume ramps) and stated plainly in [`bottleneck-map.md`](../venture/docs/operations/bottleneck-map.md) and [`founders.md`](../venture/docs/founders.md) that **`ops_backup_delegate` currently has `0` humans assigned** (hard prerequisite before any live unreachable week away).
   - Wired compliant `draft_only` renewal reminders explicitly into a **`pendingSendDrafts`** array on `GET /api/v1/admin/internal-ops/escalations` (`reviewRole: 'ops_backup_delegate'`, `< 24h` SLA metadata) so `ACCT-SYNTH-R01` never drops invisibly.
2. **Q2 — Split Honest ACCA SLAs & Expired-Token Re-Issue Path (`INTW-CONTRACT-08`, `INTW-WORKER-07`):**
   - Split `acca_domain_reviewer` into **two honest tiers**: **`< 4h` (`240m`)** strictly for urgent `Sev-1` KSoR/close-blocking accuracy alerts (preserving the hard Backup ACCA #2 hiring gate before Shop #3) and **`48h` (`2,880m`)** for non-emergency `accounting_advice` and `CONTRACT_OF_SUCCESS_SLA_BREACH` reviews matching the Wednesday batched cadence.
   - Kept every unapproved close pack fail-closed on hold until signed, and added **`POST /api/v1/admin/internal-ops/escalations/:escalationId/reissue`** so legitimately expired `sla_breached` escalations reopen with a fresh signed token instead of deadlocking permanently inside `409 ESCALATION_ALREADY_DECIDED`.
3. **Q3 — Automatic `UTC+5` PKT Overnight Detection, Monday Brief Alerting & Honest Bottom Line (`INTW-CONTRACT-08`, `INTW-WORKER-07`):**
   - Replaced caller-default `isOvernightPkt: false` with automatic **`isOvernightInPkt(nowIso)`** (`22:00`–`07:59 PKT` → `240m`, `08:00`–`21:59 PKT` → `30m`), preventing unattended `02:30 PKT` canaries from issuing false `30m` waking tokens.
   - Wired `_step46_internal_worker_escalations` `sla_breached` count hydration directly into Monday's Weekly Metrics Brief ([`weekly-brief.ts`](../venture/product/src/operations/weekly-brief.ts) + [`platform-do.ts`](../venture/product/src/platform/platform-do.ts)), firing **`INTERNAL_ESCALATION_SLA_BREACHED` (`Sev-1`)** whenever any internal escalation misses SLA.
   - Recorded the honest verdict in [`week-away.md`](../venture/docs/operations/week-away.md): the synthetic rehearsal proved the technical control plane, Forced RLS walls, fail-closed refusals, and signed-link plumbing, while true founder-unreachable autonomy still waits on onboarding two real humans (`ops_backup_delegate` + Backup ACCA #2 before Shop #3).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-31` — End-of-Step Audit Post-Phase-3 Option C Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step46-internal-workers.contract.test.ts`: **PASS (`8 / 8` — `INTW-CONTRACT-01..08`, live Neon `dev` migration `018` bidirectional Forced RLS, split ACCA SLAs, auto `UTC+5` PKT detection, token re-issue & Weekly Brief `INTERNAL_ESCALATION_SLA_BREACHED` alert)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step42-founder-os.contract.test.ts`: **PASS (`6 / 6` — zero regression on Step 42 Founder OS / Weekly Brief)**
  - `npm --prefix venture/product run test -- --project workers test/operations/internal-workers.workers.test.ts`: **PASS (`7 / 7` — `INTW-WORKER-01..07`, incl. `pendingSendDrafts`, `/reissue`, auto PKT overnight SLA & Monday Cron `INTERNAL_ESCALATION_SLA_BREACHED` hydration)**
  - `npm --prefix venture/product run test -- --project workers test/operations/weekly-brief.workers.test.ts`: **PASS (`5 / 5` — zero regression on Step 42 Workers suite)**
  - Full Phase 2 regression baseline: live Neon `dev` contract suite **`25 / 25` files (`140 / 140` tests, `0` skipped)**; Cloudflare Workers suite **`32 / 32` files (`202 / 202` tests, `0` skipped)**; Step 31 privacy canaries **`6 / 6`**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Internal Operations Control Plane, Role Contracts & Escalations — `9.8 / 10`:** Additive Neon migration [`018_step46_internal_workers.sql`](../venture/product/src/dsor/migrations/018_step46_internal_workers.sql) (`001`–`018`) registers `org_ledger_desk_internal` and seeds versioned `internal-support-triage` & `internal-renewal-tracker` definitions; code enforces `public`-only data class (`403 DATA_CLASS_DENIED`), strict tool allowlists + global `approve_or_reject_close` veto (`403 ROLE_CONTRACT_DENIED`), idempotent replay (`duplicate: true`), HMAC-SHA256 signed-link SLAs via `src/approvals/signed-links.ts` (`ops_backup_delegate < 24h`, split `acca_domain_reviewer` `< 4h` urgent Sev-1 vs `48h` batched non-emergency, auto `UTC+5` PKT `founder_emergency_only < 30m / < 4h`), `pendingSendDrafts` visibility on `GET /escalations`, explicit `/reissue` recovery from `sla_breached`, and `INTERNAL_ESCALATION_SLA_BREACHED` hydration into Monday's Weekly Metrics Brief — all wired into blocking `.github/workflows/ci.yml`. *(Gap `-0.2`: Real live unreachable 5-working-day founder week away with live paying customers and staffed human delegates remains honestly behind the Step 15 deploy freeze.)*
  2. **Tenant Isolation, Safety & Privacy — `9.9 / 10`:** Live Neon `dev` Forced RLS (`NOBYPASSRLS` `ledger_desk_app`) proves bidirectional isolation between `org_ledger_desk_internal` and customer tenants (`INTW-CONTRACT-02`), while Workers runtime proves `403 CROSS_TENANT_DENIED` on foreign `targetOrgId` and `401`/`403` admin boundary enforcement (`INTW-WORKER-01/05`); DB zero-PII `CHECK` + Zod zero-PII guards reject emails/phones/CNICs (`400`); [`stores.md`](../venture/product/docs/stores.md), [`delete-company.ts`](../venture/product/scripts/delete-company.ts), and `PlatformControlDO /internal/purge-org` updated for migration `018`; `ksor:check` `20 / 20` (`0` drafts); `0` prod vulnerabilities; `.dev.vars` untracked; `privacy-check --working-tree` clean. *(Gap `-0.1`: Multi-tenant live production deployment & live signed-link email/WhatsApp delivery await deploy freeze lift.)*
  3. **Honest Reasoning & Week-Away Discipline — `9.8 / 10`:** [`bottleneck-map.md`](../venture/docs/operations/bottleneck-map.md), [`founders.md`](../venture/docs/founders.md), [`internal-workers.md`](../venture/product/docs/internal-workers.md), and [`week-away.md`](../venture/docs/operations/week-away.md) plainly separate engineered synthetic rehearsal (`SYNTHETIC REHEARSAL — PRE-DEPLOY`) from real live operations, transparently state `0` humans currently assigned to `ops_backup_delegate` and `0` Backup ACCA #2, close every code-vs-doc gap surfaced in Phase 3, and log all Phase 1 & Phase 3 decisions cleanly in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md). *(Gap `-0.2`: Founder solo closeout entries below — What I Would Do Differently, unassisted 10-question Practice score, and 3-line Reflection — remain pending founder completion before PR.)*
- **Still Open Before PR / Founder Solo Closeout:**
  1. **Founder Solo Entries Below:** **What I Would Do Differently**, **Practice Questions (`?/10` + missed domains answered solo before opening `<details>` in `step-46-the-company-runs-on-workers/README.md`)**, and 3-line **Reflection**.
  2. **Founder Git Actions:** Review the full diff on `step-46-the-company-runs-on-workers`, run `privacy-check.mjs --staged`, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** turns green, merge PR, and tag `step-46-done` (folding the final 2 commit/tag `[x]` boxes into Step 47's branch).

---

## What I Would Do Differently

- Next time I would surface compliant `draft_only` renewal reminders in `pendingSendDrafts` right from Phase 1 instead of returning `escalation: null` silently, align non-emergency ACCA SLAs to `48h` matching our real batched Wednesday review window with an expired-token `/reissue` path so items never deadlock in `409 ESCALATION_ALREADY_DECIDED`, compute `UTC+5` PKT overnight windows automatically from wall-clock time instead of trusting a caller flag, and wire `INTERNAL_ESCALATION_SLA_BREACHED` into Monday's Weekly Metrics Brief during initial implementation.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-46-the-company-runs-on-workers/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Running a company on workers requires more than Forced RLS and role contracts — it requires honest escalation SLAs tied to real human availability, visible draft queues, automatic wall-clock timezones, and automated brief alerting so stalls cannot hide silently.
- **Hard:** Admitting in Phase 3 that our synthetic rehearsal proved technical isolation and control-plane plumbing rather than true founder-unreachable autonomy, since `ops_backup_delegate` and Backup ACCA #2 still have `0` humans assigned today.
- **Next on my own:** Inspect the full diff on `step-46-the-company-runs-on-workers`, run `privacy-check.mjs --staged`, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-46-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `212f3ca`, `step-45-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-46-the-company-runs-on-workers/NOTES.md` *(Phase 1 checkpoint committed; final Phase 2/3 & solo closeout commit pending on `step-46-the-company-runs-on-workers`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic org IDs & roles only; `privacy-check --working-tree` clean)*
- [x] `bottleneck-map.md` lists what runs through you and what a week's absence would stall *([`venture/docs/operations/bottleneck-map.md`](../venture/docs/operations/bottleneck-map.md))*
- [x] At least two of your own operations run as AI Workers on your platform, with role contracts and escalation paths, tested *(`internal-support-triage` & `internal-renewal-tracker` in `org_ledger_desk_internal`, enforced in code + signed-link SLAs + `pendingSendDrafts` + `/reissue`, proven in `INTW-CONTRACT-01..08` & `INTW-WORKER-01..07`)*
- [ ] `week-away.md` records a real week (or five working days) with you unreachable, what stalled, and the fixes *(deterministic 5-working-day `SYNTHETIC REHEARSAL — PRE-DEPLOY` logged in [`venture/docs/operations/week-away.md`](../venture/docs/operations/week-away.md) with 3 surfaced stalls & fixes; real live unreachable 5-working-day week away remains honestly `[ ] pending` until customers and deploy freeze lift)*
- [x] Tenant isolation: your internal workers run as your own company's tenant and can't read customers' data beyond what their contract allows, with a test *(proven in `INTW-CONTRACT-02` bidirectional live Neon Forced RLS under `ledger_desk_app` & `INTW-WORKER-05`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3, Dr. Gilsdorf Round 1 `9.8 / 9.9 / 9.8` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 46 Decisions 1–5 and Phase 3 Q1–Q3 Option C decisions logged `2026-12-31`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-46-done` and pushed *(held until PR merges green on protected `main`)*
