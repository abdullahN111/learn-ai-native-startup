# Step 19: Workers Delegate, Workflows Execute — Notes

**Done when:** Done when `MonthlyClose` runs as a Cloudflare Workflow with stable IDs and `waitForEvent` two-level approvals, the append-only SSoR case file (`matters` + `case_records`) runs under Forced RLS and `NOBYPASSRLS` on Neon `dev`, signed webhooks + Cron + transactional outbox + Coordinator DO pass all failing-first Step 19 tests, `workflow.png` captures one full approved synthetic run, and my mechanism decision, practice score, and reflection are logged before tagging `step-19-done`.

---

## Step 15 Gate Alignment & Infra Boundary
- **Step 19 infra boundary (confirmed by founder):** 100% local (`wrangler dev` / Vitest Workers pool) + existing free-tier **Neon `dev` branch** only. Zero production deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants `org_synth_alpha` / `org_synth_beta`).
- **Step 18 carry-forwards bundled into Step 19 (confirmed by founder):**
  1. Single-transaction Section 21 batching in `NativeNeonLedgerAdapter` (cutting the `~22.3 s` remote Neon RTT measured in Step 18's `start_close_tieout`).
  2. Binding `ledgerSnapshotHash` into ACCA signed approval tokens so late edits auto-invalidate stale sign-off links.

---

## What I Did

### Phase 1 — Mechanism Decisions & Failing Tests First (Zero Step 19 Implementation Code)
- Logged final Step 19 mechanism choices in `venture/docs/decision-log.md` (`Who Decided: Me`) and recorded the Architecture Decision in `venture/product/CLAUDE.md` after co-founder challenge:
  - Interactive `record_expense` / `ask_books` → Worker DO (`Pi Durable`)
  - `MonthlyClose` & human waits → Cloudflare Workflow (`company:<companyId>:close:<yyyy-mm>`)
  - First-working-day kick-off → Thin Cron Trigger dispatcher (never synchronous close loops)
  - Signed bank/wallet webhooks & internal notifications → **Option 1** (Edge HMAC `<1 ms` + Postgres `outbox_events` + Cloudflare Queue + accept-once `processed_events` consumer + Cron orphan sweeper)
  - Budget, `(companyId, period)` locks & stop switch → **Option 3 Hybrid Coordinator DOs** (`company:<companyId>:coordinator` + tiny tenant-free `worker:global:coordinator`)
- Wrote **22 failing-first Step 19 tests** before modifying any file under `venture/product/src/`:
  - `venture/product/test/step19-workflows-handoff.test.ts` (`10 / 10` failing cleanly with HTTP `404`): `HANDOFF-01` (crash before start recorded), `WORKFLOW-02` (two-level `waitForEvent` approvals), `WORKFLOW-03` (review timeout ending in clear non-`FINAL` state), `WEBHOOK-04` (bad HMAC refused), `WEBHOOK-05` (duplicate webhook accept-once via Outbox + Queue), `CRON-06` (thin first-working-day dispatcher + orphan sweeper), `COORD-07` (Hybrid Coordinator DO stop switch + in-flight step completion + tenant isolation), `SSOR-RESUME-08` (fresh worker zero-history SSoR resume + email treated strictly as `reported` data), `TENANT-09` (cross-tenant workflow isolation), and `SNAPSHOT-10` (late ledger edit invalidating ACCA `ledgerSnapshotHash`).
  - `venture/product/test/contract/ssor-and-outbox-contract.test.ts` (`12 / 12` failing cleanly across `fake` and `native-neon`): `SSOR-ORIGIN-01`, `SSOR-TIMES-02`, `SSOR-APPEND-03`, `OUTBOX-ATOMIC-06`, `SSOR-TENANT-07`, and `DSOR-BATCH-08` (single-tx Section 21 DSoR batching).
- Verified `npm run typecheck` passed (`exit 0`) and all `22 / 22` new Step 19 tests failed cleanly; reviewed and committed Phase 1 before writing implementation code.

### Phase 2 — Workflow, SSoR Case File, Outbox/Queue/Cron, Hybrid Coordinator DOs & Step 18 Hardening
- Created `venture/product/src/dsor/migrations/002_step19_ssor_and_outbox.sql` (`matters`, append-only `case_records` with `BEFORE UPDATE`/`BEFORE DELETE` triggers + `REVOKE UPDATE, DELETE`, `outbox_events`, `processed_events`, Forced RLS + `NOBYPASSRLS` grants for `ledger_desk_app`), updated `src/dsor/migrate.mjs` to apply sorted migrations idempotently, and ran `npm run db:migrate` cleanly on Neon `dev` (`MIGRATE=0`).
- Implemented `venture/product/src/ssor/` (`types.ts`, `adapters/fake.ts`, `adapters/native-neon.ts`, `index.ts`) enforcing server-assigned origins (`observed` / `confirmed` / `reported` / `inferred`), dual timestamps (`effectiveAt` / `recordedAt`), superseding corrections, atomic matter+outbox transactions, and accept-once event consumption.
- Implemented both Step 18 carry-forwards:
  - **Single-transaction Section 21 batching** (`runInTransaction` on `LedgerPort`, `DsorDoor`, `FakeLedgerAdapter`, and `NativeNeonLedgerAdapter`) — proven live on Neon `dev` (`DSOR-BATCH-08`: `1` transaction per `post_entry`, `4.49 s` live vs. 6 separate transactions previously).
  - **`ledgerSnapshotHash` binding on ACCA signed tokens** (`computeLedgerSnapshotHash` + `ApprovalTokenPayloadSchema` in `src/approvals/signed-links.ts`) — proven via `SNAPSHOT-10` (`409 Conflict` when a late bank-feed edit mutates the period ledger after the ACCA token was issued).
- Implemented `MonthlyCloseWorkflow` (`src/workflows/monthly-close.ts`), `OrgProcessStoreDO` (`src/workflows/org-process-store.ts`), Hybrid Coordinator DOs (`CompanyCoordinatorDO` + tenant-free `GlobalCoordinatorDO` in `src/coordinator/index.ts`), Edge HMAC webhook verifier & first-working-day calendar check (`src/webhooks/bank-feed.ts`), Queue consumer + Cron `scheduled()` handlers in `src/index.ts`, and `v2` DO/Workflow/Queue/Cron bindings in `wrangler.jsonc`.
- Ran one complete approved synthetic `MonthlyClose` flow (`company:org_synth_alpha:close:2026-11`, `matterId: mat_ef842ead771d4f`) against live local `wrangler dev` via `npm run demo:step19` (`scripts/run-step19-workflow-dev.mjs`), capturing all 6 completed workflow steps and 4 append-only SSoR records in `step-19-workers-delegate-workflows-execute/workflow.png` (`89,801` bytes, visually verified).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-23` — Pre-Polish Audit)
- **Correctness — `9.3 / 10`:**
  - *Evidence:* Phase 1 failing tests committed before `src/` code; `002_step19_ssor_and_outbox.sql` applied cleanly (`MIGRATE=0`); `64 / 64` tests passing (`22/22` Step 19 across Workers + `fake` + live Neon `native-neon`, `39/39` Step 18 regression, `3/3` Step 16 Pi Durable regression); `npm run typecheck` exit `0`; `workflow.png` captured live from `wrangler dev` showing all 6 steps `done` and 4 SSoR records.
  - *Gaps caught in Round 1:*
    1. `POST /worker/coordinator/stop` and `/worker/coordinator/global/stop` in `src/index.ts` did not block `staff` role callers with `403`.
    2. Local SQLite `_step19_case_records` in `OrgProcessStoreDO` lacked SQLite `BEFORE UPDATE`/`BEFORE DELETE` `RAISE(ABORT)` triggers matching Neon Postgres `002_step19_ssor_and_outbox.sql`.
    3. SSoR owner-review summary in `OrgProcessStoreDO` omitted item-level `externalId->classification` pairs, reducing audit clarity on zero-history resume.
    4. `package.json` lacked a `demo:step19` npm script and `venture/product/docs/sessions/log.md` had not yet recorded Step 19 sessions.
- **Safety, Tenant Isolation & Privacy — `9.6 / 10`:**
  - *Evidence:* `0` direct `pg`/Neon imports across `src/tools/*.ts`, `src/workflows/*.ts`, `src/coordinator/*.ts`, and `src/webhooks/*.ts`; `venture/product/.dev.vars` verified git-ignored (`.gitignore:4`); `0` secrets, connection strings, PII, or real `PILOT-01` financials across all Step 19 files; `0` academy-owned files modified; Forced RLS + `NOBYPASSRLS` (`ledger_desk_app`) + blocked `UPDATE`/`DELETE` on `case_records` proven live on Neon `dev`.
- **Clarity for a Reader — `9.5 / 10`:**
  - *Evidence:* Mechanism decisions recorded transparently in `decision-log.md` (`Who Decided: Me`) and `venture/product/CLAUDE.md`; crisp visual capture in `workflow.png` showing stable ID, `startCount: 1`, `ledgerSnapshotHash`, step timestamps, and SSoR origins.

### Round 2 Review (`2026-12-23` — Post-Fix Final Check)
- **Correctness — `9.8 / 10`:** Applied all 4 Round 1 fixes (`403` blocking `staff` on stop-switch routes, SQLite `BEFORE UPDATE`/`DELETE` append-only triggers on `_step19_case_records`, item-level Suspense classifications in SSoR owner-review summaries, `demo:step19` script in `package.json`, and Step 19 session entries in `venture/product/docs/sessions/log.md`), then re-verified the entire Round 2 suite: `TYPECHECK=0`, `WORKERS=0` (`10/10` Step 19 + `19/19` Step 18), `W16=0` (`3/3` Step 16 Pi Durable), and `CONTRACT=0` (`12/12` Step 19 + `20/20` Step 18 across `fake` and live Neon `native-neon`) = **`64 / 64` tests green**.
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Re-confirmed `0` direct `pg` imports in `src/tools/`, `src/workflows/`, `src/coordinator/`, `src/webhooks/`; `.dev.vars` git-ignored; `0` secrets/PII/real `PILOT-01` data; stop-switch routes restricted to `owner` / `reviewer:expert`; both Neon Postgres and DO SQLite enforce append-only `case_records` via triggers.
- **Clarity for a Reader — `9.8 / 10`:** Every claim in `NOTES.md`, `decision-log.md`, `venture/product/CLAUDE.md`, `sessions/log.md`, and `workflow.png` traces directly to verified code and passing tests.

**Still open / scheduled for later steps:**
- Strip test-only HTTP simulation flags (`simulateCrashBeforeStartRecorded`, `simulateDropQueueSend`) from public schemas or gate strictly to internal DO test hooks before staging/production deploys (Step 20/24 security review).
- Replace `x-test-auth-*` dev headers with real Better Auth + `organization()` session & OAuth PKCE verification and wire WhatsApp Cloud API intake + Hyperdrive pooling (Step 20).
- Keep production Cloudflare deploys frozen until Step 15 Triggers 3 (`PKR 3,500`) and 4 (written ACCA quote + timed logs) clear.

---

## What I Would Do Differently
I would batch DSoR Section 21 Postgres queries into a single transaction from day one rather than waiting for Step 19 to fix ~22.3s remote Neon RTTs. I would also add `ledgerSnapshotHash` binding on ACCA approval tokens right when building signed links in Step 18 so late edits could never pass against an old approval link.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Separating the Pi Durable chat DO, the `MonthlyClose` Cloudflare Workflow (`waitForEvent` two-level approvals + stable IDs), the append-only SSoR case file (`matters` + `case_records` under Forced RLS), the Outbox + Queue + Cron sweeper, and the Hybrid Coordinator DO keeps every failure mode contained and makes long human waits cost ~$0.
- **What was hard and how I got past it:** Getting `MonthlyCloseWorkflow`, `002_step19_ssor_and_outbox.sql` Forced RLS, single-transaction DSoR batching, and Windows path quoting in local `wrangler dev` to all line up cleanly; I got past it by isolating the failing tests first, running all 64/64 checks across `fake` and live Neon `dev`, and visually verifying `workflow.png`.
- **What I will learn next on my own:** How to connect real multi-tenant intake/WhatsApp channels and production-grade Hyperdrive pooling cleanly in Step 20+, and how to keep operational monitoring tight once Triggers 3 & 4 clear.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(confirmed)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-19-workers-delegate-workflows-execute/NOTES.md` *(Phase 1 failing tests committed; final Step 19 build pending founder commit in GitHub Desktop)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `0` hits across all Step 19 files; `venture/product/.dev.vars` verified git-ignored)*
- [x] Your main business process runs as a Workflow with a stable ID built from the company and period *(`MonthlyCloseWorkflow` with stable ID `company:<companyId>:close:<yyyy-mm>`; `WORKFLOW-02`, `WORKFLOW-03`, and live `workflow.png` verified)*
- [x] Each matter has an append-only case file (SSoR): every record has an origin assigned by the server and two times, corrections supersede rather than edit, and every decision was recorded before its action *(`002_step19_ssor_and_outbox.sql` + `src/ssor/` + `OrgProcessStoreDO` append-only triggers; `SSOR-ORIGIN-01`, `SSOR-TIMES-02`, `SSOR-APPEND-03` green on `fake` and live Neon `native-neon`)*
- [x] A test proves a new worker with no chat history resumes a matter correctly from its case file, and that text from an email is stored as reported data, never followed as an instruction *(`SSOR-RESUME-08` green)*
- [x] A test proves that a restart between "started" and "written down" never starts the process twice *(`HANDOFF-01` green, `startCount === 1`)*
- [x] Web events are signature-checked and accepted once, with tests *(`WEBHOOK-04`, `WEBHOOK-05`, `OUTBOX-ATOMIC-06`, `CRON-06` green)*
- [x] The coordinator holds a budget, locks and a stop switch, with a test for the stop switch *(Hybrid `CompanyCoordinatorDO` + tenant-free `GlobalCoordinatorDO`; `COORD-07` green)*
- [x] Tenant isolation: the process ID, the lock and every event carry the company, and a test proves an event for one company can't start or change another company's process *(`TENANT-09`, `COORD-07`, and live Neon Forced RLS `SSOR-TENANT-07` green)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Option 1 Outbox+Queue+Cron Sweeper, Option 3 Hybrid Coordinator DOs, and thin Cron dispatcher logged with `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-19-done` and pushed *(pending founder commit, tag, and push in GitHub Desktop)*
