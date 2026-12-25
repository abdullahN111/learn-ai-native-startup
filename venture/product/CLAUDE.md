# Ledger Desk Product Instructions (`venture/product/CLAUDE.md`)

Governs all code, tests, evals, and config in `venture/product/`. Extends `../CLAUDE.md` and `../../AGENTS.md`.
Longer docs: [`docs/architecture.md`](docs/architecture.md) · [`spec.md`](spec.md) · [`docs/sessions/template.md`](docs/sessions/template.md) · [`../docs/scope.md`](../docs/scope.md) · [`../docs/data-permission.md`](../docs/data-permission.md) · [`../docs/review-contract.md`](../docs/review-contract.md) · [`../ksor/`](../ksor/).

## 1. MVP Slice (Slice A — Monthly Cash-Basis Close Pack)
- **Paid outcome:** Complete monthly cash + bank/wallet statements and notebook entries → deterministically deduplicated, KSoR-classified ledger → owner WhatsApp/link exception check-in (`"Pending N Answer"` in Suspense) → NDA-bound ACCA (`human:expert`) sign-off → reconciled 1-page v2 Monthly Close Pack PDF.
- **Two conversational hooks on the same core:** `record_expense` (owner sends expense + receipt photo stored in R2, Step 18) and `ask_books` (typed, cited, as-of-dated financial Q&A, Step 21).
- **Out of MVP scope:** Live bank/wallet APIs, SKU/accrual COGS, audited *udhaar*, payroll *processing* (salary runs/payslips — paid cash wages & staff advances still follow KSoR Rule 14), FBR tax filing, invoicing, POS/COD parsers, and daily real-time reconciliation.

## 2. Pinned Stack & Economy Default
- **Node `24.x`**, strict TypeScript, **Zod `4.x`** for every tool input/output, structured result, and HTTP body (one schema = type + runtime check + JSON Schema).
- **`agents@~0.35.0`**, **`@earendil-works/pi-durable@~1.8.0`**, **`@earendil-works/pi-ai@~1.8.0`** (do not upgrade across Pi minors without dev-DO migration testing; SQLite migrations are one-way).
- **Default model:** `gemini-3.5-flash-lite` via model config / AI Gateway (beat primary on Step 16 Promptfoo at `-43.8%` cost; model stays swappable per task).

## 3. Architecture Patterns (One Core, Two Faces, Three Governed Records)
- **One Cloudflare Worker, two faces, one core:** Face 1 (standalone Pi Durable AI Worker) and Face 2 (stateless MCP connector + MCP Apps via `createMcpHandler`, Step 21+) call the exact same tool/domain layer so rules never diverge across channels.
- **One Durable Object per conversation:** Pi Durable persists turn/tool SQLite state across crashes and hibernates at `$0` during human waits.
- **One Cloudflare Workflow per business process (Step 19+):** Fixed multi-step close orchestration (intake → dedup → tie-out → owner check-in → ACCA sign-off → pack) runs as durable Workflow steps, reserving LLM calls for judgment only.
- **Step 19 Architecture Decision — Execution Mechanisms (Founder-decided `2026-12-23`):**
  - **Interactive `record_expense` / `ask_books`:** Per-conversation **Worker DO (`Pi Durable`)** (`company:<companyId>:conversation:<conversationId>`) for serialized turns and `$0` idle hibernation.
  - **`MonthlyClose` & multi-day human waits:** **Cloudflare Workflow** with stable ID `company:<companyId>:close:<yyyy-mm>`, step retries, and `waitForEvent` two-level approvals (Owner Suspense + ACCA sign-off).
  - **First-working-day month-end kick-off:** **Thin Cron Trigger dispatcher** — checks whether today is the first working day and enqueues/triggers per-company closes using stable IDs; never runs closes synchronously in one loop.
  - **Signed bank/wallet webhooks & state-change notifications:** **Edge HMAC verification (`<1 ms`) + Postgres transactional `outbox_events` + Cloudflare Queue (`QUEUE.send()`, returns `202`) + Accept-Once consumer (`processed_events`) + Cron orphan sweeper** (recovers crashes between DB commit and `QUEUE.send()`).
  - **Budget, `(companyId, period)` lock & stop switch:** **Hybrid Coordinator DOs** — per-company `company:<companyId>:coordinator` (tenant locks, tenant budget, tenant stop switch; zero cross-shop contention) paired with a tiny tenant-free global coordinator (`worker:global:coordinator`) enforcing the startup-wide emergency stop switch and daily spend ceiling.
  - **Step 18 carry-forward hardening:** Single-transaction Section 21 batching in `NativeNeonLedgerAdapter` + `ledgerSnapshotHash` bound into ACCA signed approval tokens so late edits auto-invalidate stale links.
- **Tenant isolation & authority rail:** `orgId` and role come strictly from Better Auth + DB re-check (never tool input or model output); Neon Postgres runs via **Hyperdrive + `pg`** with `NOBYPASSRLS` and forced RLS so cross-tenant reads are impossible at the DB layer.
- **Step 20 Customer Door & Binding Step 24 Security Rail (Founder-decided `2026-12-23`):** Better Auth + `organization()` (`owner`, `reviewer`, strictly read-only `viewer`) guards `/api/v1/*`, approval links (named `targetUserId` + `orgId` + `ledgerSnapshotHash`), and `/channels/whatsapp` (Meta HMAC + 1-phone-to-1-member one-time-code link + no chat approvals). `reviewer` holds `coordinator:stop` alongside `owner`. **Binding Step 24 Security Requirement (before Step 26 real onboarding):** gate `reviewer` role assignment to platform-verified ACCA (`human:expert`) accounts so a shop `owner` cannot invite a secondary email as `reviewer` to self-approve closes.
- **Replay-safe side effects:** Persist an idempotency key via `api.memo()` **and** a DSoR intent record *before* any outside call or ledger write so crash retries never double-post or double-message.
- **KSoR (`../ksor/`) — knows:** Only `ksor build`-admitted `stable` rules (Rules 01–20, `human:expert` approved) reach the worker or search, cited by doc + version; drafts and unverified LLM opinions never decide accounting treatment.
- **SSoR (`matters` + `case_records` in Neon, Step 19+) — tracks:** One append-only case file per monthly close matter with server-assigned claim origins (`observed`/`confirmed`/`reported`/`inferred`) and decisions logged before acting; memory remembers but never decides or authorizes.
- **DSoR (`src/dsor/`) — acts:** One governed door port for customer books (accounts, transactions, entries, receipts, periods) with swappable adapters (`native-neon` for MVP, `fake` for tests, QBO/Xero in Step 45); every command passes identity → tenant → DB authority → deny-by-default permission → idempotency → fresh state → KSoR controls → decision log → intent → evidence (`OUTCOME_UNKNOWN` reconciled, never retried blindly; money as exact decimals/integer minor units + currency). Tools never query Neon or vendor APIs directly.

## 4. Dependencies to Avoid (and Why)
- **Deprecated `McpAgent`:** Replaced by stateless Cloudflare `createMcpHandler` + `@modelcontextprotocol/server` v2.
- **`@openai/agents` in production:** Failed Step 16's mid-run crash test (`toolCalls: 2`); kept only for Step 16 comparison evidence.
- **Unpublished/Node-only packages (`@panaversity/dsor`, `ksor serve` in Workers):** `@panaversity/dsor` is unbuilt and `ksor serve` is Node-only; implement the DSoR spec directly in `src/dsor/` and index admitted KSoR docs ourselves.
- **Raw ORM bypasses or direct vendor SDK calls in tools:** Bypassing `src/dsor/` or the tenant module creates silent cross-tenant and audit leaks.
- **Free-tier LLM keys on real customer data:** Google Free Tier allows product-improvement data use; real `PILOT-01`+ data requires Paid Tier (`Used to improve our products: No`) or external redaction.

## 5. Trade-Offs Accepted (and Why)
- **Native First (`native-neon` adapter) before QBO/Xero:** `0 / 6` observed shops run cloud accounting; keeping `src/dsor/` disposable preserves Step 45 UAE/UK adapters.
- **Cash-basis management accounts only:** Keeps human ACCA review `≤ 35 min/close` (`≤ PKR 1,200`) and honors `review-contract.md` boundaries.
- **Pi Durable SQLite commit latency (~1.7–2.8 s locally):** Accepted to eliminate duplicate side effects on isolate eviction.
- **Step 15 heavy-infra freeze:** Zero paid Cloudflare/Neon deploys until `PILOT-01` clears Trigger 3 (`PKR 3,500`) and Trigger 4 (written ACCA quote + timed logs).

## 6. Step 28 Approved Engineering & Security Rails (Codified From Audit, `2026-12-25`)
- **Web Crypto PBKDF2-SHA256 password hashing (`src/auth/index.ts:102-158`):** Always use `100,000`-iteration PBKDF2-SHA256 (never Better Auth's pure-JS `scrypt`) so Cloudflare Workers never hit CPU-limit timeouts on sign-up/sign-in.
- **Fail-closed secret loading & forbidden prod flags (`src/security/secrets.ts:12-86`):** Enforce minimum lengths (`32` chars for HMAC/auth/admin secrets, `16` chars for WhatsApp verify token) and forbid test-only flags (`ENABLE_LEGACY_TEST_ROUTES`, `ALLOW_TEST_CLOCK_HEADER`, `ALLOW_DEV_FALLBACK_SECRETS`, `ALLOW_LOCAL_DEV_OAUTH`, `ALLOW_SYNTHETIC_RECEIPT_BYTES`) in `wrangler.jsonc`.
- **`SEC-02` Option A platform-verified ACCA registry (`005_step24_security_hardening.sql`, `src/auth/verified-reviewers-sync.ts`):** `verified_reviewers` is `SELECT`-only for `ledger_desk_app`, synced via constant-time `x-platform-admin-secret` (`PLATFORM_ADMIN_SECRET`), with `active = false` overriding `VERIFIED_REVIEWER_EMAILS`.
- **Correlation ID & Option A usage telemetry (`src/usage/correlation.ts`, `006_step25_usage.sql`):** `corr_<16 hex>` (`^[a-zA-Z0-9_-]{8,64}$`), metadata-only structured logs (zero PII/amounts), `1` `model_call` + `1` `deterministic_step` row per job sharing `(org_id, job_id, correlation_id)`, and `accepted_or_corrected` restricted to `('accepted', 'corrected', 'pending', 'not_applicable')`.
- **MCP App screen & long-work safety rails (`src/screens/types.ts`, `src/mcp/confirmations.ts`):** `ReviewDraftDO` keyed `org:<orgId>:user:<userId>` (14-day TTL, auto-clear on submit); hard `32 KB` / `20`-item payload budget; 5-minute HMAC-sealed `requestState` with single-use nonces; strictly metadata-only `EVENTS_QUEUE` payloads.
- **Zero-PII append-only feedback intake (`007_step26_feedback_and_import.sql`, `src/feedback/`):** `feedback_items` is append-only (`SELECT`/`INSERT` only for `ledger_desk_app`) with DB-level `CHECK` constraints blocking emails, phone numbers, and CNICs.
- **Deterministic KSoR build lock (`src/ksor/admitted-rules.ts`):** Compile-time import of `venture/ksor/build.lock.json` rejecting any non-`stable` or non-`public` rule (`KSOR_DRAFTS_ADMITTED = 0`).
- **Exact month-end dates & loopback-only CI non-TLS (`src/dsor/dates.ts`, `src/dsor/pg-ssl.ts`):** Derive `asOfDate` strictly via `endOfMonthIsoDate(month)` (never `${month}-30`). Enforce strict TLS (`ssl: true`) for every remote Postgres host; allow `ssl: false` strictly when host is loopback (`127.0.0.1`/`localhost`) AND `sslmode=disable` (CI ephemeral `postgres:16` service container only).

## 7. Step 16 Technical Lessons (Keep Active in Steps 18+)
- **Restore `onWake` for prod hibernation:** Wire `onWake` to `ctx.storage.setAlarm()` + `deleteAlarm()` when idle; drive alarms in Vitest with `runDurableObjectAlarm()`.
- **Chord `tx.doc()` overlay lifetime:** Read plain values *inside* `root.commit(async (tx) => ...)`; reading proxies after commit throws `Cannot use a settled overlay`.
- **Per-model thinking config:** Never hardcode `thinkingLevel: 'minimal'` (`gemini-3.7/3.8-flash` reject it with HTTP `400`).
- **Strip `simulateCrashAfterTool`:** Remove test-only HTTP crash hooks from `AskRequestSchema` before any staging/prod deploy.

## 8. Commands
- `npm run typecheck` — strict TypeScript check (must exit `0` before finishing any code step).
- `npm test` — Vitest Workers pool (`--project workers`) + Postgres Forced-RLS contract suite (`--project contract`) using recorded model answers and 100% synthetic data (`0` live keys); also enforced on every push/PR by `.github/workflows/ci.yml` against an ephemeral `postgres:16` container.
- `npm run eval:mcp-tools` — deterministic 20-case MCP tool-selection eval (`$0.00`, target `>= 18 / 20`; blocking in CI).
- `npm run eval` — Promptfoo live evals (`--no-cache`, synthetic fixtures only; ask founder before running paid calls).

## 9. Never List
- **Never** guess Pi Durable / `agents` APIs — read `node_modules/@earendil-works/pi-durable/README.md` and installed types first.
- **Never** write implementation code before `spec.md` and failing tests are committed, or edit a failing test to pass broken code.
- **Never** trust `orgId`, role, or money totals from tool input or LLM math — compute sums/dedup deterministically in TypeScript and derive tenant/role from verified auth + DB re-check.
- **Never** delete, hide, exclude off-record (permanent refusal of any "Exclude / Hide Item" toggle), or auto-expense Suspense items, or release a Monthly Close Pack without `human:expert` sign-off (KSoR Rules 06 & 10).
- **Never** commit secrets, `.dev.vars`, PII, real shop names, or real `PILOT-01` financial outputs to Git, and **never** run `git commit`, `git tag`, `git push`, or cloud deploys without explicit founder approval.
