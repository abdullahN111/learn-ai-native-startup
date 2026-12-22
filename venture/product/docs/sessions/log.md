# AI Session Log — Ledger Desk (`venture/product/docs/sessions/log.md`)

Chronological record of coding sessions in `venture/product/` starting from Step 18. Use [`template.md`](template.md) for every new session.

### Session 2026-12-22 — Step 18 Phase 1: Failing Tests First (Durable Worker + DSoR Contract)
- **AI Tool & Mode:** Antigravity (Gemini) · Branch: `main`
- **Files Read First:** `AGENTS.md`, `step-18-build-the-durable-worker/README.md`, `venture/CLAUDE.md`, `venture/product/CLAUDE.md`, `venture/product/docs/architecture.md`, `venture/product/spec.md`, `venture/product/docs/sessions/template.md`, `venture/ksor/build.lock.json`, `node_modules/@earendil-works/pi-durable/README.md`
- **Goal:** Write failing tests covering all 13 `spec.md` failure cases, one DO per conversation, crash-after-posting idempotency, simultaneous messages, signed expiring approvals, `record_expense` with R2 receipts, admitted-only KSoR rules, and the DSoR governed-door contract + cross-tenant suite before writing any Step 18 worker code.
- **Done When:** Every Step 18 test in `test/step18-durable-worker.test.ts` and `test/contract/dsor-contract.test.ts` fails cleanly under `vitest run`, `npm run typecheck` exits `0`, zero files under `src/` are modified, and the founder commits Phase 1 in GitHub Desktop.
- **Scope & Rail Check:**
  - Fits Slice A / `venture/docs/scope.md`? Yes (all 13 failure cases + Slice A tools only)
  - Touches customer records strictly via `src/dsor/` + verified `orgId` + Forced RLS? Yes (enforced in `test/contract/dsor-contract.test.ts`)
  - Zero PII, zero secrets, zero real `PILOT-01` financials in repo? Yes (100% synthetic `org_synth_alpha` / `org_synth_beta`)
- **What Changed:**
  - `step-18-build-the-durable-worker/NOTES.md` — initialized Step 18 notes with draft "Done when" and unchecked checklist
  - `venture/product/test/step18-durable-worker.test.ts` — failing tests for all 13 `spec.md` failure cases, durability, approvals, R2 receipts, and KSoR admission
  - `venture/product/test/contract/dsor-contract.test.ts` — failing DSoR Section 21 requirement-ID, contract, and cross-tenant tests for both `fake` and `native-neon` adapters
- **Tests & Evals Run:**
  - `npm run typecheck`: PASS (`exit 0`, strict TypeScript)
  - `npx vitest run test/step18-durable-worker.test.ts test/contract/dsor-contract.test.ts`: `0 passed / 39 failed` (`19/19` worker/spec failure tests failing cleanly with HTTP `404` / missing DO hook; `20/20` DSoR contract + cross-tenant tests failing cleanly across `fake` and `native-neon` because `src/dsor/` does not exist yet)
  - `npm run eval`: N/A (Phase 1 — zero live LLM calls)
- **Decisions Made (Logged in `venture/docs/decision-log.md`?):**
  - None yet (Step 18 design debate happens in Phase 7).
- **Open Issues / Next Session Hand-Off:**
  - Founder to confirm/edit "Done when" sentence in `step-18-build-the-durable-worker/NOTES.md`, decide on free-tier Neon `dev` branch provisioning for `native-neon`, and commit Phase 1 failing tests before Phase 2 build starts.

### Session 2026-12-22 — Step 18 Phases 2–4: Durable Worker, DSoR Governed Door, Slice A Tools & Signed Approvals
- **AI Tool & Mode:** Antigravity (Gemini) · Branch: `main` (after Phase 1 commit `7a9ee53`)
- **Files Read First:** `venture/product/src/pi-worker.ts`, `src/pi-runtime.ts`, `src/recorded-brain.ts`, `src/contracts.ts`, `src/index.ts`, `venture/toolkit/cost-model/SPEC.md`, `venture/toolkit/cost-model/model.ts`
- **Goal:** Build the Slice A Pi Durable worker, `src/dsor/` governed door (`fake` + `native-neon` + SQL Forced RLS migration), single-definition tools in `src/tools/`, admitted-only KSoR loader, local R2 receipts, and signed expiring approval links against the committed Phase 1 tests without modifying any test.
- **Done When:** `npm run typecheck` exits `0`, `test/step18-durable-worker.test.ts` passes `19/19`, `test/contract/dsor-contract.test.ts` passes `10/10` on `fake` (and `10/10` on `native-neon` once Neon `dev` `DATABASE_URL` is added to `.dev.vars`), Step 16 Pi Durable regression passes `3/3`, and zero tools import `pg`/Neon directly.
- **Scope & Rail Check:**
  - Fits Slice A / `venture/docs/scope.md`? Yes (all 6 `spec.md` tools + all 13 failure cases; zero out-of-scope features)
  - Touches customer records strictly via `src/dsor/` + verified `orgId` + Forced RLS? Yes (`0` `pg`/Neon imports in `src/tools/*.ts`; `native-neon` enforces `SET LOCAL ROLE ledger_desk_app` `NOBYPASSRLS` + `SET LOCAL app.current_org_id` with zero in-memory fallback)
  - Zero PII, zero secrets, zero real `PILOT-01` financials in repo? Yes (100% synthetic `org_synth_alpha` / `org_synth_beta`; secrets stay in git-ignored `.dev.vars`)
- **What Changed:**
  - `venture/product/package.json` & `wrangler.jsonc` & `.dev.vars.example` — installed `pg`/`@types/pg`, added `db:migrate` script, added local R2 binding `RECEIPTS_BUCKET`
  - `venture/product/src/ksor/admitted-rules.ts` — build-time admitted-only KSoR loader (`20` `stable` rules from `venture/ksor/build.lock.json`, `0` drafts)
  - `venture/product/src/dsor/` — exact `BigInt` money (`money.ts`), Section 21 pipeline (`pipeline.ts`), `LedgerPort` (`types.ts`), `fake`, `native-neon`, `do-sqlite` adapters, PG 16+ Forced RLS & append-only audit migration (`migrations/001_step18_dsor_and_worker.sql`), and `migrate.mjs`
  - `venture/product/src/tools/` — single-definition Slice A tools (`query_monthly_close_summary`, `ask_books`, `record_expense`, `start_close`, `record_owner_answer`, `approve_or_reject_close`) calling only `src/dsor/`
  - `venture/product/src/approvals/signed-links.ts` & `src/instructions/ledger-desk-v1.ts` — Web Crypto HMAC-SHA256 signed expiring approval links and versioned worker instructions
  - `venture/product/src/pi-worker.ts` & `src/index.ts` & `src/contracts.ts` — `company:<orgId>:conversation:<conversationId>` DO naming, `onWake` alarm hibernation, `api.memo()` idempotency, per-DO serialization, internal test-only crash hook (zero crash flags on Step 18 HTTP schema)
- **Tests & Evals Run:**
  - `npm run typecheck`: PASS (`exit 0`, strict TypeScript)
  - `test/step18-durable-worker.test.ts`: `19 passed / 0 failed`
  - `test/contract/dsor-contract.test.ts`: `10 passed (fake) / 10 waiting on Neon dev DATABASE_URL (native-neon)`
  - `test/worker.test.ts -t "pi-durable"`: `3 passed / 0 failed` (zero Step 16 regressions)
- **Decisions Made (Logged in `venture/docs/decision-log.md`?):**
  - None yet (Phase 7 design debate pending).
- **Open Issues / Next Session Hand-Off:**
  - Founder to add free-tier Neon `dev` branch `DATABASE_URL` to git-ignored `venture/product/.dev.vars`, then run `npm run db:migrate` and verify `39/39` green across both `fake` and `native-neon`.
