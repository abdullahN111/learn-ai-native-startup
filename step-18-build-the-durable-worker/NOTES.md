# Step 18: Build the Durable Worker — Notes

**Done when:** Done when the Slice A Pi Durable worker passes all 13 `spec.md` failure tests, `src/dsor/` passes the shared contract + cross-tenant isolation tests identically on both `native-neon` (Forced RLS, `NOBYPASSRLS`, append-only audit) and `fake` adapters, signed approval links and local R2 receipts work end-to-end, `cost-report.md` prices 50 synthetic jobs against our cost model, and my review/decisions/reflection are logged before tagging `step-18-done`.

---

## Step 15 Gate Alignment Note
- `PILOT-01` Trigger 3 (`PKR 3,500`) remains pending clearance and Trigger 4 (written ACCA quote + timed logs) remains pending final entry.
- **Step 18 infra boundary (confirmed by founder):** Keep all Cloudflare production deploys frozen until Triggers 3 & 4 clear; keep R2 100% local via Wrangler/Miniflare R2 bindings; provision a **free-tier Neon `dev` branch** (connection string strictly in git-ignored `venture/product/.dev.vars`) for Phase 2+ so `native-neon` proves real Postgres Forced RLS, `NOBYPASSRLS`, and append-only audit grants against `fake`. Zero PII, zero real `PILOT-01` data — 100% synthetic data (`org_synth_alpha` / `org_synth_beta`).

---

## What I Did

### Phase 1 — Failing Tests First (Zero Worker Implementation Code, Zero Cloud Deploys)
- Read `AGENTS.md`, `step-18-build-the-durable-worker/README.md`, `venture/CLAUDE.md`, `venture/product/CLAUDE.md`, `venture/product/spec.md`, `venture/product/docs/architecture.md`, `venture/product/docs/sessions/template.md`, `venture/ksor/build.lock.json` (20 `stable` admitted rules), and installed `node_modules/@earendil-works/pi-durable/README.md`.
- Created failing tests before writing any Step 18 worker or DSoR implementation code:
  - `venture/product/test/step18-durable-worker.test.ts` — covers one Durable Object per conversation (`company:<companyId>:conversation:<conversationId>`), all 13 failure cases from `venture/product/spec.md`, crash-after-posting idempotency (`api.memo()` + DSoR), two simultaneous messages in one conversation, signed expiring approvals (`approve`, `reject`, `expired`, tampered token, owner self-approval refusal, `$0` hibernation across DO eviction), `record_expense` with R2 receipts (unreadable asks, duplicate hash/tuple flags, KSoR Rule 07 petty-cash tolerance, approval threshold wait, prompt injection treated strictly as data), and admitted-only KSoR rule citations.
  - `venture/product/test/contract/dsor-contract.test.ts` — DSoR Section 21 pipeline tests named after DSoR requirement IDs (`DSOR-PIPE-01` through `DSOR-TENANT-10`) plus shared contract & cross-tenant isolation tests parameterized over both `fake` and `native-neon` adapters.
- Verified `npm run typecheck` passes (`exit 0`, strict mode) and all `39 / 39` new Step 18 tests (`19` worker/spec failure tests + `20` DSoR contract & cross-tenant tests across `fake` and `native-neon`) fail cleanly before any implementation code exists. Committed Phase 1 at `7a9ee53`.

### Phases 2–4 — Durable Worker, DSoR Governed Door, Single-Definition Tools & Live Neon Forced RLS
- Installed `pg` and `@types/pg`, added `db:migrate` and `bench:50` scripts, and bound local R2 (`RECEIPTS_BUCKET`) in `venture/product/wrangler.jsonc`.
- Built the admitted-only KSoR loader (`venture/product/src/ksor/admitted-rules.ts`) reading strictly the `20` `stable` rules from `venture/ksor/build.lock.json` (`draftsAdmitted: 0`) with `{ ruleId, version }` citations on every decision.
- Built the DSoR governed door (`venture/product/src/dsor/`): exact `BigInt` minor-unit (`paisa`) money (`money.ts`), Section 21 command pipeline (`pipeline.ts`), `LedgerPort` (`types.ts`), `fake` + `native-neon` + `do-sqlite` adapters, PG 16+ Forced RLS + `NOBYPASSRLS` (`ledger_desk_app`) + append-only audit migration (`migrations/001_step18_dsor_and_worker.sql`), and `migrate.mjs`.
- Built single-definition Slice A tools (`venture/product/src/tools/` — `query_monthly_close_summary`, `ask_books`, `record_expense`, `start_close`, `record_owner_answer`, `approve_or_reject_close`) calling only `src/dsor/` (`0` direct `pg`/Neon imports verified statically) so Step 21's MCP server reuses them directly.
- Built Web Crypto HMAC-SHA256 signed expiring approval links (`src/approvals/signed-links.ts`), versioned worker instructions (`src/instructions/ledger-desk-v1.ts`), and upgraded `PiLedgerWorker` (`src/pi-worker.ts`) with `company:<orgId>:conversation:<conversationId>` DO naming, `onWake` alarm hibernation at `$0`, `api.memo()` before DSoR side effects, per-DO message serialization, and internal-only test crash hook (zero crash flags on Step 18 HTTP schemas).
- Applied `001_step18_dsor_and_worker.sql` to Neon `dev` branch (`npm run db:migrate`, `MIGRATE=0`) and verified **`39 / 39` Step 18 tests green** (`19/19` `workers` DO + spec failure tests, `10/10` `fake` DSoR contract tests, `10/10` live Neon Postgres `native-neon` Forced RLS + append-only audit tests — zero Phase 1 tests modified) plus `3/3` Step 16 Pi Durable regression tests and `npm run typecheck` (`exit 0`).

### Phase 5 — 50 Synthetic Jobs on Neon Dev & Cost Report
- Ran 50 synthetic Slice A jobs live against Neon Postgres `dev` (`npm run bench:50`, `runId: bench50-mxz2h416`, `0` errors, `107.89 s` wall clock) across `record_expense` (15 receipt + 10 petty/edge), `ask_books` (10), `start_close` (10), and `approve_or_reject_close` (5).
- Wrote `venture/product/docs/cost-report.md`: 50-job total `$0.09539` (`PKR 26.33`, avg `PKR 0.527/job` `estimated` on Paid-Tier `gemini-3.5-flash-lite` + marginal infra). Compared against Step 13 (`PKR 1,213.94/close`), total direct cost drops `-20.5%` to `PKR 965.09/close` at 300 rows (`72.4%` Contribution I @ `PKR 3,500`) and `PKR 878.28/close` at Month-1 42-row scale (`74.9%`), while human ACCA review (`PKR 833.33` `guessed`, Trigger 4 pending) remains `86%–95%` of direct cost.
- Updated `venture/toolkit/cost-model/model.ts` & `model.test.ts` with `STEP18_PRICES` and `STEP18_MEASURED_MONTHLY_CLOSE_INPUT` while keeping Step 13's `BASELINE_MONTHLY_CLOSE_INPUT` and Tests 1–4 intact.

### Phase 7 — Co-Founder Design Debate & Option B TTL Update
- Debated uniform 72-hour approval link TTLs against real shop-owner WhatsApp delays and ACCA sign-off exposure, decided **Option B — Split TTLs by role** (`7 days` for Owner Suspense check-ins; `48 hours` for ACCA close & `> Rs. 50,000` approvals; logged `ledgerSnapshotHash` binding for Step 19/20) in `venture/docs/decision-log.md` (`Who Decided: Me`), passed both non-technical understanding checks (crash-after-post idempotency and weekend `$0` hibernation + unauthorized approval refusal), and updated the TTL constants in `src/tools/start-close.ts` and `src/tools/record-expense.ts`.

---

## Lesson 33.8 Manual Review (Founder Check)
Checked `venture/product/src/` by hand against the five mistakes in Lesson 33.8:
1. **Idempotency / double side effects:** Covered — `api.memo()` persists the idempotency key in Pi Durable SQLite and `src/dsor/` claims DB uniqueness (`dsor_intents`) before any mutation or R2 upload.
2. **Tenant / authority checks:** Covered — `caller.orgId` is verified server-side, DB authority is re-checked under `NOBYPASSRLS` (`ledger_desk_app`) + Forced RLS, and `src/tools/` has zero direct `pg`/Neon imports.
3. **Blocking / expensive human waits:** Covered — `onWake` is restored to Cloudflare DO alarms (`ctx.storage.setAlarm` / `deleteAlarm`) for `$0` idle hibernation while waiting on owners or ACCA reviewers.
4. **Non-atomic / chatty DB round trips *(Real finding from Phase 5)*:** `start_close_tieout` opens separate Postgres transactions per DSoR pipeline step (~30 network RTTs/row over remote Neon TLS, averaging `22.3 s`). Scheduled for optimization in Steps 19/28 (batch one command's Section 21 queries into a single Postgres transaction + Cloudflare Hyperdrive).
5. **Test-only hooks / unredacted data:** Covered — `simulateCrashAfterTool` removed from Step 18 public HTTP schemas (crash test uses internal DO hook via `runInDurableObject` only); 100% synthetic data in Git; Paid-Tier / external redaction gate documented before any real `PILOT-01` data touches the worker.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-23` — Pre-Polish Audit)
- **Correctness — `9.2 / 10`:**
  - *Evidence:* Phase 1 failing tests committed at `7a9ee53` before any implementation code; all `39 / 39` Step 18 tests (`19/19` Workers/DO + `10/10` `fake` + `10/10` live Neon Postgres `native-neon`), `3 / 3` Step 16 Pi Durable regression tests, and `5 / 5` `venture/toolkit/cost-model` tests pass with strict `tsc --noEmit` (`exit 0`); `50 / 50` synthetic jobs completed live on Neon `dev` (`bench50-mxz2h416`, `107.89 s` wall, `0` errors) and compared line-by-line in `venture/product/docs/cost-report.md`; Option B split TTLs (`7 days` Owner / `48 hours` ACCA & `> Rs. 50,000`) logged in `decision-log.md` (`Who Decided: Me`) and applied in `src/tools/`.
  - *Gaps caught in Round 1:*
    1. `GET /worker/dsor/audit` queried `company:<orgId>:audit` without conversation DOs mirroring newly recorded audit decisions into it, so cross-conversation org audit queries would return `[]` locally.
    2. `scripts/run-50-jobs-dev.ts` reused fixed `SUPPLIER_SYNTH_01..15` names across repeated runs, causing subsequent runs against persistent Neon `dev` to hit duplicate detection on all 15 receipt jobs instead of testing 14 fresh posts + 1 intentional duplicate.
    3. `venture/product/docs/sessions/log.md` had not yet recorded Phase 6–8 decisions and Option B TTL code alignment.
- **Safety, Tenant Isolation & Privacy — `9.7 / 10`:**
  - *Evidence:* `0` direct `pg`/Neon imports across `venture/product/src/tools/*.ts`; `native-neon` enforces `SET LOCAL ROLE ledger_desk_app` (`NOBYPASSRLS`) + Forced RLS on all 9 tables + `REVOKE UPDATE, DELETE` and append-only triggers on `dsor_audit_decisions` (proven live by `DSOR-AUDIT-08` & `DSOR-TENANT-09`); `0` secrets/PII across all Step 18 files; `venture/product/.dev.vars` verified git-ignored; `0` academy-owned files touched; `simulateCrashAfterTool` absent from Step 18 public HTTP schemas.
- **Clarity for a Reader — `9.4 / 10`:**
  - *Evidence:* Clear `measured` / `estimated` / `guessed` provenance tables across `cost-report.md` and `venture/toolkit/cost-model/model.ts`, explicit DSoR requirement-ID test names (`DSOR-PIPE-01`..`DSOR-ADAPTER-10`), and transparent disclosure of the `22.3 s` remote Neon RTT finding and pending Step 15 Triggers 3–4.

### Round 2 Review (`2026-12-23` — Post-Fix Final Check)
- **Correctness — `9.7 / 10`:** Fixed all 3 Round 1 catches: mirrored conversation DSoR audit decisions into `company:<orgId>:audit` (with `INSERT OR IGNORE` idempotency in `DoSqliteLedgerAdapter`), scoped `scripts/run-50-jobs-dev.ts` supplier IDs per `runId` (14 fresh + 1 intentional duplicate), updated `venture/product/docs/sessions/log.md`, and re-verified full Round 2 suite (`PROD_TC=0`, `39/39` Step 18 tests, `3/3` Step 16 Pi Durable tests, `5/5` cost-model tests, `0` direct `pg` imports in `src/tools/`, `0` secret/PII hits).
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Confirmed `0` secret/PII hits across all Step 18 files, `venture/product/.dev.vars` git-ignored, `0` direct DB imports in `src/tools/`, live Postgres Forced RLS + `NOBYPASSRLS` + blocked audit `UPDATE`/`DELETE` re-verified green, and Option B split TTLs (`7d` Owner / `48h` ACCA) enforced in code.
- **Clarity for a Reader — `9.7 / 10`:** Every claim in `NOTES.md`, `cost-report.md`, `decision-log.md`, and `sessions/log.md` traces cleanly to a verified file, commit, run ID, or passing test.

**Still open / scheduled for later steps:**
- Single-transaction Section 21 batching + Cloudflare Hyperdrive to eliminate the `~22.3 s` remote Neon RTT overhead on `start_close_tieout` (scheduled for Steps 19/28).
- Binding `ledgerSnapshotHash` to ACCA signed approval tokens so late edits auto-invalidate old links (scheduled for Steps 19/20).
- Production Cloudflare deploy & real `PILOT-01` data processing stay frozen until Step 15 Triggers 3 (`PKR 3,500`) and 4 (written ACCA quote + timed logs) clear.

---

## What I Would Do Differently
I would batch each DSoR command's Section 21 Postgres queries into a single transaction from the start instead of opening separate transactions per step — our 50-job Neon dev run caught that `start_close_tieout` averaged ~22.3s over remote TLS. I would also split approval-link TTLs by role up front (7d Owner vs. 48h ACCA) instead of defaulting to one uniform 72h timer.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Splitting responsibilities cleanly — Pi Durable DO for `$0` hibernation and `api.memo()`, `src/dsor/` for governed writes/RLS/append-only audits, and KSoR-admitted rules only — keeps the worker crash-safe, auditable, and cheap (~PKR 0.53/job in AI + runtime), with human ACCA review remaining the real cost driver.
- **What was hard and how I got past it:** Getting `native-neon` running cleanly against real Postgres (Vitest Workers pool vs. Node 24 TLS, `NOBYPASSRLS`, Forced RLS, and `pg` role setup); I got past it by using the direct Neon `dev` URL, splitting `vitest.config.ts` into `workers` and `contract` projects, and verifying all 39/39 tests green.
- **What I will learn next on my own:** How to cut remote Neon latency by batching Section 21 transactions + adding Hyperdrive, bind `ledgerSnapshotHash` to ACCA approval tokens, and connect WhatsApp/real intake workflows cleanly in Steps 19–20.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(confirmed by founder)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-18-build-the-durable-worker/NOTES.md` *(Phase 1 failing tests committed at `7a9ee53`; final Step 18 build pending founder commit in GitHub Desktop)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `0` hits across all Step 18 files; `venture/product/.dev.vars` verified git-ignored)*
- [x] The worker runs on Pi Durable with one Durable Object per conversation, named from the company and conversation *(`company:<companyId>:conversation:<conversationId>`, `onWake` alarm hibernation restored)*
- [x] Every side effect is replay-safe with a saved key, and a test proves a crash after posting never posts twice *(`api.memo()` + DSoR `dsor_intents` uniqueness; `FC-07` verified green via real `ctx.abort()`)*
- [x] The approval waits through a signed, expiring link, with tests for approve, reject and expiry *(Web Crypto HMAC-SHA256, Option B `7d` Owner / `48h` ACCA TTLs, `$0` hibernation across `evictDurableObject`, `FC-05`/`FC-06`/`FC-13` green)*
- [x] You checked the five mistakes of 33.8 yourself, not Claude, and `NOTES.md` records what you found *(founder's manual 5-point audit logged above including the Phase 5 Neon RTT catch)*
- [x] `cost-report.md` prices fifty jobs and compares them with step 13 *(`venture/product/docs/cost-report.md`, `bench50-mxz2h416`, `50/50` live Neon `dev` jobs + `venture/toolkit/cost-model/` updated with `5/5` tests green)*
- [x] Tools reach the customer's records only through the governed door (DSoR), which records evidence for every action, with native-neon and fake adapters passing one contract test suite *(`0` `pg`/Neon imports in `src/tools/*.ts`; `20/20` contract + cross-tenant tests pass identically on `fake` and live Neon `native-neon`)*
- [x] The door records every decision before answering (refusals included) and an intent record before every side effect, the audit table can't be updated or deleted by the app, and its tests are named after the DSoR requirements they check *(`DSOR-PIPE-01`..`DSOR-ADAPTER-10`; `REVOKE UPDATE, DELETE` + triggers proven live under `ledger_desk_app`)*
- [x] An expense told in a message with a receipt is recorded through the door with the receipt as evidence, with tests for an unreadable receipt (it asks), a duplicate (it flags) and an amount over the threshold (it waits for approval) *(local R2 `org:<orgId>:receipts/...`, `FC-03`/`FC-04` + all 4 `record_expense` tests green)*
- [x] The worker uses only rules `ksor build` admitted, and each decision names the rule document and version it used *(`src/ksor/admitted-rules.ts` loads only the `20` `stable` rules from `venture/ksor/build.lock.json`, `draftsAdmitted: 0`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Option B Split TTLs by role logged with `Who Decided: Me`)*
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on my own
- [ ] Tagged `step-18-done` and pushed *(pending founder commit, tag, and push in GitHub Desktop)*
