# Step 23: Long Work in the Chat: Tasks, Events and Confirmations — Notes

**Done when:** Done when `start_close` returns an MCP task handle launching `MonthlyCloseWorkflow` with a verified tenant envelope, `tasks/get` and `get_job_status` return identical company-scoped status, metadata-only Events flow via `EVENTS_QUEUE` to the owning company only, irreversible actions require HMAC-sealed elicitation (plus a two-call fallback) and reject tampered/replayed/cross-user/expired tokens, mid-run revoked actors stop the Workflow, all failing-first tests pass, and `docs/long-work.md`, my decision log, practice score, and reflection are logged before tagging `step-23-done`.

---

## Step 15 Gate Alignment & Local-Only Infra Boundary (Confirmed by Founder)
- **Infra boundary:** 100% local (`wrangler dev`, Vitest Workers pool, local MCP Tasks / Events / Elicitation verification) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **Deferred until Step 15 freeze lifts (kept honestly unchecked `[ ]`):**
  - Live staging deployment + external Claude & ChatGPT host screenshots (`claude.png`, `chatgpt.png`).

---

## What I Did

### Phase 1 — Initial Long-Work Spec, Decision Log & Failing-First Tests (Zero `src/` Implementation Code)
- Logged my initial Step 23 choices in `venture/docs/decision-log.md` (`Who Decided: Me`, before co-founder table review).
- Drafted `venture/product/docs/long-work.md` defining:
  - Long-work tool (`start_close`) launching `MonthlyCloseWorkflow` with verified tenant envelope (`orgId`, `userId`, `requestId`), polled via `tasks/get` and `get_job_status`.
  - Six company-scoped, metadata-only Events via `EVENTS_QUEUE` (`close.started`, `close.owner_input_required`, `close.awaiting_reviewer`, `close.completed`, `close.rejected`, `close.halted` — IDs + short summary only, zero record contents or PII).
  - Three irreversible/consequential actions requiring HMAC-sealed elicitation + two-call fallback (`approve_or_reject_close` approve, `approve_or_reject_close` reject, and `coordinator:stop` / halting an active close run) with exact company-and-month confirmation questions.
- Updated `venture/product/vitest.config.ts` so `npm test` discovers `test/long-work/**/*.workers.test.ts`.
- Wrote **8 failing-first Step 23 tests** in `venture/product/test/long-work/long-work.workers.test.ts` (`LW-TASK-01` through `LW-TENANT-08`) and verified red-phase execution with `npm run typecheck` exit `0` before any `src/` edits.

### Phase 2 — Implementation & Verification *(Pending Founder Approval of Table Review & Red-Phase Tests)*
- *(To be completed in Phase 2.)*

---

## Client Fallbacks Summary
*(To be completed after Phase 2 implementation and local verification; live Claude & ChatGPT staging captures deferred under Step 15 freeze.)*

---

## Dr. Gilsdorf Review Rounds
*(Pending Phase 2 completion.)*

---

## What I Would Do Differently
*(Pending Phase 2 completion.)*

---

## Practice Questions (Unassisted)
- **Score:** *(Pending — founder will answer all 10 questions solo without AI before opening `<details>`.)*
- **Domains of misses:** *(Pending.)*

---

## Reflection
- **What I learned:** *(Pending Phase 2 completion.)*
- **What was hard and how I got past it:** *(Pending Phase 2 completion.)*
- **What I will learn next on my own:** *(Pending Phase 2 completion.)*

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(verified clean `origin/main` & `step-22-done` at `7003439` before starting Step 23)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-23-long-work-in-the-chat/NOTES.md`
- [x] No secrets, no real person's personal details and no customer data are committed *(Phase 1 100% synthetic `@synth.ledgerdesk.test` data; `.dev.vars` git-ignored)*
- [ ] Long work runs as an MCP Task backed by your Workflow, with a status tool as the fallback
- [ ] Events go out through a Queue, carry no record contents, and reach only the same company
- [ ] Every irreversible action asks for confirmation, with a sealed `requestState` and a two-call fallback, with tests for replay and expiry
- [ ] A person removed or demoted mid-run stops the work before the next consequential step, with a test
- [ ] Tenant isolation: a task handle, status or event from one company can't be read by another, with a test
- [ ] `claude.png` and `chatgpt.png` show a task started and a confirmation asked; `NOTES.md` says which fallbacks each app needed *(live staging screenshots honestly deferred under Step 15 deploy freeze — keep unchecked until verified on live hosts)*
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-23-done` and pushed
