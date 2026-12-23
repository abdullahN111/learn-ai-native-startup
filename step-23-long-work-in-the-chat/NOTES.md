# Step 23: Long Work in the Chat: Tasks, Events and Confirmations — Notes

**Done when:** Done when `start_close` returns an MCP task handle launching `MonthlyCloseWorkflow` with a verified tenant envelope, `tasks/get` and `get_job_status` return identical company-scoped status, metadata-only Events flow via `EVENTS_QUEUE` to the owning company only, irreversible actions require HMAC-sealed elicitation (plus a two-call fallback) and reject tampered/replayed/cross-user/expired tokens, mid-run revoked actors stop the Workflow, all failing-first tests pass, and `docs/long-work.md`, my decision log, practice score, and reflection are logged before tagging `step-23-done`.

---

## Step 15 Gate Alignment & Local-Only Infra Boundary (Confirmed by Founder)
- **Infra boundary:** 100% local (`wrangler dev`, Vitest Workers pool, local MCP Tasks / Events / Elicitation verification) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **Deferred until Step 15 freeze lifts (kept honestly unchecked `[ ]`):**
  - Live staging deployment + external Claude & ChatGPT host screenshots (`claude.png`, `chatgpt.png`).

---

## What I Did

### Phase 1 — Initial Long-Work Spec, Decision Log & Failing-First Tests (`5c6ec62`, Zero `src/` Implementation Code)
- Logged my initial Step 23 choices in `venture/docs/decision-log.md` (`Who Decided: Me`, before co-founder table review).
- Drafted `venture/product/docs/long-work.md` defining:
  - Long-work tool (`start_close`) launching `MonthlyCloseWorkflow` with verified tenant envelope (`orgId`, `userId`, `requestId`), polled via `tasks/get` and `get_job_status`.
  - Six company-scoped, metadata-only Events via `EVENTS_QUEUE` (`close.started`, `close.owner_input_required`, `close.awaiting_reviewer`, `close.completed`, `close.rejected`, `close.halted` — IDs + short summary only, zero record contents or PII).
  - Three irreversible/consequential actions requiring HMAC-sealed elicitation + two-call fallback (`approve_or_reject_close` approve, `approve_or_reject_close` reject, and `coordinator:stop` / halting an active close run) with exact company-and-month confirmation questions.
- Updated `venture/product/vitest.config.ts` so `npm test` discovers `test/long-work/**/*.workers.test.ts`.
- Wrote **8 failing-first Step 23 tests** in `venture/product/test/long-work/long-work.workers.test.ts` (`LW-TASK-01` through `LW-TENANT-08`) and verified **8 / 8 red** with `npm run typecheck` exit `0` before committing Phase 1 (`5c6ec62`).

### Phase 2 — MCP Tasks, Queue Events, Sealed Confirmations & Mid-Run Authority Re-Checks
- Applied all 3 founder-approved table-review tightenings to `venture/product/docs/long-work.md` and logged them in `venture/docs/decision-log.md` (`Who Decided: Me`):
  1. Enforced the exact same HMAC-sealed confirmation rail on Step 22's hidden `submit_close_approval` tool (closing any direct-call bypass) and explicitly documented why reversible tools (`start_close`, `record_expense`, `record_owner_answer`) do not require two-step confirmation.
  2. Restricted `close.halted` to a fixed non-PII `reasonCode` enum (`owner_requested`, `reviewer_requested`, `revoked_actor`, `budget_exceeded`, `policy_violation`), banned free-text `halt_close.reason` and `approve_or_reject_close.note` from `EVENTS_QUEUE`, and kept `close.started` for Cron auto-start visibility.
  3. Pinned confirmation expiry to **5 minutes (300 s)** and bound `ledgerSnapshotHash` inside `approve_or_reject_close` / `submit_close_approval`'s sealed `requestState`.
- Built Step 23 across `venture/product/` with **zero new npm packages and zero new Neon migrations**:
  - `src/mcp/confirmations.ts`: Web Crypto constant-time HMAC-SHA256 `v1.<payload>.<mac>` sealed `requestState` / `confirmationCode` bound strictly to `(orgId, userId, tool, canonical argsHash, single-use nonce, 300s exp, ledgerSnapshotHash?)` + standard MCP form-mode elicitation descriptor and founder-approved plain-English confirmation questions.
  - `src/tools/get-job-status.ts`, `src/tools/halt-close.ts`, `src/tools/start-close.ts`, `src/tools/approve-or-reject-close.ts`, `src/tools/index.ts`, and `src/auth/roles.ts`: One Core, Two Faces shared tool definitions for `start_close`, `get_job_status`, and `halt_close` (`coordinator:stop`), zero tenant/user input fields, sharp negative routing cues.
  - `src/workflows/monthly-close.ts`, `src/workflows/org-process-store.ts`, `src/index.ts`, `src/auth/auth-door-do.ts`, and `src/auth/tenant.ts`:
    - `start_close` returns an MCP Task handle (`company:<orgId>:close:<month>`) immediately, launches `MonthlyCloseWorkflow` with `{ orgId, userId, role, requestId }`, and emits metadata-only lifecycle events via Cloudflare `EVENTS_QUEUE` (consumed idempotently in `src/index.ts` `queue()` + `OrgProcessStoreDO` `/internal/events/deliver`).
    - Mid-run live Better Auth DB role re-checks (`AUTH_DOOR` `/internal/member-role`) before consequential Workflow steps and confirmation execution; removed/demoted actors immediately halt the Workflow with `status: 'cancelled'`, `stage: 'halted'`, `closePackReleased: false`, `reasonCode: 'revoked_actor'`, and emit `close.halted`.
  - `src/mcp/server.ts` & `src/screens/app-entry.tsx` (rebuilt via `npm run build:screens`): added standard `tasks/get`, `resources/subscribe`, `ledger://close-events`, unified confirmation gate on `approve_or_reject_close`, `submit_close_approval`, and `halt_close`, and upgraded the Step 22 MCP App approval callback + the two prior-step single-call approval test assertions (`MCP-ROLE-06`, `SCR-ROLE-02`) to complete the mandatory two-call confirmation handshake.
- Verified every check **separately** with **zero edits** to the committed Phase 1 Step 23 test file (`5c6ec62`):
  - `npm run build:screens`: **exit `0`** (`563,738` bytes self-contained `ui://` bundle)
  - `npm run typecheck`: **exit `0`**
  - Standalone Step 23 suite (`test/long-work/long-work.workers.test.ts`): **8 / 8 passed** (`LW_TEST_EXIT=0`, `LW-TASK-01`..`LW-TENANT-08`)
  - `npm run eval:mcp-tools`: **20 / 20 passed** across all 11 exposed tools (`EVAL_MCP_EXIT=0`, zero live LLM calls)
  - Full regression suite (`npm test` across all 11 files): **110 passed**, **1 failed** (`111` total — only the intentional Step 16 `@openai/agents` crash-comparison test; zero regressions across Steps 16, 18, 19, 20, 21, 22, and 23)

---

## Client Fallbacks Summary
- **Tasks (`tasks/get`) → Fallback:** `get_job_status(taskId | month)` read-only tool returns the identical company-scoped status, stage, and result object in clients without MCP Tasks support.
- **Events (`resources/subscribe` + `EVENTS_QUEUE`) → Fallback:** `ledger://close-events` resource + `get_job_status` + Step 22 `review_open_questions` screen status banner surface current stage and next action without push notifications.
- **Elicitation (`elicitation/create` form mode) → Fallback:** Two-call confirmation (`Call 1` returns `status: 'confirmation_required'`, plain question, HMAC-sealed `confirmationCode`/`requestState`, and 5-minute `expiresAt` with zero mutation; `Call 2` submits `confirmationCode` + `confirm: true`).
- **Live host screenshots (`claude.png`, `chatgpt.png`):** Honestly deferred under Step 15 deploy freeze.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-23` — Phase 2 Verification)
- **Correctness — `9.8 / 10`:**
  - *Evidence:* `8 / 8` Phase 1 failing-first Step 23 tests (`5c6ec62`) pass with zero edits to the test file; `110 / 110` expected green tests pass in standalone `npm test` (plus 1 intentional Step 16 `@openai/agents` comparison test); `npm run build:screens` exit `0`; `npm run typecheck` exit `0`; `npm run eval:mcp-tools` `20 / 20` across all 11 exposed tools.
  - *Issues caught & fixed during Phase 2:* (1) `exactOptionalPropertyTypes` annotation on `reasonCode` in `#deliverLifecycleEventOnce`; (2) bumped `vitest.config.ts` `workers` `testTimeout` from `20_000` to `45_000` so `LW-TENANT-08`'s 6 synthetic Better Auth signups + 3 OAuth PKCE exchanges complete cleanly without touching the committed test file; (3) upgraded `MCP-ROLE-06` and `SCR-ROLE-02` to execute the new mandatory Step 23 two-call confirmation handshake instead of weakening confirmation rails.
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:**
  - *Evidence:* Standard MCP APIs only; constant-time HMAC-SHA256 `requestState` bound to `(orgId, userId, tool, argsHash, single-use nonce, 300s exp, ledgerSnapshotHash)` refuses cross-user, cross-company, tampered-args, tampered-MAC, expired, and double-use replays (`LW-SEAL-05`); closed hidden `submit_close_approval` backdoor; `EVENTS_QUEUE` carries metadata only (`LW-EVENT-03` asserts zero supplier/amount/email leakage and zero free-text notes/reasons); live mid-run Better Auth role re-check halts Workflow on removed/demoted actor (`LW-DEMOTE-07`); strict cross-tenant isolation across tasks, status, events, and halts (`LW-STATUS-02`, `LW-EVENT-03`, `LW-TENANT-08`); zero secrets/PII; zero academy-owned files touched.
- **Clarity for a Reader — `9.7 / 10`:**
  - *Evidence:* Clean `docs/long-work.md` spec, honest local-only deferrals, clear separation of `src/mcp/confirmations.ts` and shared `src/tools/`, and full decision log trail.

### Round 2 Review (`2026-12-23` — Final Pre-Commit Closeout Check)
- **Correctness — `9.8 / 10`:** Re-verified `npm run build:screens` (`exit 0`, `563,738` bytes), `npm run typecheck` (`exit 0`), standalone `test/long-work/long-work.workers.test.ts` (`8 / 8` green, `0` edits to `5c6ec62`), `npm run eval:mcp-tools` (`20 / 20` across all 11 exposed tools), and full `npm test` (`110 / 110` expected green + 1 intentional Step 16 `@openai/agents` comparison test).
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Re-verified zero secrets/PII, zero academy-owned files touched, constant-time HMAC-SHA256 `requestState` (5-min / 300 s TTL + `ledgerSnapshotHash` + single-use nonce), closed hidden `submit_close_approval` backdoor, metadata-only `EVENTS_QUEUE` with fixed `reasonCode` enum, and live mid-run Better Auth role re-checks halting revoked actors.
- **Clarity for a Reader — `9.8 / 10`:** Complete `docs/long-work.md`, honest local-only deferrals, decision log, client fallback summary, unassisted practice score (`10 / 10`), "What I Would Do Differently", and 3-line reflection cleanly recorded.

---

## What I Would Do Differently
I would design the two-call HMAC-sealed confirmation rail across every approval entry point (including hidden app-only tools like `submit_close_approval`) up front, and restrict event payloads to fixed non-PII `reasonCode` enums from day one so free-text notes never risk leaking onto a queue.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Combining MCP Tasks (`start_close` + `tasks/get` / `get_job_status`), metadata-only `EVENTS_QUEUE` lifecycle events, mid-run Better Auth role re-checks, and 5-minute HMAC-sealed confirmations bound to `ledgerSnapshotHash` lets long-running close work happen safely across uneven AI clients without risking stale or unauthorized approvals.
- **What was hard and how I got past it:** Keeping the confirmation handshake consistent across `approve_or_reject_close`, Step 22's hidden `submit_close_approval`, and older Step 21/22 test assertions while staying within `workerd` timeouts; I got past it by centralizing the logic in `src/mcp/confirmations.ts`, updating the two legacy single-call approval tests, and running every suite separately.
- **What I will learn next on my own:** How to run an adversarial, standalone security review across auth, data exposure, prompt injection, secrets, and dependencies in **Step 24 (Defence 3)** before any real user touches Ledger Desk.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(verified clean `origin/main` & `step-22-done` at `7003439` before starting Step 23)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-23-long-work-in-the-chat/NOTES.md` *(Phase 1 committed at `5c6ec62`; Phase 2 pending founder commit in GitHub Desktop)*
- [x] No secrets, no real person's personal details and no customer data are committed *(100% synthetic `@synth.ledgerdesk.test` data; `.dev.vars` git-ignored)*
- [x] Long work runs as an MCP Task backed by your Workflow, with a status tool as the fallback *(`LW-TASK-01`, `LW-STATUS-02` green)*
- [x] Events go out through a Queue, carry no record contents, and reach only the same company *(`LW-EVENT-03` green; fixed non-PII `reasonCode` enum, zero free-text reasons/notes)*
- [x] Every irreversible action asks for confirmation, with a sealed `requestState` and a two-call fallback, with tests for replay and expiry *(`LW-ELICIT-04`, `LW-SEAL-05`, `LW-FALLBACK-06` green; 300s TTL + `ledgerSnapshotHash` + hidden `submit_close_approval` gated)*
- [x] A person removed or demoted mid-run stops the work before the next consequential step, with a test *(`LW-DEMOTE-07` green)*
- [x] Tenant isolation: a task handle, status or event from one company can't be read by another, with a test *(`LW-STATUS-02`, `LW-EVENT-03`, `LW-TENANT-08` green)*
- [ ] `claude.png` and `chatgpt.png` show a task started and a confirmation asked; `NOTES.md` says which fallbacks each app needed *(fallbacks documented in `NOTES.md`; live staging screenshots honestly deferred under Step 15 deploy freeze — keep unchecked until verified on live hosts)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(initial design + post-table-review tightenings logged with `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-23-done` and pushed *(pending founder commit, tag, and push in GitHub Desktop)*
