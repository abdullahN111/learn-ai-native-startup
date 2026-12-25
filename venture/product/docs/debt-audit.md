# Technical Debt Audit — Ledger Desk (`venture/product/docs/debt-audit.md`)

**Date:** `2026-12-25`  
**Audit Scope:** Full read-only senior-engineer audit of `venture/product/` (74 files in `src/`, 7 SQL migrations `001`–`007`, 18 Vitest test suites, `evals/`, `scripts/`, `package.json`, `wrangler.jsonc`, `vitest.config.ts`, `.dev.vars.example`) against 10x customer load (50+ active shops, 500–1,000+ rows/shop/month), [`venture/product/CLAUDE.md`](../CLAUDE.md), and book lessons **33.8**, **34.8**, **35.8**, and **19.6**.  
**Execution Boundary:** Strictly read-only audit — **zero product code modified, zero migrations executed, zero deploys, `$0.00` live LLM spend, zero PII or real `PILOT-01` data.**  
**Status:** **Ready for Founder Critical Review** — read every finding below and mark any false positive or rejected finding (with your reason) before Step 28 triage (`debt-plan.md`).

---

## 1. Verified Read-Only Baseline Measurements (`2026-12-25`)

Every command below was run separately from `venture/product/` at HEAD `507eede`:

| Baseline Check | Command | Exit Code | Measured Result |
| --- | --- | :---: | --- |
| **Strict TypeScript** | `npm --prefix venture/product run typecheck` | **`0`** | Clean (`0` type errors) |
| **MCP Tool-Selection Eval** | `npm --prefix venture/product run eval:mcp-tools` | **`0`** | **`20 / 20`** passed (target `>= 18 / 20`, `$0.00`, deterministic local proxy) |
| **Prod Dependency Audit** | `npm --prefix venture/product audit --omit=dev` | **`0`** | **`found 0 vulnerabilities`** |
| **Workers Pool Test Suite** | `npm --prefix venture/product test -- --project workers` | **`1`** | **`97 passed | 1 failed (98)`** — `test/worker.test.ts:149` (Step 16 deliberate `@openai/agents` mid-run crash failure) exits non-zero; `test/step19-workflows-handoff.test.ts` emits hung `workerd/io/io-context.c++:1593` exceptions; `@openai/agents-core` emits 30+ missing sourcemap warnings |
| **Neon Dev Contract Suite** | `npm --prefix venture/product test -- --project contract` | **`1`** | **`41 passed | 3 skipped | 1 suite failed (44)`** — `test/contract/step25-usage-rls.contract.test.ts:80` timed out in `beforeAll` at Vitest's `10000ms` default (`vitest.config.ts` sets `testTimeout: 60_000` without `hookTimeout`); every file prints `pg` v9 `sslmode=require` security warning |

---

## 2. Audit Summary by Severity & Category

| Category | Critical | High | Medium | Low | Total |
| --- | :---: | :---: | :---: | :---: | :---: |
| **1. Brittle Parts & Correctness Bugs** | 3 | 3 | 0 | 0 | **6** (`DEBT-01`..`DEBT-06`) |
| **2. Expensive Shortcuts (Queries, Storage, Retries)** | 1 | 2 | 2 | 0 | **5** (`DEBT-07`..`DEBT-11`) |
| **3. Unsafe Migrations & Missing DB Indexes (Lesson 19.6)** | 1 | 1 | 1 | 0 | **3** (`DEBT-12`..`DEBT-14`) |
| **4. Missing Limits & Multi-Account Gaps** | 0 | 2 | 1 | 0 | **3** (`DEBT-15`..`DEBT-17`) |
| **5. Drift From `CLAUDE.md` & Security Boundaries** | 0 | 1 | 1 | 1 | **3** (`DEBT-18`..`DEBT-20`) |
| **6. Thin Tests, Broken CI Readiness & Eval Gaps** | 1 | 1 | 0 | 0 | **2** (`DEBT-21`..`DEBT-22`) |
| **Total Findings** | **6** | **10** | **5** | **1** | **22** |

---

## 3. Detailed Findings (Evidence + 10x Load Impact)

### Category 1: Brittle Parts & Correctness Bugs

#### `DEBT-01` [CRITICAL] — `PiLedgerWorker.alarm()` unconditionally expires ALL pending approvals on every 60-second heartbeat *(Book Lesson 33.8)*
- **File & Lines:** `src/pi-worker.ts:212-247`, `src/dsor/adapters/do-sqlite.ts:699-707`
- **Evidence:** `#armWakeAlarm()` sets `heartbeat = wake.active ? Date.now() + 60_000 : undefined` and schedules the DO alarm for `Math.min(heartbeat, wake.at, earliestApprovalAt)`. When `alarm()` fires, it calls `this.#dsorAdapter.expireAllPendingApprovals()`, which runs `UPDATE _dsor_approvals SET status = 'expired' WHERE approval_id = ?` on **every** pending approval without checking `Date.parse(apr.expiresAt) <= Date.now()`.
- **At 10x load:** Any active shop conversation holding a valid 48-hour ACCA sign-off link (or 7-day owner link) has its approval prematurely expired after 60 seconds — or whenever an earlier approval in the same DO expires — breaking reviewer sign-offs and forcing manual re-issuance.

#### `DEBT-02` [CRITICAL] — Bank-feed webhook consumer hardcodes synthetic user IDs and silently drops real-shop transactions
- **File & Lines:** `src/workflows/org-process-store.ts:730-785`
- **Evidence:** `#consumeWebhookEventOnce()` sets `const ownerUserId = orgId === 'org_synth_beta' ? 'usr_owner_beta' : 'usr_owner_alpha'` before calling `this.#door.executeCommand({ verifiedCaller: { userId: ownerUserId, orgId, claimedRole: 'owner' }, operation: 'post_entry', ... })`. Immediately afterward (lines `773-783`), it inserts into `_step19_processed_events` and marks `_step19_outbox.status = 'processed'` **without checking whether `dsorRes.outcome === 'committed'`**.
- **At 10x load:** For every real customer company (Better Auth `orgId`), `verifyMemberRole(orgId, 'usr_owner_alpha')` returns `null`, DSoR refuses the posting, and the outbox STILL marks the webhook `processed` — **silently dropping 100% of real bank-feed transactions with zero retry.**

#### `DEBT-03` [CRITICAL] — Split-brain ledger between Face 1 (`PiLedgerWorker`) and Face 2 (`OrgProcessStoreDO`), and Neon adapters are unwired in the Worker runtime *(Drift from `CLAUDE.md` §3 & Book Lesson 35.8)*
- **File & Lines:** `src/pi-worker.ts:168`, `src/workflows/org-process-store.ts:163-167`, `src/dsor/adapters/do-sqlite.ts:112-123`
- **Evidence:** `PiLedgerWorker` (`company:<orgId>:conversation:<conversationId>`) and `OrgProcessStoreDO` (`company:<orgId>:process-store`) each create their own isolated `DoSqliteLedgerAdapter` inside separate DO SQLite databases. Neither instantiates `NativeNeonLedgerAdapter`, `NativeNeonSsorAdapter`, `NativeNeonUsageAdapter`, or `NativeNeonFeedbackAdapter` even when `env.HYPERDRIVE` is bound. Additionally, `DoSqliteLedgerAdapter.#initSchema()` unconditionally seeds synthetic test members (`org_synth_alpha`, `org_synth_beta`) into every DO instance.
- **At 10x load:** An expense posted through Face 1 (`POST /api/v1/worker/messages`) lives only inside that single conversation DO's SQLite and is completely invisible to Face 2 (`/mcp` `ask_books`, `GET /api/v1/expenses`, and `MonthlyCloseWorkflow`). Two conversations for the same shop see diverging books, and Neon Forced RLS is never exercised by the live Worker.

#### `DEBT-04` [HIGH] — Silent message loss in Queue consumer (`msg.ack()` on error) and WhatsApp multi-message webhook batches *(Book Lesson 34.8)*
- **File & Lines:** `src/index.ts:1671-1710`, `src/channels/whatsapp.ts:276-279`, `src/channels/whatsapp.ts:470`
- **Evidence:**
  1. `queue()` calls `await getOrgProcessStore(...).fetch(...)` without checking `res.ok` or wrapping in error handling, then unconditionally calls `msg.ack()`. Any 500/503/network error silently discards the queued message instead of calling `msg.retry()`.
  2. `handleWhatsappWebhookPostInner()` processes only `parsed.data.entry[0]?.changes[0]?.value.messages?.[0]` and returns HTTP `200`. When Meta batches multiple inbound messages into one webhook delivery, messages `[1..N]` are silently lost and never redelivered.
  3. `channels/whatsapp.ts:470` hardcodes `category: 'supplier_stock_packaging'` for every WhatsApp expense, misclassifying shop rent, utilities, rider fees, and drawings.
- **At 10x load:** Transient DO errors silently lose bank-feed and close-lifecycle events; busy shop owners forwarding 3–5 receipt photos in a row lose receipts silently while receiving no error.

#### `DEBT-05` [HIGH] — Hardcoded `TRUSTED_ORIGINS` ignores `env.TRUSTED_ORIGINS`, and hardcoded `ledger-desk.local` approval/upload URLs are dead in staging/prod
- **File & Lines:** `src/auth/index.ts:28-43`, `src/auth/auth-door-do.ts:304-309`, `src/mcp/server.ts:129-140`, `wrangler.jsonc:114,179`, `src/tools/record-expense.ts:384,448`, `src/tools/start-close.ts:434,486`
- **Evidence:**
  1. `wrangler.jsonc` sets `vars.TRUSTED_ORIGINS` for `staging` (`https://ledger-desk-staging.workers.dev`) and `production` (`https://ledger-desk-prod.workers.dev`), yet `src/auth/index.ts:28` and `src/mcp/server.ts:129` use only the static `TRUSTED_ORIGINS` constant and never parse `env.TRUSTED_ORIGINS`.
  2. `record-expense.ts:448` and `start-close.ts:434,486` emit signed URLs pointing to `https://ledger-desk.local/worker/approvals/...` (a legacy test route that returns `404` when `ENABLE_LEGACY_TEST_ROUTES` is unset) instead of the configured `BETTER_AUTH_BASE_URL` + `/approvals/:id`. `record-expense.ts:384` emits `https://ledger-desk.local/receipts/upload`, a route that does not exist in `src/index.ts`.
- **At 10x load:** Deployed staging and production origins fail CORS/CSRF checks (`403`), and every approval or receipt-upload link sent to an owner or ACCA reviewer is a broken URL.

#### `DEBT-06` [HIGH] — Cross-tool accounting discrepancies, invalid `YYYY-MM-30` dates, no-op `record_owner_answer`, and leaked period locks / unguarded MCP stop switches *(Book Lesson 34.8)*
- **File & Lines:** `src/tools/index.ts:115-190`, `src/tools/ask-books.ts:183`, `src/tools/list-open-questions.ts:123`, `src/tools/list-exceptions.ts:163`, `src/tools/review-open-questions.ts:309`, `src/workflows/org-process-store.ts:2204-2260,2989`, `src/tools/record-owner-answer.ts:103-117`, `src/coordinator/index.ts:141-190`, `src/workflows/monthly-close.ts:154-286`
- **Evidence:**
  1. `queryMonthlyCloseSummaryTool` (`src/tools/index.ts:126-190`) converts BigInt minor units via `Math.round(Number(minor) / 100)` (floating-point rounding violating `CLAUDE.md` §3), **silently drops `cash_wages`** from `operatingExpenses` (diverging from `ask_books`, which includes `cash_wages`), puts 100% of inflows into `counterCashPkr` (`onlineTransferPkr: 0, localDeliveryCodPkr: 0`), and always sets `requestedCategory.totalPkr = opexTotal` regardless of `input.category`.
  2. Five files hardcode `asOfDate: `${month}-30`` — emitting invalid date **`2026-02-30`** for February and wrong month-end dates for 31-day months (`01`, `03`, `05`, `07`, `08`, `10`, `12`).
  3. `record_owner_answer` (`src/tools/record-owner-answer.ts:103-117`) runs `operation: 'query_books'` without persisting an SSoR claim or updating the Suspense item status, so answered items never leave `list_open_questions`.
  4. `CompanyCoordinatorDO` has **no `/lock/release` endpoint and no lock lease TTL**, so locks acquired via `/api/v1/closes/start` are never released on completion/rejection/timeout. Conversely, MCP `start_close` (`org-process-store.ts:2204`) bypasses `GlobalCoordinatorDO` and `CompanyCoordinatorDO` completely — meaning the global or company emergency stop switch does **not** block MCP closes.
  5. `MonthlyCloseWorkflow` steps `reconcile_accounts`, `post_matches`, `collect_exceptions`, and `deliver_close_pack` (`src/workflows/monthly-close.ts:154-276`) are no-op placeholders while real reconciliation runs synchronously inside `OrgProcessStoreDO`.
- **At 10x load:** Shops with `cash_wages` see contradicting P&L numbers between `ask_books` and `query_monthly_close_summary`; February reports show invalid `2026-02-30`; owner answers do not resolve Suspense; and emergency stop switches fail to stop MCP-initiated closes.

---

### Category 2: Expensive Shortcuts (Queries, Storage, Model Calls & Retries)

#### `DEBT-07` [CRITICAL] — Single global `AuthDoorDO` serializes all tenants and rewrites the entire Better Auth DB as one JSON blob *(Book Lesson 35.8)*
- **File & Lines:** `src/auth/auth-door-do.ts:53,66-70,234-255,442-590`, `src/index.ts:138-143`
- **Evidence:** All tenants route to one global DO (`idFromName('global:auth-door')`). Its Better Auth memory adapter persists every table (`user`, `session`, `account`, `verification`, `organization`, `member`, `invitation`, `oauthClient`, `oauthAccessToken`, `oauthRefreshToken`) as a single `JSON.stringify(this.#store)` string in `_ba_snapshot` (`id = 1`) on every mutating auth call and `/oauth2/authorize`, with O(N) linear array scans (`#store.member.find`, `#store.oauthAccessToken.find`) and zero pruning of expired sessions/tokens/verifications.
- **At 10x load:** Every sign-in, session check, and OAuth token lookup across all shops contends on one DO; once `_ba_snapshot.payload_json` crosses Cloudflare DO SQLite's **2 MB single-row limit**, all authentication and org operations fail globally.

#### `DEBT-08` [HIGH] — Unbounded full-table scans on duplicate checks, idempotency lookups, and every worker turn
- **File & Lines:** `src/dsor/adapters/native-neon.ts:439,499,527,615-641`, `src/dsor/adapters/do-sqlite.ts:207-214,710-736`, `src/pi-worker.ts:750-754`
- **Evidence:**
  1. `findDuplicateReceipt()` in both `NativeNeonLedgerAdapter` and `DoSqliteLedgerAdapter` calls `this.listEntries(orgId)` (loading every ledger entry across all months into memory) to `.find()` a match in JS instead of a targeted SQL `WHERE` query.
  2. `DoSqliteLedgerAdapter.claimIdempotency()` calls `this.listEntries(orgId)` across all months instead of `SELECT ... WHERE org_id = ? AND idempotency_key = ?`.
  3. `PiLedgerWorker.#handleStep18Message()` calls `this.#dsorAdapter.listAuditDecisions(caller.orgId)` on every conversation turn just to `.find()` one `decisionId` to mirror.
  4. `listEntries()`, `listAuditDecisions()`, and `listIntents()` have zero `LIMIT` or pagination.
- **At 10x load:** At 50+ shops with 12 months of history (6,000–12,000+ rows/shop), every expense upload or chat message pulls thousands of rows into Workers' 128 MB memory limit, causing CPU/memory pressure and high Neon compute bills.

#### `DEBT-09` [HIGH] — N+1 per-row DSoR transactions in `start_close` & `import_records`, plus synchronous webhook processing in `/webhook/ingest` *(Book Lesson 34.8)*
- **File & Lines:** `src/tools/start-close.ts:200-346`, `src/dsor/pipeline.ts:512-538`, `src/workflows/org-process-store.ts:1577-1590`
- **Evidence:**
  1. `startCloseTool` loops over `sortedRows` and calls `await ctx.door.executeCommand({ operation: 'post_entry', ... })` per row (1 audit row + 1 intent row + 1 entry row + 1 Postgres transaction on Neon per row).
  2. `DsorDoor.#executeImportRecords` loops `await port.insertLedgerEntry(orgId, entry)` row-by-row instead of batching inserts.
  3. `/webhook/ingest` sends to `EVENTS_QUEUE` **and** synchronously calls `await this.#consumeWebhookEventOnce(...)` inside the HTTP handler before returning `202`.
- **At 10x load:** A 500-row monthly close triggers 500 sequential DB transactions (exceeding Workers subrequest limits / causing timeouts), and bank-feed webhook spikes block HTTP callers instead of decoupling via Queue.

#### `DEBT-10` [MEDIUM] — R2 receipt uploaded before DSoR authority/intent + 4 duplicated `pg.Pool` instances per isolate *(Book Lessons 33.8 & 35.8)*
- **File & Lines:** `src/tools/record-expense.ts:288-296`, `src/dsor/adapters/native-neon.ts:81-93`, `src/ssor/adapters/native-neon.ts:54-66`, `src/usage/adapters/native-neon.ts:53-65`, `src/feedback/adapters/native-neon.ts:52-64`
- **Evidence:**
  1. `recordExpenseTool` executes `await ctx.receiptsBucket.put(receiptKey, bytes, ...)` **before** calling `ctx.door.executeCommand(...)` — violating DSoR Section 21 (side effect executes before DB role re-check, decision audit, and intent record).
  2. Four separate Neon adapters each maintain an independent `pg.Pool({ max: 5, ssl: true })` (up to 20 connections per isolate) with duplicated connection-string normalization and transaction helpers; in Cloudflare Workers, long-lived global `pg.Pool` instances across requests are unsafe under Hyperdrive/isolate lifecycle (Lesson 35.8).
- **At 10x load:** Refused/failed/timed-out expense calls leave orphaned R2 blobs, and concurrent Worker isolates exhaust Postgres connection limits.

#### `DEBT-11` [MEDIUM] — Unpruned DO SQLite metadata tables & fallback to hardcoded synthetic token counts on missing usage
- **File & Lines:** `src/workflows/org-process-store.ts:238-315`, `src/auth/auth-door-do.ts:72-95`, `src/pi-worker.ts:802-817`
- **Evidence:** `_mcp_consumed_nonces`, `_mcp_audit_logs`, `_mcp_delivered_events`, `_wa_link_codes`, and `_wa_processed_messages` never prune expired/old rows. In `pi-worker.ts:802-817`, if `assistantMsg?.usage` is absent or `0`, usage logging silently substitutes hardcoded `defaultTokens` (`1227`/`1628`/`1841`) without flagging the row as estimated.
- **At 10x load:** Nonce, link-code, and event tables accumulate unboundedly in DO SQLite, and real cost dashboards could silently report fabricated token counts if a provider response omits usage metadata.

---

### Category 3: Unsafe Migrations & Missing Database Indexes *(Book Lesson 19.6)*

#### `DEBT-12` [CRITICAL] — Migration runner lacks version tracking, transactions, and lock timeouts; migrations re-drop live RLS policies/constraints and seed synthetic tenants *(Book Lesson 19.6)*
- **File & Lines:** `src/dsor/migrate.mjs:47-76`, `src/dsor/migrations/001_step18_dsor_and_worker.sql:198-216`, `src/dsor/migrations/003_step20_auth_and_whatsapp.sql:99-107`
- **Evidence:**
  1. `migrate.mjs` executes every `.sql` file in `migrations/` on every run with **no `schema_migrations` version table**, **no per-file transaction**, and **no `SET lock_timeout = '5s'` / `SET statement_timeout`**.
  2. Migrations `001`–`007` run `DROP POLICY IF EXISTS tenant_isolation` followed by `CREATE POLICY tenant_isolation` on every re-run; `003` runs `ALTER TABLE company_members DROP CONSTRAINT ...; ADD CONSTRAINT ...` and `ALTER TABLE worker_approvals DROP CONSTRAINT ...; ADD CONSTRAINT ...` without `NOT VALID` + `VALIDATE CONSTRAINT` (full table scan under `ACCESS EXCLUSIVE` lock).
  3. `001_step18_dsor_and_worker.sql:198-216` seeds synthetic test shops (`org_synth_alpha`, `org_synth_beta`) directly inside migration `001`.
- **At 10x load:** Deploying with `npm run db:migrate` against a live database locks active tables, risks momentary policy gaps outside a transaction, stalls customer traffic, and injects synthetic test tenants into Neon `production`.

#### `DEBT-13` [HIGH] — Missing composite indexes on core DSoR and SSoR tables, plus un-RLS'd `SELECT` grant on Better Auth `"organization"` / `"member"`
- **File & Lines:** `src/dsor/migrations/001_step18_dsor_and_worker.sql:18-92`, `src/dsor/migrations/002_step19_ssor_and_outbox.sql:18-44`, `src/dsor/migrations/003_step20_auth_and_whatsapp.sql:165`
- **Evidence:** Migrations `001` and `002` define **zero secondary indexes** on:
  - `ledger_entries(org_id, month, created_at)` and `ledger_entries(org_id, receipt_sha256)`
  - `dsor_audit_decisions(org_id, created_at DESC)`
  - `dsor_intents(org_id, status, created_at)`
  - `worker_approvals(org_id, status, expires_at)`
  - `case_records(org_id, matter_id, recorded_at)`
  - `outbox_events(org_id, status, created_at)`
  Additionally, `003:165` grants `SELECT ON "organization", "member" TO ledger_desk_app` without RLS, meaning any future query bug on those tables under `ledger_desk_app` can read across organizations.
- **At 10x load:** Every ledger read, duplicate check, audit lookup, matter resume, and Cron outbox sweep triggers sequential scans across all tenants on Neon.

#### `DEBT-14` [MEDIUM] — `pg` v9 `sslmode=require` deprecation warning & rigid `ssl: true` blocking zero-secret Postgres CI containers
- **File & Lines:** `src/dsor/migrate.mjs:60-63`, `src/dsor/adapters/native-neon.ts:91`, `src/ssor/adapters/native-neon.ts:62`, `src/usage/adapters/native-neon.ts:61`, `src/feedback/adapters/native-neon.ts:60`, `src/auth/neon-harness.ts:103`, `.dev.vars.example:24`
- **Evidence:** Every Neon contract test run emits `SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated as aliases for 'verify-full'`. Meanwhile, hardcoding `ssl: true` unconditionally prevents running `migrate.mjs` and the `contract` Forced-RLS suite against an ephemeral localhost Postgres service container in GitHub Actions CI (without disabling TLS for remote hosts).
- **At 10x load / CI:** A future `pg` v9 upgrade weakens `sslmode=require` unless `sslmode=verify-full` is enforced for remote URLs, and CI cannot run real Postgres Forced-RLS tests at `$0` without explicit localhost-only SSL handling.

---

### Category 4: Missing Limits & Multi-Account Gaps

#### `DEBT-15` [HIGH] — Missing batch-size, payload-size, response-size, and request rate limits on public doors
- **File & Lines:** `src/dsor/import-records.ts:68-82`, `src/contracts.ts:174-183`, `src/index.ts:294-900`, `src/mcp/server.ts:900-1224`, `src/workflows/org-process-store.ts:2940-3000`
- **Evidence:**
  1. `PublicImportRecordsRequestSchema` lacks `.max()` bounds on `csvText` (e.g., bytes/chars), `rows` length, and `chartOfAccounts` length.
  2. `StatementBatchInputSchema` lacks `.max()` on `rows` length.
  3. `/api/v1/*` and `/mcp` lack per-tenant rate limiting and HTTP body-size limits before parsing JSON/ArrayBuffer.
  4. `ledger://close-report/{month}` returns all entries in a month with no pagination or byte budget (unlike `review_open_questions`'s 32 KB / 20-item budget).
- **At 10x load:** One oversized CSV import or runaway client poll loop triggers Workers OOM/CPU timeouts or degrades `AuthDoorDO`/`OrgProcessStoreDO` for legitimate traffic.

#### `DEBT-16` [HIGH] — Single-account close model & `Set`-based dedup key silently drop legitimate multi-account / same-day identical transactions
- **File & Lines:** `src/contracts.ts:161-183`, `src/tools/start-close.ts:127-230`
- **Evidence:** `StatementBatchInputSchema` supports only one `openingBalancePkr`/`closingBalancePkr`/`reportedClosingBalancePkr` and `source: 'wallet_statement' | 'notebook'` with no `accountId`. Worse, `start-close.ts:207` builds `dedupKey = `${row.date}|${row.direction}|${formatted}|${row.counterparty.toLowerCase()}`` inside a `Set<string>` (`seenWalletKeys`), so if a shop has two bank/wallet accounts (e.g., Bank + JazzCash) OR two legitimate identical-amount notebook payouts on the same day to the same counterparty (e.g., two Rs. 2,500 deliveries to `RIDER_01`), every matching notebook row is marked `excluded_duplicate` (`Matched — Do Not Double Count`)!
- **At 10x load:** Multi-account shops (explicitly highlighted in Step 28's venture scenario) cannot reconcile two accounts cleanly and suffer silent revenue/expense understatement from false-positive duplicate exclusions.

#### `DEBT-17` [MEDIUM] — 3,579-line `OrgProcessStoreDO` god-object & viewer-redaction leak on Suspense items in `ledger://close-report/{month}` *(Cross-ref Step 24 `SEC-R06`/`SEC-R08`)*
- **File & Lines:** `src/workflows/org-process-store.ts:1-3579` (specifically lines `2948-2970`)
- **Evidence:** Nine distinct responsibilities (HTTP `/v1/*`, MCP tool/resource/task handlers, SSoR, DSoR, outbox, usage, feedback, approvals, imports) live inside one 3,579-line `fetch()` method. Directly proving the risk flagged in Step 24 `SEC-R06`/`SEC-R08`, lines `2948-2960` handle `if (e.status === 'suspense')` **before** checking `if (isViewer && OWNER_ONLY_CATEGORIES.has(e.category))` — so a Suspense entry tagged `cash_wages`, `staff_advances`, or `owner_drawing_personal` **leaks to `viewer`** on `ledger://close-report/{month}`!
- **At 10x load:** Viewer-redaction regressions recur whenever a new endpoint/resource is added, and AI sessions editing a 3.5k-line file carry high regression risk.

---

### Category 5: Drift From `venture/product/CLAUDE.md` & Security Boundaries

#### `DEBT-18` [HIGH] — `SEC-02` verified-reviewer gate is enforced only in `AuthDoorDO`, not in shared `createLedgerDeskAuth` + WhatsApp cross-tenant regex drift
- **File & Lines:** `src/auth/auth-door-do.ts:323-412` vs `src/auth/index.ts:218-235`; `src/channels/whatsapp.ts:144-156` vs `src/auth/tenant.ts:108-135`
- **Evidence:**
  1. The binding Step 20/24 `verified_reviewers` gate (`invite-member`, `accept-invitation`, `add-member`, `update-member-role`) is wired only as a route interceptor inside `AuthDoorDO.#handleBetterAuth`, NOT inside `createLedgerDeskAuth`'s Better Auth organization hooks. Neon-backed Better Auth (`src/auth/neon-harness.ts` and future Neon prod auth) bypasses `SEC-02` completely!
  2. `channels/whatsapp.ts:144-156` (`detectMessageCrossCompanyTarget`) uses a narrower regex than Step 24 `SEC-13`'s updated `detectCrossTenantSpoof` in `src/auth/tenant.ts:108-135` — missing `"switch to <org>"` and bare `org_*` IDs.
- **At 10x load:** Migrating auth off `AuthDoorDO` to Neon Postgres silently re-enables shop-owner self-approval of Monthly Close Packs.

#### `DEBT-19` [MEDIUM] — Direct code/config drift from `venture/product/CLAUDE.md` §§2, 4, 6 and `.dev.vars.example`
- **File & Lines:** `src/pi-runtime.ts:183`, `package.json:27`, `src/index.ts:50,74`, `wrangler.jsonc:16-18,125-127,190-192`, `src/tools/query-monthly-close.ts:1-6`, `src/contracts.ts:81-86`, `.dev.vars.example:1-24`
- **Evidence:**
  1. `pi-runtime.ts:183` still hardcodes `thinkingLevel: 'minimal'` — explicitly forbidden by `CLAUDE.md` §6 (`gemini-3.7/3.8-flash` reject it with HTTP `400`).
  2. `@openai/agents` (`SdkLedgerWorker`) remains in production `dependencies` (`package.json:27`), imported into `src/index.ts:50`, and declared in `wrangler.jsonc` for `staging` and `production` — drifting from `CLAUDE.md` §4 (*"kept only for Step 16 comparison evidence"*).
  3. `src/tools/query-monthly-close.ts:1-6` imports `../../test/fixtures/synthetic-ledger.js` into production `src/`, bundling test fixtures into the Worker.
  4. `AskRequestSchema` (`src/contracts.ts:81-86`) still exposes `simulateCrashAfterTool` (gated only at the route layer, not stripped from schema as noted in `CLAUDE.md` §6).
  5. `.dev.vars.example` omits `PLATFORM_ADMIN_SECRET`, which is required fail-closed by `src/security/secrets.ts:17`.
- **At 10x load:** Production Workers carry unnecessary `@openai/agents` + test-fixture bundle bloat, live evals fail HTTP `400` on newer Gemini models, and new dev setups fail fail-closed on missing `PLATFORM_ADMIN_SECRET`.

#### `DEBT-20` [LOW] — Carried-forward accepted Step 24 items (cross-referenced to avoid duplication)
- **File & Lines:** `src/index.ts:1722` (`SEC-15`), `package.json:34` (`SEC-18` + Vitest `@cloudflare/vitest-pool-workers` deprecation warning), `src/auth/index.ts:206-214` (Step 24 §3.1 dynamic `baseURL` / `requireMcpAuth` note)
- **Evidence:** Already documented in [`venture/docs/security-review.md`](../../docs/security-review.md): Cron `scheduled()` hardcodes `['org_synth_alpha', 'org_synth_beta']` (`SEC-15`, scheduled for Step 29); `@cloudflare/vitest-pool-workers@0.23.0` is deprecated in favor of `@cloudflare/vitest-plugin` and carries 6 dev-only high advisories (`SEC-18`; production `npm audit --omit=dev` = `0`); local dynamic `baseURL` trips `requireMcpAuth` JWT validation unless fixed `BETTER_AUTH_BASE_URL` is set.
- **At 10x load:** Scheduled monthly closes will not fire for real shops until Step 29 replaces the hardcoded list with an active-org registry.

---

### Category 6: Thin Test Coverage, Broken CI Readiness & Eval Gaps

#### `DEBT-21` [CRITICAL] — `npm test` exits non-zero today (blocking CI impossible without fix) & zero GitHub Actions workflow exists
- **File & Lines:** `test/worker.test.ts:149`, `vitest.config.ts:40-48`, `test/contract/step25-usage-rls.contract.test.ts:80`, `test/step19-workflows-handoff.test.ts`, `.github/workflows/` (absent)
- **Evidence:**
  1. `test/worker.test.ts:149` runs the intentionally failing Step 16 `@openai/agents` durability comparison inside the default `workers` suite — causing `npm test` to **exit code 1 (`97/98`) on every run**.
  2. `vitest.config.ts:46` sets `testTimeout: 60_000` for `contract` without setting `hookTimeout`, causing `beforeAll` in `step25-usage-rls.contract.test.ts:80` to time out at `10000ms` on Neon `dev` and skip all 3 tests.
  3. `test/step19-workflows-handoff.test.ts` leaves hanging `MonthlyCloseWorkflow` instances that emit uncaught `workerd/io/io-context.c++:1593` warnings/errors.
  4. No `.github/workflows/` CI workflow exists in the fork to run `typecheck`, tests, cross-tenant suite, and `eval:mcp-tools` on every push/PR and block merges to `main`.
- **At 10x load / team scale:** Every AI coding session can introduce silent cross-tenant or type regressions without any automated gate blocking `main`.

#### `DEBT-22` [HIGH] — Specific 10x-load test & eval blind spots + duplicated test auth boilerplate
- **File & Lines:** `evals/tool-selection.jsonl:1-20`, `test/step18-durable-worker.test.ts`, `test/tenant/whatsapp-channel.workers.test.ts`, `test/mcp/mcp-connector.workers.test.ts`, `test/tenant/cross-tenant.workers.test.ts`
- **Evidence:**
  1. **Zero multi-account / identical-same-day-transaction close tests** (hides `DEBT-16`).
  2. **Zero `alarm()` non-expiry test** proving a 60s heartbeat does not expire a 48h approval link (hides `DEBT-01`).
  3. **Zero `queue()` error-retry test** (hides `DEBT-04`).
  4. **Zero WhatsApp multi-message batch webhook test** (hides `DEBT-04`).
  5. **Zero `ledger://close-report/{month}` viewer-redaction-on-Suspense test** (hides `DEBT-17`).
  6. **Stale tool-selection eval:** `evals/tool-selection.jsonl` covers only 7 of 11 exposed MCP tools — **0 cases** for `review_open_questions`, `start_close`, `get_job_status`, and `halt_close`.
  7. **Duplicated test helpers:** `mergeCookies`, `signUpSyntheticUser`, and `computePkceChallenge` are copy-pasted across 7+ test files instead of one shared helper module.
- **At 10x load:** Real-world shop edge cases and newly added MCP tools regress without any test or eval catching them.

---

## 4. Preview of Tacit Decisions Found in Code (Not Yet in `venture/product/CLAUDE.md`)

*(To review and selectively add to `venture/product/CLAUDE.md` in Step 28 Prompt 5 — zero edits made yet:)*

1. **Web Crypto PBKDF2-SHA256 (`100,000` iterations)** in `src/auth/index.ts:102-158` instead of Better Auth's default pure-JS scrypt (prevents Cloudflare Workers CPU-limit timeouts).
2. **Fail-closed secret loading (`src/security/secrets.ts`)** with minimum lengths (`32` chars for HMAC/auth/admin secrets, `16` chars for WhatsApp verify token) and explicit test-only flags (`ENABLE_LEGACY_TEST_ROUTES`, `ALLOW_TEST_CLOCK_HEADER`, `ALLOW_DEV_FALLBACK_SECRETS`, `ALLOW_LOCAL_DEV_OAUTH`, `ALLOW_SYNTHETIC_RECEIPT_BYTES`) strictly forbidden in `wrangler.jsonc`.
3. **`SEC-02` Option A platform registry (`verified_reviewers`)** — `SELECT`-only for `ledger_desk_app`, synced via constant-time `x-platform-admin-secret` (`PLATFORM_ADMIN_SECRET`), with `active = false` overriding `VERIFIED_REVIEWER_EMAILS`.
4. **Correlation ID & Option A usage telemetry (`src/usage/`)** — `corr_<16 hex>` (`^[a-zA-Z0-9_-]{8,64}$`), metadata-only JSON logs (zero PII/amounts), 1 `model_call` + 1 `deterministic_step` row per job sharing `(org_id, job_id, correlation_id)`, and `accepted_or_corrected` in `('accepted', 'corrected', 'pending', 'not_applicable')`.
5. **MCP App screen & long-work rails (`src/screens/`, `src/mcp/confirmations.ts`)** — `ReviewDraftDO` keyed `org:<orgId>:user:<userId>` with 14-day TTL & auto-clear on submit; hard 32 KB / 20-item payload budget; 5-minute HMAC-sealed `requestState` with single-use nonces; strictly metadata-only `EVENTS_QUEUE` payloads.
6. **Zero-PII feedback intake (`007_step26_feedback_and_import.sql`, `src/feedback/`)** — append-only `feedback_items` with DB-level regex `CHECK` constraints blocking emails, phone numbers, and CNICs.
7. **Deterministic KSoR build lock (`src/ksor/admitted-rules.ts`)** — compile-time import of `venture/ksor/build.lock.json` rejecting any non-`stable` or non-`public` rule (`KSOR_DRAFTS_ADMITTED = 0`).
