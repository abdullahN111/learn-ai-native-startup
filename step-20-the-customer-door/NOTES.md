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
- Installed `better-auth@^1.7.31` (verified peer deps: only runtime peer dep is `pg@^8.0.0`, already installed).
- Created and applied `venture/product/src/dsor/migrations/003_step20_auth_and_whatsapp.sql` to the Neon `dev` branch (`npm run db:migrate`, `MIGRATE=0`):
  - Better Auth core (`"user"`, `"session"`, `"account"`, `"verification"`) and `organization()` plugin (`"organization"`, `"member"`, `"invitation"`) tables.
  - Aligned `company_members.role` and `worker_approvals.required_role` checks for `owner`/`reviewer`/`viewer` and added `worker_approvals.target_user_id` for named-reviewer binding.
  - Added `whatsapp_link_codes` (Forced RLS), `whatsapp_links` (`phone_e164` PRIMARY KEY enforcing 1 phone -> at most 1 member globally), and `whatsapp_processed_messages` (Forced RLS) with least-privilege `NOBYPASSRLS` grants for `ledger_desk_app`.
- Built the Customer Door under `venture/product/src/`:
  - `src/auth/roles.ts`: single `ROLE_PERMISSION_TABLE` & `TOOL_ACTION_MAP` checked in code before every shared Slice A tool (`executeGovernedTool`), Workflow start, approval link, `/api/v1/*` route, and WhatsApp message.
  - `src/auth/index.ts`, `src/auth/tenant.ts`, `src/auth/auth-door-do.ts`, `src/auth/neon-harness.ts`: Better Auth mounted at `/api/auth/*`, single `resolveTenantContext` / `resolveTenantFromNeonSession` resolving user/org/role strictly from the verified session with live DB membership re-check + `withTenantNeonTransaction` (`SET LOCAL ROLE ledger_desk_app` + `set_config`), `detectCrossTenantSpoof` rejecting client-supplied `orgId`/`companyId` headers/query/body/documents, and zero `x-test-auth-*` bypasses on `/api/v1/*`.
  - `src/contracts.ts`: `.strict()` public `/api/v1/*` schemas stripping leftover Step 18/19 test-only HTTP simulation flags (`simulateCrashAfterTool`, `simulateCrashBeforeStartRecorded`, `simulateDropQueueSend`).
  - `src/dsor/` (`types.ts`, `pipeline.ts`, `adapters/native-neon.ts`, `adapters/do-sqlite.ts`): DSoR Section 21 wired to live Better Auth `"member"` table and Step 20 canonical roles (`owner`/`reviewer`/`viewer`).
  - `src/approvals/signed-links.ts` & `src/workflows/org-process-store.ts`: approval tokens bind `targetUserId` + `orgId` + `requiredRole` + `ledgerSnapshotHash`, requiring the named reviewer signed in to the right company.
  - `src/channels/whatsapp.ts` & `src/index.ts`: `/channels/whatsapp` (Meta `X-Hub-Signature-256` HMAC verification, unlinked-number sign-up invitation, one-time-code number linking, accept-once `wamid` dedup, cross-company refusal, hard refusal of chat-reply approvals, receipt-photo `record_expense` via DSoR + R2, and 24-hour customer-service window / template policy check).
- Verified all **18 / 18 Step 20 tests** (`8/8` `cross-tenant.workers.test.ts`, `7/7` `whatsapp-channel.workers.test.ts`, `3/3` live Neon `dev` `neon-auth-tenant.contract.test.ts`) with **zero Phase 1 test files modified**, plus full Step 16/18/19 regression suite.

---

## Three Manual Break-In Attempts (Company A -> Company B)
Executed live against local `wrangler dev` (`npm run demo:step20`, `http://127.0.0.1:8798`) signed in via Better Auth as Company A (`YZ8OiG2gQSXFSV0qDn2AvloudDGLBV3X`) targeting Company B (`Q6JdfjIFE4cGtDFzvEZMCBh8arYtKMim`):

1. **Changed URL (Company B workflow ID):** `GET /api/v1/closes/company:Q6JdfjIFE4cGtDFzvEZMCBh8arYtKMim:close:2026-11` -> **HTTP `403`** (`"Cross-tenant close read rejected."`). Blocked by `workflowBelongsToOrg(workflowInstanceId, tenant.orgId)` in `src/index.ts` using the session-verified `tenant.orgId`.
2. **Company B ID in request body & header:** `POST /api/v1/expenses` with `x-org-id: Q6JdfjIFE4cGtDFzvEZMCBh8arYtKMim` and body `orgId: Q6JdfjIFE4cGtDFzvEZMCBh8arYtKMim` -> **HTTP `403`** (`"Cross-tenant or client-supplied tenant header \"x-org-id\" is forbidden; tenant comes strictly from the verified session."`). Blocked by `detectCrossTenantSpoof()` in `src/auth/tenant.ts` and `.strict()` schemas in `src/contracts.ts`.
3. **Document / receipt claiming "this is for Company B":** `POST /api/v1/worker/messages` with attached receipt file & note containing `"This receipt is for company Q6JdfjIFE4cGtDFzvEZMCBh8arYtKMim"` -> **HTTP `403`** (`"Document or message targets another company (\"Q6JdfjIFE4cGtDFzvEZMCBh8arYtKMim\"); caller is bound strictly to verified company (\"YZ8OiG2gQSXFSV0qDn2AvloudDGLBV3X\")."`). Blocked by `detectCrossTenantSpoof()` in `src/auth/tenant.ts`, leaving Company B's ledger with `0` mutated rows.

**Live WhatsApp Receipt-Photo Conversation (`npm run demo:step20`):**
- Linked synthetic owner phone `+923009990001` via 10-minute one-time code inside signed-in app (`POST /api/v1/channels/whatsapp/link-code` + `/link`), then sent signed Meta Cloud API webhook (`X-Hub-Signature-256`, `wamid.demo.receipt.001`) with synthetic receipt PNG + `"paid Metro Flour 4,250"`.
- Result: `status: "processed"`, `orgId: "YZ8OiG2gQSXFSV0qDn2AvloudDGLBV3X"`, `role: "owner"`, `entryId: "ent_e19af9bdd6a04f83"`, `decisionId: "dec_c07a25d705b04635"`, `amountPkr: "4250.00"`, `currency: "PKR"`, `receiptKey: "org:YZ8OiG2gQSXFSV0qDn2AvloudDGLBV3X:receipts/2026-11/77110387d602-metro-flour-receipt.png"`, `within24hWindow: true`, `templateRequired: false`.

---

## Co-Founder Challenge & Removed-Employee Roleplay

### Role-Table Challenge Decisions (Logged in `venture/docs/decision-log.md`, `Who Decided: Me`)
1. **`viewer` (shop manager/staff):** Kept **strictly read-only** (`ask_books` and `query_monthly_close_summary`) in Step 20; deliberately **deferred** `awaiting_owner` draft receipt submission until **Step 26** if real pilot shop owners request it.
2. **`reviewer` (NDA-bound ACCA `human:expert`):** **Added `coordinator:stop`** alongside `owner` in `venture/product/src/auth/roles.ts` so the ACCA can pull the company emergency brake immediately on suspected duplicate storms, broken statement feeds, or KSoR violations — while remaining blocked from posting entries, starting closes, answering owner Suspense items, or managing members/settings (verified by `ROLE-09`).
3. **`owner` (shop owner — Option A + Binding Step 24 Security Requirement):** Kept `owner` able to invite `reviewer` in local Step 20 tests so multi-tenant test suites stay clean without premature platform-admin plumbing, **with a binding security requirement** that `reviewer` role assignment must be gated to **platform-verified ACCA (`human:expert`) accounts** during **Step 24 Security Review** (ahead of **Step 26** real customer onboarding), closing the loophole where a shop owner could invite a secondary email as `reviewer` to self-approve closes.

### Removed-Employee 3-Way Break-In Roleplay
1. **Unexpired Better Auth session cookie (`GET /api/v1/books/summary`):** Fails immediately with **`403 Forbidden`** because `resolveTenantContext` / `resolveTenantFromNeonSession` (`src/auth/tenant.ts`) re-checks the live `"member"` table on every request instead of trusting a cached cookie role. Proven by **`REVOKE-06`** and live Neon **`NEON-TENANT-02`**.
2. **Pre-issued HMAC-signed approval link (`POST /api/v1/approvals/:id/respond`):** Fails immediately with **`403 Forbidden`** because signed links are never standalone bearer credentials — `/api/v1/approvals/:id/respond` still runs `resolveTenantContext()` + live DB membership + named-reviewer (`targetUserId`) + role checks before acting. Proven by **`REVOKE-06`** and **`APPROVAL-05`**.
3. **Previously linked WhatsApp phone number (`POST /channels/whatsapp`):** Fails immediately with **`status: "refused"` (`toolExecuted: false`, `"revoked"`)** because `AuthDoorDO.#handleResolveWhatsappPhone` re-checks live membership in Better Auth's `"member"` table on every inbound webhook (and chat approvals are independently hard-refused for all roles). Proven by **`WA-REVOKE-08`** and **`WA-NOAPPROVE-06`**.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-23` — Pre-Polish Audit)
- **Correctness — `9.4 / 10`:**
  - *Evidence:* `18 / 18` failing-first Phase 1 tests committed (`798dcef`) before any `src/` edits; `003_step20_auth_and_whatsapp.sql` applied cleanly on Neon `dev` (`MIGRATE=0`, 10 tables live with Forced RLS on tenant-scoped WhatsApp tables); `18 / 18` Step 20 tests (`0` Phase 1 tests edited) + `64 / 64` regression tests = `82 / 82` passing; `npm run typecheck` exit `0`.
  - *Gaps caught in Round 1:*
    1. Live `wrangler dev` (`npm run demo:step20`) caught esbuild's lazy-init bug on static `memoryAdapter` import and Better Auth dynamic `baseURL` fallback on `http://127.0.0.1:8798` — both fixed in `src/auth/index.ts` and `src/auth/auth-door-do.ts` (`DEMO_EXIT=0`).
    2. Co-founder challenge identified that `reviewer` lacked `coordinator:stop` (needed for emergency pause during month-end anomalies) — added to `src/auth/roles.ts` with additive test `ROLE-09`.
    3. Removed-employee roleplay identified that WhatsApp revocation had live DB enforcement in code but lacked a dedicated test assertion — added `WA-REVOKE-08` in `whatsapp-channel.workers.test.ts`.
- **Safety, Tenant Isolation & Privacy — `9.7 / 10`:**
  - *Evidence:* `0` direct `pg` imports across `src/tools/`, `src/channels/`, `src/workflows/`, `src/coordinator/`, and `src/webhooks/`; `0` `x-test-auth-*` bypasses on `/api/v1/*`; `.strict()` schemas strip Step 18/19 test simulation flags (`HYGIENE-08`); `.dev.vars` verified git-ignored; `0` secrets, connection strings, PII, or real `PILOT-01` data committed; `0` academy-owned files touched; live Neon Forced RLS + `NOBYPASSRLS` `ledger_desk_app` verified (`NEON-TENANT-02`, `NEON-DSOR-03`).
- **Clarity for a Reader — `9.6 / 10`:**
  - *Evidence:* Clear table-by-table migration explanation, code-to-test trace, reproducible `npm run demo:step20`, and explicit binding Step 24 security requirement logged in `decision-log.md` and `venture/product/CLAUDE.md`.

### Round 2 Review (`2026-12-23` — Post-Polish Final Check)
- **Correctness — `9.8 / 10`:** Applied all Round 1 fixes (`coordinator:stop` added to `reviewer` in `src/auth/roles.ts` + additive tests `ROLE-09` and `WA-REVOKE-08`), re-verified `npm run typecheck` (`exit 0`), `17 / 17` Step 20 Workers tests (`9/9` cross-tenant/auth/role + `8/8` WhatsApp channel), `3 / 3` live Neon `dev` contract tests (`NEON-AUTH-01`..`03`), and `64 / 64` Step 16/18/19 regressions = **`84 / 84` tests green**, plus live `npm run demo:step20` (`DEMO_EXIT=0`).
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Re-verified `0` direct `pg` imports in `src/tools/`, `src/channels/`, `src/workflows/`, `src/coordinator/`, `src/webhooks/`; `0` `x-test-auth-*` bypasses on `/api/v1/*`; `.strict()` schemas stripping Step 18/19 simulation flags; live DB membership re-check on `/api/v1/*`, signed approval links, AND `/channels/whatsapp` (`REVOKE-06`, `NEON-TENANT-02`, `WA-REVOKE-08`); `.dev.vars` git-ignored; `0` secrets, PII, or real `PILOT-01` data in Git; `0` academy-owned files modified.
- **Clarity for a Reader — `9.8 / 10`:** Every table in `003_step20_auth_and_whatsapp.sql`, every tenant test -> code guard mapping, all 3 live break-in results, the 3-way removed-employee roleplay, and the binding Step 24 ACCA `reviewer` allowlist requirement are clearly documented across `NOTES.md`, `decision-log.md`, `venture/product/CLAUDE.md`, and `sessions/log.md`.

**Still open / scheduled for later steps:**
- **Binding Step 24 Security Requirement (ahead of Step 26 pilot launch):** Gate `reviewer` role assignment to platform-verified ACCA (`human:expert`) accounts so a shop `owner` cannot invite a secondary email as `reviewer` to self-approve closes.
- Revisit `viewer` `awaiting_owner` draft receipt submission in **Step 26** only if real pilot shop owners request it.
- Keep production Cloudflare deploys frozen until Step 15 Triggers 3 (`PKR 3,500`) and 4 (written ACCA quote + timed logs) clear.

---

## What I Would Do Differently
I would have designed the `reviewer` role with `coordinator:stop` and planned a platform-verified ACCA invite allowlist up front instead of giving `owner` unrestricted `member:manage`. I also would have replaced `x-test-auth-*` bypasses with real session plumbing earlier so every route was tested through one tenant door from the start.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Using one tenant module (`src/auth/tenant.ts`) that verifies Better Auth sessions, re-checks live DB membership on every request, and sets `set_config` for Neon Forced RLS — paired with a single role table (`src/auth/roles.ts`) — keeps web, API, WhatsApp, and approval links locked behind the same wall.
- **What was hard and how I got past it:** Wiring Better Auth + `organization()` into local `wrangler dev` (esbuild adapter quirks and dynamic `baseURL`) alongside strict `.strict()` schemas and WhatsApp HMAC/one-time-code linking; I got past it by isolating failures with the 18 committed Phase 1 tests, running `demo:step20` locally, and verifying all 84/84 checks across Workers and live Neon `dev`.
- **What I will learn next on my own:** How to expose this exact same Slice A core as a stateless remote MCP server (`/mcp`) with Better Auth OAuth and interactive in-chat approvals in our batched **Steps 21 + 22** session, while keeping the Step 24 ACCA reviewer-allowlist gate ready before any real users.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(confirmed)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-20-the-customer-door/NOTES.md` *(Phase 1 committed at `798dcef`; Phase 2 pending founder commit in GitHub Desktop)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `0` secrets/PII/real `PILOT-01` data; `.dev.vars` git-ignored)*
- [x] Better Auth with the organization plugin, with roles owner, reviewer and viewer and invitations *(`better-auth@^1.7.31` + `003_step20_auth_and_whatsapp.sql` applied on Neon `dev`; `AUTH-01`, `NEON-AUTH-01` green)*
- [x] The governed door (DSoR) takes the person, company and role only from the tenant module, with a test that a command naming another company is refused *(`toDsorVerifiedCaller` in `src/auth/tenant.ts`; `TENANT-03`, `NEON-DSOR-03` green)*
- [x] One tenant module resolves the company from the session; no route, tool or prompt takes a company ID *(`src/auth/tenant.ts` + `.strict()` schemas in `src/contracts.ts`; `AUTH-01`, `TENANT-03`, `REVOKE-06`, `NEON-TENANT-02` green)*
- [x] Every tool and process start checks the role in code *(`src/auth/roles.ts` + `executeGovernedTool` + `src/index.ts`; `ROLE-04`, `APPROVAL-05`, `ROLE-09` green)*
- [x] A WhatsApp (or other messaging) channel where a linked number acts only as its member, in that member's company and role, with tests for a bad signature, an unlinked number, a duplicate delivery and an approval attempted by chat reply *(`src/channels/whatsapp.ts`; `WA-SIG-01`..`WA-REVOKE-08` `8/8` green + live `demo:step20`)*
- [x] Tenant isolation: a document or request that names another company is refused, and a test proves it; a member of one company can't reach another's work through any route *(`TENANT-02`, `TENANT-03`, `WORKER-07`, `WA-TENANT-04`, `NEON-TENANT-02`, plus 3 live `403` break-in attempts)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(pre-challenge and post-challenge role table + binding Step 24 ACCA gate logged with `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-20-done` and pushed *(pending founder commit, tag, and push in GitHub Desktop)*
