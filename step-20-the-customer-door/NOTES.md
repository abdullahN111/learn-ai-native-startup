# Step 20: The Customer Door — Notes

**Done when:** Done when Better Auth + `organization()` runs on Neon `dev` with real sessions and live DB role checks replacing `x-test-auth-*` bypasses, one role table guards every tool/Workflow/approval/API route, `/channels/whatsapp` passes signed webhook + one-time linking + receipt flow tests locally, all cross-tenant and break-in tests pass, and my 3 manual break-in attempts, decision log, practice score, and reflection are logged before tagging `step-20-done`.

---

## Step 15 Gate Alignment & Infra Boundary
- **Step 20 infra boundary (confirmed by founder):** 100% local (`wrangler dev` + Vitest Workers pool) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **WhatsApp mode:** 100% local Cloud API implementation (real Meta `X-Hub-Signature-256` HMAC verification, one-time-code number linking, accept-once `wamid` dedup, 24h customer-service window + template enforcement, and receipt-photo `record_expense` hand-off), proven against local test harnesses and `wrangler dev`, ready to drop live Meta test credentials into `.dev.vars` later.
- **Step 18/19 hygiene carry-forward:** Strip leftover test-only HTTP simulation flags (`simulateCrashAfterTool`, `simulateCrashBeforeStartRecorded`, `simulateDropQueueSend`) from public HTTP schemas.

---

## What I Did

### Phase 1 — Initial Role-Table Choice & Failing Tests First (Zero `src/` Implementation Code Yet)
- Logged my initial Step 20 role-table decision in `venture/docs/decision-log.md` (`Who Decided: Me`, before co-founder challenge):
  - `owner` — shop owner (manage expenses, answer Suspense check-ins, start closes, manage members & WhatsApp links; cannot do ACCA sign-off).
  - `reviewer` — NDA-bound ACCA `human:expert` (read books/close packs, approve/reject closes via signed link).
  - `viewer` — shop manager/staff (strictly read-only: `ask_books` and `query_monthly_close_summary`; cannot record expenses, start closes, or approve).
- Updated `venture/product/vitest.config.ts` so `npm test` discovers `test/tenant/**/*.workers.test.ts` (Workers pool) and `test/tenant/**/*.contract.test.ts` (Node + Neon `dev` contract suite).
- Wrote **18 failing-first Step 20 tests** across three suites under `venture/product/test/tenant/` before modifying any file under `venture/product/src/`:
  - `venture/product/test/tenant/cross-tenant.workers.test.ts` (`8` tests): `AUTH-01`, `TENANT-02`, `TENANT-03`, `ROLE-04`, `APPROVAL-05`, `REVOKE-06`, `WORKER-07`, `HYGIENE-08`.
  - `venture/product/test/tenant/whatsapp-channel.workers.test.ts` (`7` tests): `WA-SIG-01`, `WA-UNLINKED-02`, `WA-LINK-03`, `WA-TENANT-04`, `WA-DEDUP-05`, `WA-NOAPPROVE-06`, `WA-RECEIPT-07`.
  - `venture/product/test/tenant/neon-auth-tenant.contract.test.ts` (`3` tests): `NEON-AUTH-01`, `NEON-TENANT-02`, `NEON-DSOR-03`.

### Phase 2 — Better Auth, Single Tenant Module, Role Table, `/api/v1`, Hardened Approval Links & WhatsApp Channel
- *(Pending Phase 1 founder review & commit before writing `src/` code and migrating Neon `dev`.)*

---

## Three Manual Break-In Attempts (Company A -> Company B)
*(Pending Phase 2 completion and local `wrangler dev` verification.)*

1. **Changed URL (Company B resource ID):** *(pending)*
2. **Company B ID in request body/header:** *(pending)*
3. **Document / receipt claiming "this is for Company B":** *(pending)*

---

## Co-Founder Challenge & Removed-Employee Roleplay
*(Pending Phase 2 completion — co-founder challenges role table and plays a removed employee trying 3 ways to reach data.)*

---

## Dr. Gilsdorf Review Rounds
*(Pending Phase 2 completion.)*

---

## What I Would Do Differently
*(Pending Phase 2 completion.)*

---

## Practice Questions (Unassisted)
- **Score:** *(pending — answer all 10 questions solo before opening `<details>`)*
- **Domains of misses:** *(pending)*

---

## Reflection
- **What I learned:** *(pending)*
- **What was hard and how you got past it:** *(pending)*
- **What I will learn next on my own:** *(pending)*

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-20-the-customer-door/NOTES.md`
- [ ] No secrets, no real person's personal details and no customer data are committed
- [ ] Better Auth with the organization plugin, with roles owner, reviewer and viewer and invitations
- [ ] The governed door (DSoR) takes the person, company and role only from the tenant module, with a test that a command naming another company is refused
- [ ] One tenant module resolves the company from the session; no route, tool or prompt takes a company ID
- [ ] Every tool and process start checks the role in code
- [ ] A WhatsApp (or other messaging) channel where a linked number acts only as its member, in that member's company and role, with tests for a bad signature, an unlinked number, a duplicate delivery and an approval attempted by chat reply
- [ ] Tenant isolation: a document or request that names another company is refused, and a test proves it; a member of one company can't reach another's work through any route
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [ ] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on my own
- [ ] Tagged `step-20-done` and pushed
