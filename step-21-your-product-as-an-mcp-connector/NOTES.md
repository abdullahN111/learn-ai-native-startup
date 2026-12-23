# Step 21: Your Product as an MCP Connector — Notes

**Done when:** Done when the stateless `/mcp` server exposes our shared Slice A tools, resources, and close-prep prompt behind Better Auth OAuth and Step 20's tenant/role door, all failing-first MCP tests pass (validation, cross-tenant, role/payroll gating, exact-decimal `ask_books`, prompt injection, expired token), `docs/mcp-tools.md`, the 20-request local tool-selection eval, my decision log, practice score, and reflection are logged, and `step-21-done` is tagged.

---

## Step 15 Gate Alignment & Local-Only Infra Boundary (Confirmed by Founder)
- **Infra boundary:** 100% local (`wrangler dev`, Vitest Workers pool, local MCP Inspector / simulated Claude & ChatGPT `Accept`/CORS/header harness) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **Deferred until Step 15 freeze lifts (kept honestly unchecked `[ ]`):**
  - Live staging deployment + external Claude & ChatGPT connector screenshots (`claude.png`, `chatgpt.png`).
  - Live-LLM scoring run of `evals/tool-selection.jsonl` (scored locally via a deterministic/recorded harness in Step 21; live LLM run deferred until explicitly authorized).

---

## What I Did

### Phase 1 — Initial Tool Design & Failing-First Tests (Zero `src/` Implementation Code Yet)
- Logged my initial Step 21 MCP tool-surface, typed `ask_books` query/payroll-gating, and resource/prompt design in `venture/docs/decision-log.md` (`Who Decided: Me`, before co-founder review).
- Drafted `venture/product/docs/mcp-tools.md` covering all 7 shared Slice A tools (`query_monthly_close_summary`, `list_open_questions`, `record_owner_answer`, `list_exceptions`, `approve_or_reject_close`, `record_expense`, `ask_books`), two tenant-scoped resources (`ledger://chart-of-accounts`, `ledger://close-report/{month}`), and one routine prompt (`prepare_monthly_close` — "Prepare this month's close").
- Updated `venture/product/vitest.config.ts` so `npm test` discovers `test/mcp/**/*.workers.test.ts` (Workers pool).
- Wrote failing-first Step 21 tests in `venture/product/test/mcp/mcp-connector.workers.test.ts` covering shared-tool parity, OAuth discovery & expired/missing token refusal, Claude/ChatGPT CORS & `Accept` normalization, input validation + actionable errors + structured output & text summary, `record_expense` signed receipt-upload link fallback, exact-decimal `ask_books` + `viewer` payroll/advances/drawings gating, cross-tenant refusal across every tool & resource, role enforcement (`viewer` & `owner` blocked from `approve_or_reject_close`), prompt-injection record returned strictly as untrusted data with zero side effects, and correlation-ID logging with zero record contents.

### Phase 2 — Stateless `/mcp` Server, Better Auth OAuth & Local Tool-Selection Eval
- *Pending Phase 1 commit and founder approval for package installs & Neon `dev` OAuth migration.*

---

## Co-Founder Review & Challenge
- *Pending Phase 1 tool-spec table review and Phase 2 five-request customer challenge.*

---

## Tool-Selection Eval (`evals/tool-selection.jsonl`)
- *Pending Phase 2 (deterministic/recorded local harness; live-LLM run honestly deferred under zero-live-LLM rail).*

---

## Dr. Gilsdorf Review Rounds
- *Pending Phase 2 completion.*

---

## What I Would Do Differently
- *To be filled in after Phase 2 review.*

---

## Practice Questions (Unassisted)
- **Score:** *Pending unassisted founder attempt (answer all 10 solo before opening `<details>`).*
- **Domains of misses:** *Pending.*

---

## Reflection
- **What I learned:** *Pending.*
- **What was hard and how I got past it:** *Pending.*
- **What I will learn next on my own:** *Pending.*

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(confirmed at start of Step 21)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-21-your-product-as-an-mcp-connector/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] A stateless MCP server at `/mcp` built with `createMcpHandler`, signed in through Better Auth, working in the MCP Inspector, Claude and ChatGPT (`claude.png`, `chatgpt.png`) *(live Claude/ChatGPT staging screenshots deferred under Step 15 deploy freeze — keep unchecked until verified on live hosts)*
- [ ] The MCP tools come from the same shared tool layer as the worker, with a test that both use the same definitions
- [ ] Every tool has a description written for the model, a tight schema, structured output and correct annotations
- [ ] Financial questions are answered by typed queries computed in code, never by the model's arithmetic, each answer citing its period, its as-of date and its entries, with a test that totals match the ledger and one that a viewer can't see owner-only lines
- [ ] The role is checked in code on every tool call; a record that tells the model what to do is treated as data, with a test
- [ ] The tool-selection eval of twenty requests shows the model picks the right tool, with its score in `NOTES.md` *(deterministic/recorded local harness in Step 21; live-LLM run deferred under zero-live-LLM rail)*
- [ ] Tenant isolation: a person from one company, connected through Claude, can't reach another company's work through any tool or resource, with a test
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-21-done` and pushed
