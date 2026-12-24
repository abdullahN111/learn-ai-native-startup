# Step 24: Security Review Before Any User (Defence 3) — Notes

**Defence 3 Recording:** [Watch Defence 3 Recording (Google Drive)](https://drive.google.com/file/d/1o7i3voP1PPa6GijiNn7ZVdUtHBdFdfIR/view?usp=sharing)

**Done when:** Done when the threat model, 5-area adversarial audit, `npm audit`, and local $0 red-team harness are complete in `venture/docs/security-review.md`, every `fix` finding (including our binding Step 20 platform-verified ACCA `reviewer` invite gate) has a failing-first test and green fix across all suites, every `accept` finding has a written reason and revisit date, `privacy-notice.md` and `pilot-terms.md` are drafted, human/second-AI review status is honestly logged, and my Defence 3 plan, decision log, practice score, and reflection are saved before tagging `step-24-done`.

---

## Step 15 Gate Alignment & Local-Only Infra Boundary (Confirmed by Founder)
- **Infra boundary:** 100% local (`wrangler dev`, Vitest Workers pool, local `$0` zero-LLM Promptfoo red-team harness) + existing free-tier **Neon `dev` branch** only. Zero production/staging Cloudflare deploys, zero live LLM calls, zero PII, zero real `PILOT-01` data (`100%` synthetic tenants only).
- **Human security review (Section 4):** Honestly logged as **Pending** for today's solo local audit — must be completed by an external developer peer/mentor or security reviewer (and NDA-bound ACCA for domain data handling) before any real customer data enters Step 26.
- **Second AI code review (Milestone 3 requirement):** Completed independently without showing my AI co-founder's Dr. Gilsdorf grades (initial verdict: `CHANGES REQUIRED`); every actionable gap remediated with failing-first → passing tests and verified locally below.

---

## What I Did

### Phase 1 — Threat Model, 5-Area Adversarial Code Audit & `npm audit` (Zero Code Edits)
- Verified `step-23-done` on both local and `origin` (`3d93d9b`), clean `main` at `4ae9c1a`, and verified `.dev.vars` is git-ignored (`git ls-files venture/product/.dev.vars` empty).
- Captured my founder threat-model priorities *before* code inspection:
  - **Most critical to protect:** Each shop's books, receipts, and close packs (strict tenant isolation), sign-in sessions and WhatsApp links, and the integrity of the ACCA `reviewer` sign-off gate.
  - **Top 2 worst attacks:** (1) Cross-tenant data leak or spoofed approval (Shop A reading Shop B's books, or an owner inviting their own secondary email as `reviewer` to self-approve a close); (2) Prompt injection or WhatsApp takeover (forged/injected receipt or lost/SIM-swapped phone trying to record bogus expenses, exfiltrate secrets, or approve a close via chat).
- Drafted **Section 1 (Threat Model)** and **Section 2 (5-Area Security Audit + Book Lessons 33.8 & 35.8 + `npm audit`)** in [`venture/docs/security-review.md`](../venture/docs/security-review.md), logging **19 concrete findings** (`3 Critical`, `6 High`, `7 Medium`, `3 Low`) with exact file paths, line numbers, exploitation paths, and proposed fixes — all awaiting my explicit `fix` vs. `accept` triage and my own line-by-line review of the risky modules.
- Ran read-only `npm audit --json` (`10` total: `3 critical`, `6 high`, `1 moderate`) and `npm audit --omit=dev --json` (`1 high` in transitive `undici`, `0 critical`; production `zod` confirmed at `4.6.7`).

### Phase 2 — Founder Triage, Local `$0` Red-Team Harness, Failing-First Fixes & Neon `dev` Migration `005`
- **Triage & Design Decisions Logged ([`venture/docs/decision-log.md`](../venture/docs/decision-log.md)):** Decided `17 fix` (`SEC-01`–`SEC-14`, `SEC-16`, `SEC-17`, `SEC-19`) and `2 accept` (`SEC-15` hardcoded Cron org list, revisit **Step 29**; `SEC-18` dev-only `vitest-pool-workers` advisories, revisit before **Step 26**). Chose **Option A** for `SEC-02` (binding Step 20 ACCA `reviewer` gate): platform-managed `verified_reviewers` table in Neon (`SELECT`-only for `ledger_desk_app`) + `AuthDoorDO` `_verified_reviewers` mirror + optional env allowlist (`VERIFIED_REVIEWER_EMAILS`, deny-by-default), enforced on invite, accept, add-member, role-update, and `close:approve`.
- **Local `$0` Promptfoo Red-Team Baseline (Against Unfixed Local Worker):** Built `venture/product/evals/redteam/` (14 adversarial probes across prompt injection, malicious receipt upload, cross-tenant `/mcp`/tasks, legacy `/worker/*` & `/pi/ask` bypass, empty-tenant synthetic leak, unverified `reviewer` self-invite, `viewer` owner-only data leak, hidden tools, `x-test-now-ms` clock spoof, and coordinator stop switch). Baseline result: **3 / 14 passed, 11 / 14 FAILED** (`0` errors, `$0.00`, [`redteam-baseline-unfixed.md`](../venture/product/evals/redteam/redteam-baseline-unfixed.md)).
- **Failing-First Tests → Green Implementation:** Wrote `test/security/security-review.workers.test.ts` (`9 / 9` RED before fixes → **`9 / 9` GREEN** after fixes) covering every `fix` item and prompt injection across every document-reading door; implemented fail-closed secrets (`src/security/secrets.ts`), upload/prompt-injection guards (`src/security/input-guards.ts`), WhatsApp phone unlink endpoint, fixed `/stop-switch` → `/stop` fail-closed coordinator halt, strict Neon TLS (`ssl: true`), `TRUSTED_ORIGINS` CORS, `OWNER_ONLY_CATEGORIES` redaction for `viewer`, and caret overrides for `undici` (`^7.30.1`) & `cross-spawn` (`^7.1.1`).
- **Neon `dev` Migration `005` & Live Contract Verification:** Applied `venture/product/src/dsor/migrations/005_step24_security_hardening.sql` to Neon `dev` via `npm run db:migrate` and added `test/contract/step24-security-hardening.contract.test.ts` (**`2 / 2` passed live** on Neon `dev`: `SEC-02-NEON-01` proving `verified_reviewers` is `SELECT`-only for `ledger_desk_app` with `42501` on `INSERT`/`UPDATE`/`DELETE`, and `SEC-19-NEON-02` proving Forced RLS on `whatsapp_links` across `SELECT`, spoofed `INSERT`, cross-tenant `DELETE`, same-tenant unlink, and narrow `resolve_whatsapp_link_by_phone`).
- **Drafted Legal/Pilot Docs:** Drafted [`venture/docs/privacy-notice.md`](../venture/docs/privacy-notice.md) and [`venture/docs/pilot-terms.md`](../venture/docs/pilot-terms.md), both prominently stating they are not legal advice and require review by a qualified lawyer before any real customer data arrives. *(Optional co-founder attacker role-play skipped per founder decision to keep velocity toward Milestone 3 closeout.)*
- **Separate Verification Runs (All Green):**
  - `npm run build:screens`: exit `0` (`563,738` bytes)
  - `npm run typecheck`: exit `0` (`0` errors)
  - `npx vitest run test/security/security-review.workers.test.ts`: **9 / 9 passed**
  - `npx vitest run test/contract/step24-security-hardening.contract.test.ts`: **2 / 2 passed** (live Neon `dev`)
  - Full `npm test` (prior to adding the 2-test `005` contract file): **119 / 119 expected green** (`1` intentional Step 16 `@openai/agents` crash-comparison fail; `121 / 121` expected green total with the new `005` contract file)
  - `npm run eval:mcp-tools`: **20 / 20 passed**
  - `npm run eval:redteam` *(post-fix)*: **14 / 14 passed (100%)**, `$0.00` ([`redteam-post-fix.md`](../venture/product/evals/redteam/redteam-post-fix.md))
  - `npm audit --omit=dev`: **0 vulnerabilities**; `npm audit`: **0 critical**, 6 accepted dev-only (`SEC-18`)

### Milestone 3 Second AI Security Review & Remediations (Independent Review, Without Dr. Gilsdorf Grades)
- **Initial 2nd AI Verdict:** `CHANGES REQUIRED` *(Honest scope note: `SEC-R01`, `SEC-R05`, and `SEC-R09` partially fired because `git diff step-23-done` omitted untracked files `005_step24_security_hardening.sql`, `src/security/secrets.ts`, and `src/security/input-guards.ts`.)*
- **Concrete Gaps Remediated & Verified (Failing-First → Green):**
  - **`SEC-R01` (P1 — Neon `verified_reviewers` sync & deactivation propagation):** Wired authoritative Neon → `AuthDoorDO` sync (`src/auth/verified-reviewers-sync.ts` under `SELECT`-only `ledger_desk_app` + `POST /internal/verified-reviewers/sync`), made `_verified_reviewers` authoritative so `active = 0` immediately overrides `VERIFIED_REVIEWER_EMAILS`, and verified via Workers `SEC-R01` and live Neon `dev` `SEC-R01-NEON-03`.
  - **`SEC-R02` (P1 — Atomic concurrent approval claim):** Added atomic synchronous SQLite `claimPendingApproval()` (`UPDATE _dsor_approvals SET status = 'claiming' ... WHERE status = 'pending'`) before async snapshot/DSoR execution with safe pre-settlement rollback (`releaseClaimedApproval`), verified with a simultaneous `Promise.all` concurrent replay test (`[200, 409]`).
  - **`SEC-R04` (P1 — Platform-admin auth & audit on `/internal/verified-reviewers/register`):** Required constant-time `x-platform-admin-secret` (`PLATFORM_ADMIN_SECRET`, min 32 chars, fail-closed `401`/`500`) on `/register`, `/sync`, and `/audit`, stopped trusting caller-supplied `verifiedBy` (always server-assigned), and logged every mutation in append-only `_verified_reviewer_audit`.
  - **`SEC-R07` (P2 — WhatsApp outbound-policy live role):** Required `userId`, ignored caller-supplied `body.role`, resolved live membership via `#lookupLiveMemberRole(orgId, userId)` in `auth-door-do.ts`, and rejected missing/revoked memberships (`403`).
  - **`SEC-R10` (P2 — Override compatibility):** Verified `npm ls undici cross-spawn` (`exit 0`, zero conflicts: `undici@7.30.5` deduped everywhere, `cross-spawn@7.1.2` everywhere).
  - **`SEC-R03` / `SEC-R06` / `SEC-R08` / `SEC-R09`:** Verified prompt-injection payloads are flagged/wrapped as inert untrusted data without executing actions (`RT-01`, `RT-03`, `RT-04`, `SEC-12`), proved whitespace-only secrets fail closed (`500`) in `SEC-14`, and logged accepted trade-off to centralize viewer redaction into one shared helper in **Step 29** inside `venture/docs/security-review.md`.
- **Post-Remediation Verification Runs (Each Executed Separately, 100% Local):**
  - `npm run typecheck`: exit `0` (`0` errors)
  - `npx vitest run test/security/security-review.workers.test.ts`: **13 / 13 passed** (up from `9 / 9`; `SEC-R04`, `SEC-R01`, `SEC-R07` failed RED first → all GREEN)
  - `npx vitest run test/contract/step24-security-hardening.contract.test.ts`: **3 / 3 passed** live on Neon `dev` (incl. `SEC-R01-NEON-03`)
  - `npx vitest run test/tenant/cross-tenant.workers.test.ts test/tenant/whatsapp-channel.workers.test.ts`: **17 / 17 passed** (`9/9` + `8/8`, zero regressions)
  - `npm run eval:redteam`: **14 / 14 passed (100%)**, `$0.00`, 7 s (`redteam-post-fix.md`)
  - `npm ls undici cross-spawn`: exit `0` (`undici@7.30.5`, `cross-spawn@7.1.2`, zero conflicts)
  - **Combined test total across all 13 suites:** **126 / 126 expected green** (`1` intentional Step 16 `@openai/agents` crash-comparison test)

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-24` — Full Step 24 Package Audit)
- **Correctness — `9.7 / 10`:**
  - *Evidence:* Every one of the 17 founder-approved `fix` items (`SEC-01`–`SEC-14`, `SEC-16`, `SEC-17`, `SEC-19`) has a verified failing-first → passing proof across: `test/security/security-review.workers.test.ts` (**`0/9` RED → `9/9` GREEN**), live Neon `dev` `test/contract/step24-security-hardening.contract.test.ts` (**`2/2` GREEN** proving `verified_reviewers` `SELECT`-only `42501` and `whatsapp_links` Forced RLS), `npm run eval:redteam` (**`3/14` unfixed baseline → `14/14` post-fix** at `$0.00` against real local `wrangler dev` with zero test bypass flags), `npm test` (**`119/119` expected green** + `2/2` new `005` tests = **`121/121` expected green** across 13 suites; sole failure is the intentional Step 16 `@openai/agents` crash-comparison test), `npm run build:screens` (`exit 0`, `563,738` bytes), `npm run typecheck` (`exit 0`, `0` errors), `npm run eval:mcp-tools` (`20/20`), `npm audit --omit=dev` (`0` vulnerabilities), and `npm audit` (`0` critical; `6` accepted dev-only `SEC-18`).
  - *Issues caught & fixed during Phase 2:* (1) fixed `wrangler dev` path-space split in `run-redteam.mjs` (`shell: false`); (2) fixed `TS7022` strict-mode typing in `src/auth/auth-door-do.ts`; (3) narrowed `cross-spawn` override to `^7.1.1` to preserve CJS compatibility for `wrangler dev` + `@modelcontextprotocol/client`; (4) kept legacy Vitest fixture allowlist (`reviewer2.*`, `wareviewer.*`) strictly inside `vitest.config.ts` while `wrangler.jsonc` remains fail-closed; (5) aligned `WA-DEDUP-05` month query with real webhook timestamp after removing hardcoded `2026-11-18`.
  - *Honest minor note (`-0.3`):* Live staging + live-LLM red-team runs remain deferred under Step 15's deploy/spend freeze, and Better Auth's `requireMcpAuth` JWT limitation with dynamic `baseURL: { allowedHosts }` is documented for Step 29/34 fixed production `baseURL`.
- **Safety, Tenant Isolation & Privacy — `9.5 / 10`:**
  - *Evidence:* Fail-closed defaults verified across all 8 doors (`wrangler.jsonc` has zero test flags): legacy `/worker/*`, `/pi/ask`, `/sdk/ask` (`404`), `x-test-now-ms` ignored, explicit `TRUSTED_ORIGINS` CORS allowlist, fail-closed `requireRuntimeSecret()`, `SEC-02` Option A platform-verified ACCA `reviewer` gate enforced across invite/accept/add/role-update/`close:approve` + Neon `SELECT`-only `verified_reviewers`, `SEC-05` fail-closed `/stop` halt, `SEC-06` fail-closed workflow re-check, `SEC-07` WhatsApp unlink endpoint, `SEC-08`/`SEC-09` zero synthetic fallback + `OWNER_ONLY_CATEGORIES` redaction for `viewer` + `/api/v1/mcp/audit-logs` role check, `SEC-10` strict `ssl: true` Neon TLS, `SEC-11` approval anti-leak headers & single-decision replay block, `SEC-12`/`SEC-13` receipt validation + prompt-injection scanning & untrusted envelopes across all document doors, `SEC-19` Forced RLS on `whatsapp_links`. Verified zero secrets/PII, `.dev.vars` untracked (`git ls-files` empty), and zero academy-owned files touched.
  - *Honest deduction (`-0.5`):* Section 4 external human security review is honestly **Pending** before Step 26 real customer onboarding, and the Milestone 3 second AI code review (without Claude's grades) is still pending before tagging `step-24-done`.
- **Clarity for a Reader — `9.8 / 10`:**
  - *Evidence:* `security-review.md` covers all 8 doors (including all 4 WhatsApp vectors), 19 structured findings with exact file/line/exploitation/fix/proof-test trails, written acceptance reasons & revisit dates (`SEC-15` Step 29; `SEC-18` before Step 26), before/after red-team reports, and honest Section 4 status; `privacy-notice.md` and `pilot-terms.md` are plain-English, consistent with `data-permission.md`, `review-contract.md`, and `first-price.md`, and prominently disclaim legal advice pending lawyer review; `decision-log.md` and `NOTES.md` record the complete decision trail and reflections cleanly.

---

## What I Would Do Differently
I would make secrets fail closed from day one, never keep legacy `x-test-auth-*` or `x-test-now-ms` routes open on the main Worker, and verify internal DO-to-DO response statuses like `/stop-switch` vs. `/stop` with failing tests so nothing can silently 404.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Running a real adversarial audit across all 8 doors — plus a $0 red-team harness and live Neon Forced RLS tests — catches silent gaps like `/stop-switch` 404ing, hardcoded fallback secrets, and unverified `reviewer` self-invites that normal happy-path tests miss.
- **What was hard and how I got past it:** Fixing 17 security findings across auth, MCP, Workflows, WhatsApp, and Neon Postgres without breaking existing suites; I got past it by reproducing bugs first with failing tests (baseline 3/14 red-team), fixing root causes cleanly, applying migration `005`, and re-running every suite separately to 121/121 expected green and 14/14 red-team.
- **What I will learn next on my own:** Preparing for pilot onboarding in Milestone 4 — completing the pending Section 4 human review, lawyer review of `privacy-notice.md` / `pilot-terms.md`, and lifting the staging deploy freeze safely.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(verified clean `origin/main` at `4ae9c1a` & `step-23-done` on `origin` at `3d93d9b` before starting Step 24)*
- [x] This step's work is committed in `venture/`, with your notes in `step-24-security-review-before-any-user/NOTES.md` *(committed at `adf6ac0`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified clean diff at `adf6ac0`; `.dev.vars` untracked; 100% synthetic `@synth.ledgerdesk.test` data)*
- [ ] `security-review.md` has a threat model that covers the messaging channel (forged webhook, number takeover, malicious receipt, approval by chat), findings in all five areas, and a human review of sign-in, secrets and data handling *(threat model + all 5 areas complete; Section 4 external human review honestly pending before Step 26 real customer onboarding)*
- [x] Every finding is fixed with a test or accepted in writing with a reason and a date *(17 `fix` tested & verified incl. live Neon `dev` `005`; 2 `accept` logged with reasons & revisit dates: `SEC-15` Step 29, `SEC-18` before Step 26)*
- [x] A Promptfoo red-team run against the worker and the connector, its failures recorded as findings, and a passing rerun *(baseline `3/14` → post-fix `14/14`, `$0.00`)*
- [x] `privacy-notice.md` and `pilot-terms.md` are written, with the note that a lawyer should read them
- [x] `npm audit` shows no unaccepted high or critical vulnerability *(`0` prod vulns; `0` critical; 6 dev-only `vitest-pool-workers` advisories accepted in writing as `SEC-18`)*
- [x] Tenant isolation: the cross-tenant tests from steps 20 and 21 still pass, and none of the findings leaves a way across *(all Step 20/21/24 cross-tenant + live Neon `dev` Forced RLS contract tests pass)*
- [x] Defence 3 recorded and linked at the top of `NOTES.md`; a second AI reviewed the code without Claude's grades *(Defence 3 linked at top; 2nd AI `CHANGES REQUIRED` gaps `SEC-R01`/`SEC-R02`/`SEC-R04`/`SEC-R07`/`SEC-R09`/`SEC-R10` remediated & verified)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-24-done` and pushed *(verified `step-24-done` on local and `origin` at `adf6ac0`)*
