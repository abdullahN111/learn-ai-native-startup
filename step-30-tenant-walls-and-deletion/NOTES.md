# Step 30: Tenant Walls and Deletion — Notes

**Done when:** Step 30 is done when `stores.md` inventories every store with its tenant key and deletion path; `deletion.md` documents our retention periods and honest deletion limits; `009_step30_tenant_walls_and_deletion.sql` adds per-company connectors, erasable personal-content storage, append-only `erasure_records`, and `deletion_lineage_records` with Forced RLS; `delete-conversation.ts` and `delete-company.ts` pass a synthetic dry-run on Neon `dev` with full lineage + post-deletion verification; `test/cross-tenant/` (including the Chapter 35 injected-invoice attack and per-company connector isolation) is wired into `vitest.config.ts` and CI; and all suites pass at `$0.00`—while keeping Step 24/26/27 live-pilot gates and the Step 29 live open-weight run honestly `[ ] pending`.

**By the end I want to understand:** how to delete personal data cleanly without rewriting append-only SSoR/DSoR audit history.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-25`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze still active, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 30 commits land on feature branch `step-30-tenant-walls-and-deletion` and merge via PR once CI passes green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` (clean before Phase 1)
  - `git branch --show-current`: `main`
  - `git rev-parse HEAD`: `17b67610f081cf311731c3d7a4aa30115715e13c` (`17b6761`)
  - `git describe --tags --abbrev=0`: `step-29-done`
  - `git ls-files venture/product/.dev.vars`: empty (confirmed untracked)
- **Honest Gate Status (`SUBMITTING.md` §4):**
  - Step 24/26/27 live-pilot & external-review gates and Step 29 live open-weight Promptfoo run remain honestly **`[ ] pending`** until `PILOT-01` clears Trigger 3 (`PKR 3,500`), Trigger 4 clears, and the live-spend freeze lifts.

---

## Phase 1: Store Audit, Failing-First Cross-Tenant Suites & Red Verification (`2026-12-25`, Zero `src/` or `009` Migration Edits)
- Audited every store across `venture/product/` (migrations `001`–`008`, all 9 Durable Objects in `wrangler.jsonc`, `MonthlyCloseWorkflow`, `EVENTS_QUEUE`, Cron, R2 `RECEIPTS_BUCKET`, rate-limiter/caches, structured logs, AI Gateway, MCP server, WhatsApp webhook, bank-feed webhook, and model providers) and documented them in [`venture/product/docs/stores.md`](../venture/product/docs/stores.md), flagging **6 concrete gaps** to close in Phase 2:
  1. Shared `WEBHOOK_SIGNING_SECRET` on `/worker/webhooks/bank-feed` and missing per-company connector credentials store (`company_connectors`).
  2. Chapter 35 injected-invoice gap: `POST /api/v1/expenses` currently passes only `rawBody.note` to `detectCrossTenantSpoof()` (not `attachment.extractedText`, decoded `attachment.contentBase64`, or `supplier`), and `/channels/whatsapp` does not scan attachments / `org_*` IDs.
  3. Missing tenant-guarded R2 read helper (`GET /api/v1/receipts` with `org:<orgId>:` prefix & path-traversal check) and verified R2 prefix purge.
  4. Missing `cf-aig-metadata` (`orgId`, `correlationId`) and `cf-aig-skip-cache: "true"` on non-public AI Gateway requests in `src/router/index.ts`.
  5. Rate-limiter cache keys (`_rate_limit_windows.bucket_key`) missing explicit `org:<orgId>:` tenant prefix.
  6. Append-only SSoR `case_records` (`002`) and DSoR `dsor_audit_decisions` (`001`) lack separate erasable personal-content tables (`case_record_personal_content`, `dsor_personal_content`), append-only `erasure_records`, `deletion_lineage_records`, and DO/R2/AuthDoor purge & verification endpoints.
- Authored failing-first test suites (before any `src/` or `009` migration edits) and wired `test/cross-tenant/` globs into `venture/product/vitest.config.ts`:
  - `venture/product/test/cross-tenant/step30-cross-tenant.workers.test.ts` (`XTEN-01`..`XTEN-06`)
  - `venture/product/test/cross-tenant/step30-neon-walls-and-erasure.contract.test.ts` (`XTEN-NEON-01`..`XTEN-NEON-03`)
- **Founder Decisions Locked (`Who Decided: Me`, `2026-12-25`):** Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) — `14-day` inactive review draft TTL, immediate deletion on explicit request (`7-business-day` SLA) or `90-day` post-cancellation grace for conversations & R2 receipts, immediate personal-content erasure + appended immutable `erasure_record` with `6-year` anonymized SSoR/DSoR retention *(draft citing ITO 2001 s.174 for ACCA/lawyer sign-off)*, immediate credential/WhatsApp/API-key revocation, `90-day` metadata log retention, `DEBT-03`/`DEBT-07` deferred on Sprint 3 triggers, and synthetic deletion dry-run on Neon `dev`.
- **Verified Phase 1 Failing-First Runs (Every Command Run Separately, `$0.00`, Zero `src/` or `009` Migration Edits):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product test -- --project workers test/cross-tenant/step30-cross-tenant.workers.test.ts`: **FAIL RED (`exit 1`, `5 failed | 1 passed (6)`)** — `XTEN-01` (`404` vs `201` missing `/api/v1/connectors`), `XTEN-02` (**real gap caught:** `200` vs `403` on injected invoice in `POST /api/v1/expenses`), `XTEN-03` (`404` vs `200` missing tenant-guarded `GET /api/v1/receipts`), `XTEN-04` (`cf-aig-metadata` `null` in `buildWorkersAiGatewayRequest`), `XTEN-05` (`PASS` — existing Workflows/Coordinator/API-key/PlatformControlDO walls hold), `XTEN-06` (`404` vs `201` missing connector/deletion/erasure endpoints).
  - `npm --prefix venture/product test -- --project contract test/cross-tenant/step30-neon-walls-and-erasure.contract.test.ts` *(live Neon `dev`)*: **FAIL RED (`exit 1`, `3 failed | 0 passed (3)`, clean `afterAll`)** — `XTEN-NEON-01` (`Missing table company_connectors from migration 009`), `XTEN-NEON-02` (`relation "company_connectors" does not exist`), `XTEN-NEON-03` (`relation "case_record_personal_content" does not exist`).

---

## Phase 2: Additive Migration `009`, Closed Tenant Walls, Per-Company Connectors, Deletion Scripts & Full Green Verification (`2026-12-25`, `$0.00`)
- Added idempotent additive migration [`venture/product/src/dsor/migrations/009_step30_tenant_walls_and_deletion.sql`](../venture/product/src/dsor/migrations/009_step30_tenant_walls_and_deletion.sql) creating `company_connectors`, `case_record_personal_content`, `dsor_personal_content`, `erasure_records`, and `deletion_lineage_records` with Forced RLS (`NOBYPASSRLS` role `ledger_desk_app`), composite `(org_id, ...)` indexes (`DEBT-13` parity), hashed-only `secret_hash` check, and append-only `BEFORE UPDATE/DELETE` triggers (`ERASURE-APPEND-01`, `LINEAGE-APPEND-01`) while preserving `001`–`008` and existing `case_records`/`dsor_audit_decisions` immutability triggers untouched.
- Built standalone modules honoring locked `debt-plan.md` bridges (`DEBT-03` & `DEBT-07` deferred on Sprint 3 triggers):
  - [`venture/product/src/connectors/index.ts`](../venture/product/src/connectors/index.ts): per-company connector schemas/secret helpers + `assertR2KeyBelongsToOrg()` blocking cross-org keys and `..` / `%2e` path traversal.
  - [`venture/product/src/deletion/limits.ts`](../venture/product/src/deletion/limits.ts) & [`venture/product/src/deletion/index.ts`](../venture/product/src/deletion/index.ts): platform-admin-gated conversation & company deletion orchestrators across R2 (`org:<orgId>:*`), `PiLedgerWorker`, `ReviewDraftDO`, `PlatformControlDO`, `ApiKeyDirectoryDO`, `CompanyCoordinatorDO`, `AuthDoorDO`, and `OrgProcessStoreDO` append-only personal-content erasure + lineage proof.
  - Closed all 6 flagged gaps from `stores.md`: per-company `/api/v1/connectors` + per-company bank-feed HMAC verification (`src/index.ts`, `src/platform/platform-do.ts`), Chapter 35 injected-invoice scanning across `POST /api/v1/expenses` (`attachment.extractedText`, decoded `contentBase64`, `supplier`, `note`), `src/auth/tenant.ts` (`from/for/to/of/transfer from/pay from company`), and `/channels/whatsapp` attachment/`org_*` scanning, tenant-guarded `GET /api/v1/receipts`, `cf-aig-metadata` + `cf-aig-skip-cache` in `src/router/index.ts`, and `org:<orgId>:` rate-limiter keys in `src/api/api-keys.ts`.
- Built runnable CLI deletion scripts [`venture/product/scripts/delete-conversation.ts`](../venture/product/scripts/delete-conversation.ts) and [`venture/product/scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts) (`npm run delete:conversation` / `npm run delete:company`), drafted [`venture/product/docs/deletion.md`](../venture/product/docs/deletion.md) with founder-locked retention periods and honest boundaries, and wired `test/cross-tenant/` into [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).
- **Verified Phase 2 Green Results (Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`009_step30_tenant_walls_and_deletion.sql` applied cleanly to Neon `dev`)**
  - `npm --prefix venture/product test -- --project workers test/cross-tenant/step30-cross-tenant.workers.test.ts`: **PASS (`exit 0`, `6 / 6` passed)**
  - `npm --prefix venture/product test -- --project contract test/cross-tenant/step30-neon-walls-and-erasure.contract.test.ts`: **PASS (`exit 0`, `3 / 3` passed)**
  - `npm --prefix venture/product test -- --project workers`: **PASS (`exit 0`, `14 / 14` files, `116 / 116` tests passed)**
  - `npm --prefix venture/product test -- --project contract`: **PASS (`exit 0`, `8 / 8` files, `49 / 49` tests passed, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`exit 0`, `20 / 20`, target `>= 18 / 20`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`exit 0`, `found 0 vulnerabilities`)**
  - `npm --prefix venture/product run delete:conversation -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`exit 0`, `verified: true`, `appendOnlyHistoryPreserved: true`, `erasureId: ers_conv_1798200298407_780`, `lineageId: lin_conv_1798200298407_780`, 4 Neon stores verified `afterCount: 0`, 1 SSoR `case_records` + 1 DSoR `dsor_audit_decisions` preserved, throwaway synthetic org cleaned up)**
  - `npm --prefix venture/product run delete:company -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`exit 0`, `verified: true`, `appendOnlyHistoryPreserved: true`, `erasureId: ers_comp_1798200299306_135`, `lineageId: lin_comp_1798200299306_135`, 23 Neon stores verified `afterCount: 0` incl. `case_record_personal_content`, `dsor_personal_content`, `company_connectors`, `whatsapp_links`, `api_keys`, `chart_of_accounts`, `company_members`, Better Auth tables; 1 SSoR + 1 DSoR preserved; 5 honest `notDeleted` boundaries recorded; throwaway synthetic org cleaned up)**

---

## Security-Reviewer Challenge (Co-Founder Role-Play, `2026-12-25`)
- **Q1 (Cross-Tenant Walls Across Non-Postgres Stores):** Defended with exact test & record citations — `XTEN-01` & `XTEN-NEON-01`/`02` (per-company `company_connectors` Forced RLS + per-shop bank-feed HMAC), `XTEN-02` (Chapter 35 injected-invoice blocked `403` across `/api/v1/expenses`, `/api/v1/worker/messages`, and `/channels/whatsapp`), `XTEN-03` (R2 `assertR2KeyBelongsToOrg()` blocking cross-org keys & `..`/`%2e` traversal), `XTEN-04` (AI Gateway `cf-aig-metadata` + `cf-aig-skip-cache: true`), `XTEN-05` (Workflows, Coordinators, `PlatformControlDO`, `ApiKeyDirectoryDO` `org:<orgId>:` rate-limit buckets), `stores.md`, and CI enforcement.
- **Reviewer Pushback & Founder Call (`Who Decided: Me`):** Reviewer flagged that `POST /worker/webhooks/bank-feed` still falls back to legacy `WEBHOOK_SIGNING_SECRET` when a shop has not yet registered a per-company connector. Founder locked a **hard pre-production-deploy rail** in `venture/docs/decision-log.md` to gate that fallback strictly behind `ENABLE_LEGACY_TEST_ROUTES` before Shop #1 goes live (fail closed in production while keeping Step 19 synthetic tests green today).
- **Q2 (Deletion Proof, Append-Only Erasure & Honest Limits):** Defended with `009_step30_tenant_walls_and_deletion.sql`, `XTEN-06`, `XTEN-NEON-03`, both Neon `dev` dry-run lineage IDs (`ers_comp_1798200299306_135` / `lin_comp_1798200299306_135` and `ers_conv_1798200298407_780` / `lin_conv_1798200298407_780`), and all 5 honest non-deletable boundaries in `venture/product/docs/deletion.md`.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-25` — End-of-Step Audit, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, All Green Locally):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`009_step30_tenant_walls_and_deletion.sql` applied cleanly to Neon `dev`; auto-discovered in `.github/workflows/ci.yml`)**
  - `test/cross-tenant/step30-cross-tenant.workers.test.ts`: **PASS (`5 failed | 1 passed` red → `6 / 6` green)**
  - `test/cross-tenant/step30-neon-walls-and-erasure.contract.test.ts` *(live Neon `dev`)*: **PASS (`3 failed` red → `3 / 3` green)**
  - Full `workers` suite: **PASS (`14 / 14` files, `116 / 116` tests)**
  - Full `contract` suite *(live Neon `dev`)*: **PASS (`8 / 8` files, `49 / 49` tests, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20`, target `>= 18 / 20`, `$0.00`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `npm --prefix venture/product run delete:conversation -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`verified: true`, `appendOnlyHistoryPreserved: true`, 4 stores `1 → 0`)**
  - `npm --prefix venture/product run delete:company -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`verified: true`, `appendOnlyHistoryPreserved: true`, 23 Neon stores `afterCount: 0`, 5 honest `notDeleted` boundaries)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness — `9.6 / 10`:** All 6 flagged store gaps from `stores.md` proved red-before-green and closed cleanly (`6/6` Workers cross-tenant, `3/3` Neon `009` contract, `116/116` full Workers, `49/49` full contract, `20/20` MCP eval); bare-word `"company"` false positive on supplier names (`MCP-TENANT-05` / `SCR-TENANT-06`) was caught by the full regression run and fixed surgically without weakening `XTEN-02`; both CLI deletion scripts proved `verified: true` & `appendOnlyHistoryPreserved: true` on Neon `dev` with zero leftover synthetic rows; `.github/workflows/ci.yml` runs `test/cross-tenant/` on every push/PR. *(Gap `-0.4`: Hosted GitHub Actions PR run on `step-30-tenant-walls-and-deletion` is pending the founder's branch/PR workflow.)*
  2. **Safety, Tenant Isolation & Privacy — `9.7 / 10`:** Forced RLS (`NOBYPASSRLS` `ledger_desk_app`) + composite `(org_id, ...)` indexes + append-only `ERASURE-APPEND-01`/`LINEAGE-APPEND-01` triggers verified on all 5 new `009` tables while `001`/`002` append-only triggers remain untouched; Chapter 35 injected-invoice attack blocked `403` across expenses, worker messages, and WhatsApp; R2 prefix + path-traversal blocked `403`; AI Gateway `cf-aig-metadata` + `cf-aig-skip-cache: true` enforced; per-company connectors isolated; rate-limiter buckets tenant-prefixed; `.dev.vars` verified untracked (`git ls-files` empty); zero secrets, zero PII, zero real `PILOT-01` data, zero academy-owned file edits, zero Git write commands. *(Gap `-0.3`: Legacy `WEBHOOK_SIGNING_SECRET` fallback when no per-company connector exists is logged as a hard pre-prod rail behind `ENABLE_LEGACY_TEST_ROUTES`, and `DEBT-03`/`DEBT-07` remain deferred per locked Sprint 3 triggers.)*
  3. **Clarity for a Reader — `9.5 / 10`:** Crisp `stores.md` covering every Neon table, all 9 DOs, Workflows, Queues, R2, AI Gateway, and channels; honest `deletion.md` reconciled with `privacy-notice.md` and `decision-log.md`; full security-reviewer challenge and synthetic lineage proofs logged. *(Gap `-0.5`: Founder's solo closeout entries — Practice Questions score, What I Would Do Differently, and 3-line Reflection — are pending human completion before opening the PR.)*
- **Still Open / Could Not Verify Locally (Honest Status per `SUBMITTING.md` §4):**
  1. Founder solo entries in `NOTES.md`: Practice Questions (`?/10` + missed domains), *What I Would Do Differently*, and 3-line Reflection.
  2. Founder Git actions: commit on branch `step-30-tenant-walls-and-deletion`, open PR into protected `main`, verify hosted **Ledger Desk CI** (`001`–`009` on ephemeral `postgres:16` + `test/cross-tenant/`) passes green, merge PR, and tag/push `step-30-done`.
  3. Carried-forward pending gates (`SUBMITTING.md` §4): Step 29 live open-weight Promptfoo run (`$0.00` freeze), Step 24/26/27 live-pilot & external ACCA/lawyer reviews (including confirming our draft 6-year Pakistan ITO 2001 s.174 retention baseline), and pre-production rails (`DEBT-03`, `DEBT-07`, and gating the legacy `WEBHOOK_SIGNING_SECRET` fallback behind `ENABLE_LEGACY_TEST_ROUTES`).

---

## What I Would Do Differently
- Next time I would design per-company connector credentials and the full cross-tenant attachment scan (`extractedText` and `contentBase64`) up front instead of letting a legacy shared `WEBHOOK_SIGNING_SECRET` fallback linger until the security review.

---

## Practice Questions (Unassisted)
- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Separating erasable personal content (`case_record_personal_content` / `dsor_personal_content`) from append-only audit tables lets us honor deletion requests with verifiable lineage (`afterCount: 0`) without ever rewriting SSoR/DSoR history.
- **Hard:** Catching the real Chapter 35 injected-invoice gap (`XTEN-02`) and staying honest about the 5 things we cannot delete (Meta/WhatsApp copies, AI hosts, 90-day logs, 6-year statutory records, and immutable erasure/lineage proofs).
- **Next on my own:** Open a PR from `step-30-tenant-walls-and-deletion` into protected `main`, wait for hosted CI (`001`–`009` + `test/cross-tenant/` on `postgres:16`) to turn green, merge, and tag `step-30-done`—keeping the Step 24/26/27 live-pilot gates and the Step 29 live open-weight run honestly `[ ] pending`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `17b6761`, `step-29-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-30-tenant-walls-and-deletion/NOTES.md`
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic test fixtures)*
- [x] `stores.md` lists every store with its tenant key and deletion method *(authored in `venture/product/docs/stores.md`)*
- [x] The cross-tenant suite covers every store and runs in CI; every later step keeps it passing *(verified `6/6` workers + `3/3` Neon contract; wired into `vitest.config.ts` and `.github/workflows/ci.yml`)*
- [x] The injected-invoice attack from Chapter 35's story fails, with a test *(verified by `XTEN-02` across `/api/v1/expenses`, `/api/v1/worker/messages`, and `/channels/whatsapp`)*
- [x] Deletion works with a lineage record and verification, and `deletion.md` says honestly what it can't delete *(verified by `XTEN-06`, `delete:conversation -- --synthetic-dry-run`, `delete:company -- --synthetic-dry-run`, and `venture/product/docs/deletion.md`)*
- [x] Deleting a customer erases the personal content in the case files and the door's records without rewriting their history: an erasure record is appended, with a test *(verified by `XTEN-06` and `XTEN-NEON-03`)*
- [x] Tenant isolation: each customer's connectors use its own credentials, with a test *(verified by `XTEN-01` and `XTEN-NEON-02`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1: `9.6 / 9.7 / 9.5` logged with evidence + founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(logged `2026-12-25`, `Who Decided: Me` — retention schedule, append-only erasure architecture, debt-bridge scope & pre-prod bank-feed fallback rail)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-30-done` and pushed *(held until branch PR merges green on `main`; Step 24/26/27 live-pilot gates and Step 29 live open-weight run remain honestly `[ ] pending` per `SUBMITTING.md` §4)*
