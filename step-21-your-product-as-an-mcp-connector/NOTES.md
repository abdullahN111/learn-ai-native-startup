# Step 21: Your Product as an MCP Connector — Notes

**Done when:** Done when the stateless `/mcp` server exposes our shared Slice A tools, resources, and close-prep prompt behind Better Auth OAuth and Step 20's tenant/role door, all failing-first MCP tests pass (validation, cross-tenant, role/payroll gating, exact-decimal `ask_books`, prompt injection, expired token), `docs/mcp-tools.md`, the 20-request local tool-selection eval, my decision log, practice score, and reflection are logged, and `step-21-done` is tagged.

---

## Step 15 Gate Alignment & Local-Only Infra Boundary (Confirmed by Founder)
- **Infra boundary:** 100% local (`wrangler dev`, Vitest Workers pool, local simulated Claude & ChatGPT `Accept`/CORS/header harness) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **Deferred until Step 15 freeze lifts (kept honestly unchecked `[ ]`):**
  - Live staging deployment + external Claude & ChatGPT connector screenshots (`claude.png`, `chatgpt.png`).
  - Live-LLM scoring run of `evals/tool-selection.jsonl` (scored locally via a deterministic/recorded harness in Step 21; live LLM run deferred until explicitly authorized).

---

## What I Did

### Phase 1 — Initial Tool Design & Failing-First Tests (`2629680`, Zero `src/` Implementation Code)
- Logged my initial Step 21 MCP tool-surface, typed `ask_books` query/payroll-gating, and resource/prompt design in `venture/docs/decision-log.md` (`Who Decided: Me`, before co-founder review).
- Drafted `venture/product/docs/mcp-tools.md` covering all 7 shared Slice A tools (`query_monthly_close_summary`, `list_open_questions`, `record_owner_answer`, `list_exceptions`, `approve_or_reject_close`, `record_expense`, `ask_books`), two tenant-scoped resources (`ledger://chart-of-accounts`, `ledger://close-report/{month}`), and one routine prompt (`prepare_monthly_close` — "Prepare this month's close").
- Updated `venture/product/vitest.config.ts` so `npm test` discovers `test/mcp/**/*.workers.test.ts` (Workers pool).
- Wrote **8 failing-first Step 21 tests** in `venture/product/test/mcp/mcp-connector.workers.test.ts` (`MCP-SHARED-01` through `MCP-RESOURCES-PROMPT-08`), verified **8 / 8 red** with `npm run typecheck` exit `0` before committing Phase 1 (`2629680`).

### Phase 2 — Stateless `/mcp` Server, Better Auth OAuth 2.1 + PKCE, Shared Tool Layer & Local Eval
- Applied all 6 founder-approved table-review tightenings to `venture/product/docs/mcp-tools.md` and logged them in `venture/docs/decision-log.md` (`Who Decided: Me`).
- Installed `@modelcontextprotocol/server@2.4.0` (exact match for `agents@~0.35.0`) and `@better-auth/mcp@1.7.31` (exact match for `better-auth@^1.7.31`).
- Created and applied `venture/product/src/dsor/migrations/004_step21_mcp_oauth.sql` to Neon `dev` (`npm run db:migrate`, `MIGRATE=0`):
  - Exact Better Auth `jwt()` + `@better-auth/mcp@1.7.31` tables (`"jwks"`, `"oauthClient"`, `"oauthResource"`, `"oauthClientResource"`, `"oauthRefreshToken"`, `"oauthAccessToken"`, `"oauthConsent"`, `"oauthClientAssertion"`), verified directly via `getAuthTables()`.
  - Tenant-scoped `mcp_audit_logs` under Forced RLS (`correlation_id`, `org_id`, `user_id`, `role`, `method`, `tool_name`, `outcome`, `duration_ms` — zero record contents) with least-privilege grants for `ledger_desk_app`.
- Extended the single shared tool layer (`venture/product/src/tools/`) and single role table (`src/auth/roles.ts`):
  - Added `src/tools/untrusted.ts` (`untrustedData: true` + `dataBoundaryNotice` framing), `src/tools/list-open-questions.ts`, and `src/tools/list-exceptions.ts`.
  - Upgraded `src/tools/ask-books.ts` with 5 fixed typed queries (`spend_by_category`, `spend_by_supplier`, `cash_position`, `monthly_pnl_summary`, `period_comparison`), strict Chart of Accounts enum, exact `BigInt` PKR minor-unit arithmetic, period/`asOfDate`/entry citations, incomplete-month warnings, empty-period abstention, and `viewer` owner-only gating on `cash_wages`, `staff_advances`, and `owner_drawing_personal` (by enum AND question aliases, plus redacted summaries).
  - Upgraded `src/tools/record-expense.ts` (signed expiring `receiptUploadLink` when AI host cannot attach a file; kept `destructiveHint: true` and Step 18 backward compatibility), `src/tools/approve-or-reject-close.ts` (requires non-empty `note` on `reject`), `src/tools/record-owner-answer.ts` (tightened description fixing `TS-06`), and `src/tools/index.ts` (`MCP_EXPOSED_TOOL_DEFINITIONS` directly referencing the exact shared objects in `SLICE_A_TOOL_DEFINITIONS`).
- Built Better Auth OAuth 2.1 + PKCE (`src/auth/index.ts`, `src/auth/auth-door-do.ts`, `src/auth/tenant.ts`) serving RFC 9728 (`/.well-known/oauth-protected-resource`) and RFC 8414 (`/.well-known/oauth-authorization-server`), verifying Bearer tokens (both JWT via `requireMcpAuth` and Better Auth opaque tokens) with live DB membership re-check on every `/mcp` call.
- Built the stateless remote MCP server at `/mcp` (`src/mcp/server.ts`, `src/workflows/org-process-store.ts`, `src/index.ts`) using Cloudflare's `createMcpHandler` (`agents/mcp/server`, created once at module level, never `McpAgent`), exposing all 7 shared tools, 2 tenant-scoped resources (`ledger://chart-of-accounts`, `ledger://close-report/{month}`), 1 prompt (`prepare_monthly_close`), Claude/ChatGPT CORS & `Accept` normalization, `x-correlation-id` tracing, and `/api/v1/mcp/audit-logs` with zero record contents.
- Verified with **zero edits** to the committed Phase 1 test file (`2629680`):
  - `npm run typecheck`: **exit `0`**
  - Standalone `npm test`: **94 passed** across all 9 test files (**8 / 8** Step 21 MCP tests, **20 / 20** Step 20 tenant/WhatsApp/Neon tests, **22 / 22** Step 19 workflow/SSoR/outbox tests, **39 / 39** Step 18 worker/DSoR tests, **5 / 6** Step 16 tests with only the intentional `@openai/agents` Step 16 crash-comparison failure).
  - Local `wrangler dev` end-to-end verification (`npm run demo:step21`, `http://127.0.0.1:8799`, `DEMO21=0`): verified RFC 9728/8414 discovery, OAuth 2.1 PKCE token exchange, Claude-style `tools/list` (`7` tools), and ChatGPT-style `record_expense` returning `amountPkr: "4250.50"`, `hasUploadLink: true`, and `x-correlation-id`.

---

## Tool-Selection Eval (`evals/tool-selection.jsonl`)
- **Mode:** Deterministic local description-scoring harness (`npm run eval:mcp-tools`, zero live LLM calls; live-LLM run honestly deferred under Step 15/21 zero-live-LLM rail).
- **Round 1 Score:** **19 / 20** — 1 miss on `TS-06` (*"Log my clarification on open question ent_susp_004 for November 2026: it was my personal household withdrawal, book as Owner's Drawings."* routed to `list_open_questions` `20.0` vs `19.0` because `record_owner_answer`'s legacy Step 18 description lacked `"open question"` and `"Owner's Drawings"`).
- **Round 2 Score (after founder-approved `record_owner_answer` description rewrite):** **20 / 20** (target `>= 18 / 20`; `15 / 15` normal, `3 / 3` no-tool `TS-16`..`TS-18`, `2 / 2` ambiguous `TS-19`..`TS-20`; `TS-06` now passes cleanly as `record_owner_answer` with `conf=0.61`).

---

## Co-Founder Review & Challenge
- **Phase 1 table review:** Completed; all 6 founder-selected tightenings applied and logged in `venture/docs/decision-log.md`.
- **Phase 2 `TS-06` rewrite:** Applied founder-approved rewrite to `src/tools/record-owner-answer.ts` and `docs/mcp-tools.md`, raising local tool-selection accuracy from `19 / 20` to `20 / 20` and logged in `venture/docs/decision-log.md`.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-23` — Phase 2 Verification)
- **Correctness — `9.6 / 10`:**
  - *Evidence:* `8 / 8` Phase 1 failing-first MCP tests (`2629680`) pass with zero edits to the test file; `94 / 94` expected green tests pass in standalone `npm test` (plus 1 intentional Step 16 `@openai/agents` comparison test); `004_step21_mcp_oauth.sql` applied cleanly on Neon `dev` (`MIGRATE=0`); `npm run typecheck` exit `0`; `npm run demo:step21` exit `0` (`STEP21_LOCAL_DEMO=OK`); `eval:mcp-tools` scored `19 / 20`.
  - *Gap caught in Round 1:* `TS-06` routed to `list_open_questions` due to `record_owner_answer`'s short legacy description.
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:**
  - *Evidence:* Zero `McpAgent` usage (stateless `createMcpHandler` created once at module level); zero direct `pg` imports in `src/tools/`, `src/mcp/`, `src/channels/`, or `src/workflows/`; zero `companyId`/`orgId`/`userId` inputs across all 7 tools; Better Auth OAuth 2.1 + live DB membership re-check on every `/mcp` call (`MCP-ROLE-06` proves immediate `403` after member removal); `viewer` blocked from `cash_wages`, `staff_advances`, and `owner_drawing_personal` (`MCP-BOOKS-04`); prompt-injection note framed as untrusted data with zero approvals (`MCP-INJECT-07`); safe correlation-ID logging with zero record contents (`MCP-RESOURCES-PROMPT-08`); zero secrets, PII, or real `PILOT-01` data; zero academy-owned files touched.
- **Clarity for a Reader — `9.6 / 10`:**
  - *Evidence:* Clear `docs/mcp-tools.md` spec, honest local-only deferrals clearly separated from completed items, reproducible `demo:step21` and `eval:mcp-tools` scripts.

### Round 2 Review (`2026-12-23` — Post-Polish Final Check)
- **Correctness — `9.8 / 10`:** Applied founder-approved `record_owner_answer` description rewrite in `src/tools/record-owner-answer.ts` and `docs/mcp-tools.md`; re-verified `npm run typecheck` (`exit 0`), `npm run eval:mcp-tools` (**`20 / 20`**, `TS-06` fixed), and all **8 / 8** Step 21 MCP tests (`test/mcp/mcp-connector.workers.test.ts`, `MCP_TEST=0`, zero edits to `2629680`).
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Re-verified zero `McpAgent` usage, zero direct `pg` imports outside `src/dsor/`, zero tenant/user ID tool inputs, live DB revocation on OAuth tokens, untrusted-data framing, zero record contents in MCP audit logs, zero secrets/PII, and zero academy-owned files touched.
- **Clarity for a Reader — `9.8 / 10`:** Every tool's positive and negative routing cues align across `docs/mcp-tools.md`, `src/tools/`, and `evals/tool-selection.jsonl`, with local-only deferrals documented honestly.

---

## What I Would Do Differently
I would tighten every tool's model-facing description (what it is for *and* what it is not for) before writing the eval harness, so older short descriptions like `record_owner_answer` don't cause avoidable routing misses like TS-06.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Exposing the exact same `src/tools/` layer over a stateless `/mcp` handler (`createMcpHandler`) behind Better Auth OAuth 2.1 + PKCE and Step 20's tenant/role door lets Claude and ChatGPT reuse all our Ledger Desk safety rails without duplicating business logic.
- **What was hard and how I got past it:** Getting Better Auth's OAuth redirect handling, local `demo:step21`, and Windows Vitest/Wrangler processes to finish cleanly without hanging; I got past it by running `npm test` and `demo:step21` separately and inspecting the TS-06 tool-description miss directly.
- **What I will learn next on my own:** How to attach an interactive `@modelcontextprotocol/ext-apps` review/approval screen (`ui://`) with a plain-text fallback and per-user draft DO state in **Step 22**.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(confirmed at start of Step 21)*
- [x] This step's work is committed in `venture/`, with your notes in `step-21-your-product-as-an-mcp-connector/NOTES.md` *(committed across `2629680` Phase 1 failing tests and `71e784d` full Step 21 build)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `0` secrets/PII/real `PILOT-01` data; `.dev.vars` git-ignored)*
- [ ] A stateless MCP server at `/mcp` built with `createMcpHandler`, signed in through Better Auth, working in the MCP Inspector, Claude and ChatGPT (`claude.png`, `chatgpt.png`) *(stateless `/mcp` + Better Auth OAuth + Claude/ChatGPT header compatibility proven locally in `MCP-OAUTH-02` & `demo:step21`; live Claude/ChatGPT staging screenshots honestly deferred under Step 15 deploy freeze — keep unchecked until verified on live hosts)*
- [x] The MCP tools come from the same shared tool layer as the worker, with a test that both use the same definitions *(`MCP_EXPOSED_TOOL_DEFINITIONS` references `SLICE_A_TOOL_DEFINITIONS` directly; `MCP-SHARED-01` green)*
- [x] Every tool has a description written for the model, a tight schema, structured output and correct annotations *(`docs/mcp-tools.md`, `src/tools/`, `MCP-SHARED-01`, `MCP-VALID-03` green)*
- [x] Financial questions are answered by typed queries computed in code, never by the model's arithmetic, each answer citing its period, its as-of date and its entries, with a test that totals match the ledger and one that a viewer can't see owner-only lines *(`src/tools/ask-books.ts`, `MCP-BOOKS-04` green)*
- [x] The role is checked in code on every tool call; a record that tells the model what to do is treated as data, with a test *(`src/auth/roles.ts`, `src/tools/untrusted.ts`, `MCP-ROLE-06`, `MCP-INJECT-07` green)*
- [ ] The tool-selection eval of twenty requests shows the model picks the right tool, with its score in `NOTES.md` *(local deterministic proxy scored `20 / 20` after Round 2 `TS-06` fix; live-LLM run honestly deferred under zero-live-LLM rail — keep unchecked until a live model run is authorized)*
- [x] Tenant isolation: a person from one company, connected through Claude, can't reach another company's work through any tool or resource, with a test *(`MCP-TENANT-05` green across all tools, resources, spoofed headers, and spoofed args)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(initial design, post-table-review tightenings, and Round 2 `TS-06` rewrite logged with `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-21-done` and pushed *(verified `step-21-done` at `71e784d`; pushed to `origin`)*
