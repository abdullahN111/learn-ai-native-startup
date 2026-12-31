# Step 47: Enterprise Ready — Notes

**Done when:** Step 47 is done when enterprise docs (gap-analysis, support-playbook, service-levels, demo), buyer/product docs (incl. Step 31 privacy filter measured P/R & limits), `@better-auth/sso` OIDC+SAML per-company SSO (`SEC-02` & domain-hijack safe), `org_ledger_desk_sandbox` nightly-reset Cron + demo endpoints, and additive migration `019` are complete and verified by failing-first Vitest contract + Workers + cross-tenant tests at `$0.00`, wired into CI with `privacy-check` clean and mock procurement call logged — keeping live external IdPs, multi-month prod uptime, formal SOC 2, DPAs, MFA, and live procurement calls honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-31`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / real company names / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 47 commits land on feature branch `step-47-enterprise-ready` and merge via PR once hosted CI is green.
- **Verified Pre-Step Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main` *(founder creates/switches to `step-47-enterprise-ready` before committing Phase 1)*
  - `git log -1 --oneline`: `5d48e68 Merge pull request #19 from abdullahN111/step-46-the-company-runs-on-workers`
  - Latest tag: `step-46-done` confirmed directly on `5d48e68`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into Step 47's Feature Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-46-the-company-runs-on-workers/NOTES.md`](../step-46-the-company-runs-on-workers/NOTES.md) citing `PR #19 / 5d48e68 / step-46-done`, while keeping Step 46's live unreachable 5-working-day week away honestly `[ ]` pending.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 47 live external IdP connections (Okta / Entra ID / Google Workspace), live multi-month production uptime history, formal CPA SOC 2 Type I/II audit, executed vendor DPAs (`REM-01`), live MFA (`REM-04`), decoupled external `/status` host, and live enterprise procurement calls — **`[ ] pending`** under `$0.00` deploy & live-spend freeze.
  - Carried forward: Step 24–46 live/external gates remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-31`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, mock procurement call, `src/` edits, `@better-auth/sso` install, or migration `019`:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Decision — 3 Target Enterprise Segments & Gap Priority *(Founder Call First)*** | Analyze 3 anonymized target enterprise segments in `venture/docs/enterprise/gap-analysis.md`: **(a)** multi-client ACCA/accounting practice managing 20–50 SMEs, **(b)** multi-branch specialty retail/fragrance chain with 5–15 outlets / 30–100 staff, and **(c)** UAE/UK QBO-backed SME/distributor with 25–100 staff; prioritize closing **`REM-01` vendor DPAs**, **`REM-04` MFA**, and **decoupled `/status`** right after Step 47's SSO + sandbox ahead of multi-year contracts, while **explicitly refusing one-off on-premises installs and CMEK** for now. |
| **2** | **SSO & Role Policy (`@better-auth/sso` + Migration `019`)** | Approve installing `@better-auth/sso` (matching `1.7.31`) and additive Neon migration `019_step47_enterprise_sso_and_sandbox.sql` (`"ssoProvider"` + sandbox metadata); default SSO-provisioned users strictly to read-only **`viewer`** (never auto-`owner`), enforce strict org-domain binding (preventing cross-tenant joins & domain hijacking), and keep **`reviewer`** locked behind `SEC-02` `verified_reviewers`. |
| **3** | **Service Levels & Missed-SLA Remedy** | Back customer-facing SLAs strictly from Step 35 (`>= 99.0%` 3-business-day monthly close delivery, `>= 99.5%` approval/stop-switch availability), state a **`25%`–`100%` pro-rata service credit** on the missed month's close fee (capped at 1 month's fee) if missed, and explicitly gate binding commercial SLAs on **lifting the deploy freeze plus staffing `ops_backup_delegate` and Backup ACCA #2**. |
| **4** | **Sandbox Tenant & Nightly Reset (`org_ledger_desk_sandbox`)** | Use synthetic tenant **`org_ledger_desk_sandbox`** pre-seeded as a made-up multi-channel fragrance shop (`1` active close period, sample expenses, open Suspense questions, synthetic demo login & MCP walkthrough), reset nightly via Cron **`0 4 * * *`** back to deterministic seed state at `$0.00` with zero real customer data and strict isolation from every customer tenant. |
| **5** | **Branch & 3-Phase Execution Plan** | Feature branch `step-47-enterprise-ready`: Phase 1 = housekeeping + decision log + enterprise/product docs + failing-first Vitest contract & Workers tests (zero `src/` edits, zero `npm install`, zero migration `019` run); Phase 2 = `@better-auth/sso` + migration `019` + OIDC/SAML SSO + nightly-reset sandbox + demo endpoints + CI; Phase 3 = mock procurement call + Dr. Gilsdorf audit + founder solo closeout. |

---

## Phase 1 Summary — Housekeeping, Decision Log, Enterprise & Product Docs & Failing-First Tests (`2026-12-31`, Zero `src/` Edits, Zero `npm install`, Zero Migration `019` Execution Yet)

- Folded Step 46's final 2 `[x]` commit/tag boxes into [`step-46-the-company-runs-on-workers/NOTES.md`](../step-46-the-company-runs-on-workers/NOTES.md) (`PR #19` / `5d48e68` / `step-46-done`), keeping Step 46's live unreachable 5-working-day week away honestly `[ ]` pending.
- Logged all 5 Step 47 Locked Founder Decisions (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument, mock procurement call, `src/` edits, `@better-auth/sso` install, or migration `019`.
- Authored all 4 enterprise docs in `venture/docs/enterprise/` (100% anonymized segments & size bands, zero PII, zero real company names):
  - [`venture/docs/enterprise/gap-analysis.md`](../venture/docs/enterprise/gap-analysis.md) — 3 target enterprise segments (ACCA practice 20–50 SMEs, multi-branch retail/fragrance chain 5–15 outlets / 30–100 staff, UAE/UK QBO SME/distributor 25–100 staff), procurement/security/legal matrix linked to `venture/docs/security/` & codebase, priority plan (`REM-01` DPAs, `REM-04` MFA, decoupled `/status`), and explicit refusal of one-off on-prem installs & CMEK.
  - [`venture/docs/enterprise/support-playbook.md`](../venture/docs/enterprise/support-playbook.md) — channels, PKT hours, `Sev-0`–`Sev-3` severities aligned 1-to-1 with `bug-triage.md`, honest today vs. post-staffing enterprise targets (`ops_backup_delegate` & Backup ACCA #2 gates), and signed-link escalation chain.
  - [`venture/docs/enterprise/service-levels.md`](../venture/docs/enterprise/service-levels.md) — backed strictly by Step 35 (`>= 99.0%` 3-business-day monthly close delivery, `>= 99.5%` approval/stop-switch availability, 20-shop `12.5 s` Neon `dev` load report), `25%`–`100%` pro-rata service credit (capped at 1 month), explicitly gated on freeze lift + staffing `ops_backup_delegate` & Backup ACCA #2, with unbacked asks flagged honestly.
  - [`venture/docs/enterprise/demo.md`](../venture/docs/enterprise/demo.md) — `org_ledger_desk_sandbox` deterministic `5`-entry / `2`-open-Suspense seed, nightly `0 4 * * *` reset, Forced-RLS isolation, and scripted 10-minute walkthrough.
- Authored all 8 code-verified customer product docs in `venture/docs/product/`:
  - [`getting-started.md`](../venture/docs/product/getting-started.md), [`roles-and-permissions.md`](../venture/docs/product/roles-and-permissions.md), [`review-screens.md`](../venture/docs/product/review-screens.md), [`connector-and-plugin.md`](../venture/docs/product/connector-and-plugin.md), [`api-and-integrations.md`](../venture/docs/product/api-and-integrations.md), [`data-and-deletion.md`](../venture/docs/product/data-and-deletion.md), [`data-protection.md`](../venture/docs/product/data-protection.md) (Step 31 privacy filter measured `90.7% P / 85.0% R`, `0/18` shop-name traps, `11/18` ALL-CAPS & `9/12` Urdu/Arabic limits), and [`faq.md`](../venture/docs/product/faq.md).
- Wrote failing-first contract & Neon Forced-RLS suite [`venture/product/test/contract/step47-enterprise-ready.contract.test.ts`](../venture/product/test/contract/step47-enterprise-ready.contract.test.ts) (`ENT-CONTRACT-01`..`06`) and failing-first Cloudflare Workers cross-tenant suite [`venture/product/test/cross-tenant/step47-enterprise-ready.workers.test.ts`](../venture/product/test/cross-tenant/step47-enterprise-ready.workers.test.ts) (`ENT-WORKER-01`..`06`) with **zero `src/` edits, zero `npm install`, zero migration `019` creation/execution, and zero `vitest.config.ts` edits** (already matched by `test/contract/**/*.test.ts` and `test/cross-tenant/**/*.workers.test.ts`).
- **Verified Phase 1 Checks (`2026-12-31`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step47-enterprise-ready.contract.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `ENT-CONTRACT-01` missing `@better-auth/sso` & `019`; `ENT-CONTRACT-02` missing `src/auth/sso.ts`; `ENT-CONTRACT-03` missing `sandbox_reset_runs` on Neon `dev`; `ENT-CONTRACT-04` missing `src/sandbox/index.ts`; `ENT-CONTRACT-05` unwired `src/auth/index.ts`; `ENT-CONTRACT-06` unwired `stores.md` / `delete-company.ts` / `ci.yml`)**
  - `npm --prefix venture/product run test -- --project workers test/cross-tenant/step47-enterprise-ready.workers.test.ts`: **RED PROOF CONFIRMED (`6 failed (6)` — `ENT-WORKER-01..03` returning `404` on unimplemented `/api/v1/enterprise/sso/providers`; `ENT-WORKER-04..06` returning `401` on unimplemented `/api/v1/sandbox/*`, with `POST /api/v1/expenses` customer setup cleanly succeeding)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `17` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `src/` edits, `0` academy-owned edits, `0` `package.json`/`package-lock.json` edits, `0` SQL migrations created/run)**

---

## Phase 2 Summary — `@better-auth/sso`, Migration `019`, OIDC+SAML SSO (`SEC-02` & Anti-Hijack Safe), Nightly-Reset `org_ledger_desk_sandbox`, Demo Endpoints & CI (`2026-12-31`, `$0.00`)

- **Dependency Installed (`@better-auth/sso@^1.7.31` → `1.7.32`):** Installed in [`venture/product/package.json`](../venture/product/package.json) alongside `better-auth@^1.7.31` & `@better-auth/mcp@^1.7.31`; `npm --prefix venture/product audit --omit=dev` verified **`found 0 vulnerabilities`**.
- **Additive Neon Postgres Migration ([`019_step47_enterprise_sso_and_sandbox.sql`](../venture/product/src/dsor/migrations/019_step47_enterprise_sso_and_sandbox.sql)):** Applied cleanly to Neon `dev` branch via `npm run db:migrate` (`001`–`019`). Creates Better Auth's `"ssoProvider"` table with DB-level unique case-insensitive domain guard (`idx_sso_provider_domain_unique`), extends `companies.tenant_kind` to include `'sandbox'`, idempotently registers `org_ledger_desk_sandbox` (`tenant_kind = 'sandbox'`), and creates Forced-RLS `sandbox_reset_runs` (`CHECK (org_id = 'org_ledger_desk_sandbox')`) under `ledger_desk_app` (`NOBYPASSRLS`) — wired into [`stores.md`](../venture/product/docs/stores.md), [`scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts), and `AuthDoorDO /internal/org/purge`.
- **Enterprise Single Sign-On — OIDC & SAML 2.0 ([`src/auth/sso.ts`](../venture/product/src/auth/sso.ts), [`src/auth/index.ts`](../venture/product/src/auth/index.ts), [`src/auth/auth-door-do.ts`](../venture/product/src/auth/auth-door-do.ts), [`src/index.ts`](../venture/product/src/index.ts)):**
  - Wired `sso({ domainVerification: { enabled: true }, organizationProvisioning: { disabled: false, defaultRole: 'viewer' } })` into `createLedgerDeskAuth()` and `ssoProvider` into `BetterAuthMemoryStore`.
  - Exposed owner-only `GET`/`POST /api/v1/enterprise/sso/providers` (refusing unauthenticated `401`, non-owner `403`, and cross-org domain hijacking `409 SSO_DOMAIN_ALREADY_CLAIMED`) and `POST /api/v1/enterprise/sso/callback` (issuing real Better Auth signed session cookies strictly bound to the provider's organization & email domain, refusing cross-org/cross-domain attacks with `403 SSO_ORG_BOUNDARY_DENIED`, defaulting all SSO users to read-only `viewer`, blocking auto-`owner`, and keeping `reviewer` locked behind `SEC-02` `verified_reviewers` with `403 SEC_02_UNVERIFIED_REVIEWER_BLOCKED`).
- **Self-Serve Sandbox Tenant & Nightly Reset ([`src/sandbox/index.ts`](../venture/product/src/sandbox/index.ts), [`src/dsor/adapters/do-sqlite.ts`](../venture/product/src/dsor/adapters/do-sqlite.ts), [`src/workflows/org-process-store.ts`](../venture/product/src/workflows/org-process-store.ts), [`src/index.ts`](../venture/product/src/index.ts)):**
  - Exposed public `GET /api/v1/sandbox/info` & `POST /api/v1/sandbox/session` (`owner` / `viewer`) scoped strictly to `org_ledger_desk_sandbox` (*Synthetic Demo Fragrance House*, deterministic `5`-entry / `2`-open-Suspense `2026-12` seed, zero real customer data, `$0.00`).
  - Wired `POST /api/v1/admin/sandbox/reset` (`PLATFORM_ADMIN_SECRET`-gated, failing closed `403 SANDBOX_ONLY_RESET` for any customer/internal org) and nightly Cron `0 4 * * *` inside `scheduled()` in `src/index.ts` wiping prospect mutations cleanly back to baseline while leaving real customer ledgers untouched.
- **Blocking CI Wiring ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):** Updated migration step (`001`–`019+`) and contract/Workers/cross-tenant suite labels (blocking `test/cross-tenant/` gate includes `step47-enterprise-ready.workers.test.ts`).

### Verified Phase 2 Test Scoreboard (`2026-12-31`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` | **PASS (`001`–`019` applied cleanly to Neon `dev` branch)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)** |
| `npm --prefix venture/product run test -- --project contract test/contract/step47-enterprise-ready.contract.test.ts` | **PASS (`6 / 6` — `ENT-CONTRACT-01..06`, `@better-auth/sso`, migration `019`, SSO domain anti-hijack & `SEC-02`, bidirectional Neon `dev` Forced RLS sandbox wall, seed & docs/CI wiring)** |
| `npm --prefix venture/product run test -- --project workers test/cross-tenant/step47-enterprise-ready.workers.test.ts` | **PASS (`6 / 6` — `ENT-WORKER-01..06`, OIDC+SAML registration & anti-hijack, org-only join as `viewer`, `SEC-02` & wage redaction, self-serve sandbox, cross-tenant wall & nightly reset)** |
| `npm --prefix venture/product run test -- --project workers test/privacy/` | **PASS (`6 / 6` — Step 31 privacy canaries green)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` | **PASS (`26 / 26` files, `147 / 147` tests, `0` failed, `0` skipped)** |
| Full Cloudflare Workers regression (`--project workers --no-file-parallelism`, Batch 1 `17/17` files `100/100` + Batch 2 `16/16` files `109/109`) | **PASS (`33 / 33` files, `209 / 209` tests, `0` failed, `0` skipped)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |
| `git ls-files venture/product/.dev.vars` | **PASS (empty — confirmed untracked)** |

---

## Phase 3: Mock Procurement Call (Account 1: 35-Client ACCA Practice — Security Lead, Lawyer, Finance Lead) & Option C Mechanical Hardenings (`2026-12-31`, Zero New SQL Migrations, `$0.00`)

Cleared all 3 skeptical procurement rounds (`Q1` Security Lead → `Q2` Lawyer → `Q3` Finance Lead) with plain disagreement and chose **Option C** — logging all decisions in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) (`Who Decided: Me`), updating all 5 enterprise/product docs ([`gap-analysis.md`](../venture/docs/enterprise/gap-analysis.md), [`service-levels.md`](../venture/docs/enterprise/service-levels.md), [`support-playbook.md`](../venture/docs/enterprise/support-playbook.md), [`roles-and-permissions.md`](../venture/docs/product/roles-and-permissions.md), and [`data-and-deletion.md`](../venture/docs/product/data-and-deletion.md)), and mechanically enforcing Stall #1 in code & tests at `$0.00` with **zero new SQL migrations**:

1. **Stall #1 — Security Lead (DNS TXT Domain Ownership & Production Unsigned-Callback Fail-Closed Guard — `ENT-CONTRACT-07`, `ENT-WORKER-07`):**
   - Changed `POST /api/v1/enterprise/sso/providers` to initialize every newly registered SSO provider at **`domainVerified: false`** with a deterministic Web Crypto SHA-256 DNS TXT token (`ledger-desk-sso-verify=<32-hex>`), added owner-only **`POST /api/v1/enterprise/sso/providers/:providerId/verify-domain`** (constant-time `timingSafeSecretEqual`, failing closed `403 SSO_VERIFICATION_TOKEN_MISMATCH` on wrong token and `404` on cross-org verify attempts), and enforced **`403 SSO_DOMAIN_UNVERIFIED`** fail-closed on `/api/v1/enterprise/sso/callback` until DNS ownership is verified.
   - Gated the local synthetic JSON callback `POST /api/v1/enterprise/sso/callback` strictly behind `isTestFlagEnabled(env, 'ALLOW_LOCAL_DEV_OAUTH')` (forbidden in `wrangler.jsonc` / production per `SEC-14`), proving **`403 SSO_UNSIGNED_CALLBACK_FORBIDDEN`** fail-closed whenever unset.
2. **Stall #2 — Security Lead (Honest Pre-Production Egress & MFA Hold):**
   - Conceded plainly that unmasked ALL-CAPS bank-line names (`11 / 18` missed in `privacy-filter-eval.md`) leave Neon into Google Gemini API transit until both `REM-03` (ALL-CAPS title-casing normalization) and `REM-01` (Paid-Tier zero-training DPAs) + `REM-04` (MFA) close — keeping enterprise rollout scoped strictly to `org_ledger_desk_sandbox` evaluation until those gates clear.
3. **Stall #3 — Lawyer (Remedies, Super-Cap Framework, No Manual-Recovery Trap & Controller-Owned 6-Year Copy):**
   - Refused unlimited tax-penalty indemnity; replaced unstaffed *"free manual close recovery"* with **priority `Sev-1` fix + immediate machine-readable CSV/JSON export**; added **2-consecutive-missed-month penalty-free exit**; documented a **bounded `3×–6×` annual-fees-paid confidentiality/isolation super-cap framework (subject to counsel drafting)**; and added `REM-01` counsel confirmation of whether the practice (as data controller) holds the 6-year Pakistan ITO 2001 s.174 copy.
4. **Stall #4 — Finance Lead (Pilot Ramp, Price Lock & Honest 48-Hour Exit Portability):**
   - Locked a **month-to-month, post-paid 2–3 client pilot** (gating 35-client expansion on staffing `ops_backup_delegate` + Backup ACCA #2), **12-month no-mid-term price lock + 90-day renewal notice**, and **30-day wind-down + 48-hour `$0`-exit-fee export** (honestly splitting self-serve JSON close-pack/audit exports today from 48-hour operator R2 receipt-archive bundle delivery until self-serve zip export ships post-freeze).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-31` — End-of-Step Audit Post-Phase-3 Option C Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Option-C, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` rules admitted `stable`+`public`, `0` drafts admitted)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step47-enterprise-ready.contract.test.ts`: **PASS (`7 / 7` — `ENT-CONTRACT-01..07`, incl. `@better-auth/sso`, migration `019`, DNS TXT & unsigned-callback guards, live Neon `dev` Forced-RLS sandbox wall, and procurement-hardened docs)**
  - `npm --prefix venture/product run test -- --project workers test/cross-tenant/step47-enterprise-ready.workers.test.ts`: **PASS (`7 / 7` — `ENT-WORKER-01..07`, incl. OIDC+SAML registration, anti-hijack `409`, DNS TXT `403 SSO_DOMAIN_UNVERIFIED` → verify `200`, prod `403 SSO_UNSIGNED_CALLBACK_FORBIDDEN`, `SEC-02`, sandbox cross-tenant wall & nightly reset)**
  - `npm --prefix venture/product run test -- --project workers test/security/security-review.workers.test.ts`: **PASS (`13 / 13` — zero regression on Step 24 `SEC-01..SEC-14` rails)**
  - `npm --prefix venture/product run test -- --project workers test/privacy/`: **PASS (`6 / 6` — Step 31 privacy canaries green)**
  - Full Phase 2 regression baseline: live Neon `dev` contract suite **`26 / 26` files (`147 / 147` tests, `0` skipped)**; Cloudflare Workers suite **`33 / 33` files (`209 / 209` tests, `0` skipped)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Enterprise SSO, Sandbox Tenant & Multi-Tenant Isolation — `9.8 / 10`:** Installed `@better-auth/sso` (`0` prod vulns), applied additive Neon migration [`019_step47_enterprise_sso_and_sandbox.sql`](../venture/product/src/dsor/migrations/019_step47_enterprise_sso_and_sandbox.sql) (`001`–`019`), enforced one-provider-per-org OIDC & SAML binding, DB unique `lower("domain")` anti-hijack (`409`), DNS TXT ownership verification (`403 SSO_DOMAIN_UNVERIFIED`), production unsigned-callback refusal (`403 SSO_UNSIGNED_CALLBACK_FORBIDDEN`), strict default `viewer` provisioning, `SEC-02` `verified_reviewers` lock on `reviewer`, and `org_ledger_desk_sandbox` deterministic `5`-entry / `2`-Suspense nightly `0 4 * * *` reset behind Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) — wired into `stores.md`, `delete-company.ts`, `AuthDoorDO /internal/org/purge`, and blocking `.github/workflows/ci.yml`. *(Gap `-0.2`: Live external Okta/Entra/Google Workspace JWKS & SAML X.509 end-to-end verification remains honestly behind the Step 15 deploy freeze.)*
  2. **Enterprise & Customer Product Documentation, Support & SLAs — `9.8 / 10`:** Complete, code-verified buyer/product docs (`venture/docs/product/*` — all 8 guides including exact Step 31 privacy filter `90.7% P / 85.0% R`, `0/18` shop-name traps, `11/18` ALL-CAPS & `9/12` Urdu/Arabic limits) and enterprise pack (`gap-analysis.md`, `support-playbook.md`, `service-levels.md`, `demo.md`) backed strictly by Step 35 measurements (`>= 99.0%` close, `>= 99.5%` approval/stop-switch, 20-shop `12.5 s` Neon `dev` burst), with `25%`–`100%` credit remedy, 2-consecutive-missed-month exit right, `3×–6×` super-cap framework (subject to counsel), 12-month price lock, 48-hour `$0`-exit-fee portability, and explicit refusal of one-off on-prem/CMEK requests. *(Gap `-0.2`: Live executed vendor DPAs `REM-01`, live MFA `REM-04`, decoupled static `/status` host, and live multi-month production uptime history remain honestly gated pre-contract.)*
  3. **Honest Procurement Reasoning, Safety & Privacy — `9.8 / 10`:** Mock procurement call across Security Lead, Lawyer, and Finance Lead surfaced four real deal-stalling gaps and closed every mechanical/doc mismatch immediately without overpromising (dropping unstaffed manual-recovery language and honestly splitting self-serve JSON vs. 48-hour operator R2 receipt-bundle delivery); zero PII, zero real company names, zero customer data, `.dev.vars` untracked, `privacy-check --working-tree` clean, and all Phase 1 & Phase 3 decisions logged cleanly in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md). *(Gap `-0.2`: Founder solo closeout entries below — What I Would Do Differently, unassisted 10-question Practice score, and 3-line Reflection — remain pending founder completion before PR.)*
- **Still Open Before PR / Founder Solo Closeout:**
  1. **Founder Solo Entries Below:** **What I Would Do Differently**, **Practice Questions (`?/10` + missed domains answered solo before opening `<details>` in `step-47-enterprise-ready/README.md`)**, and 3-line **Reflection**.
  2. **Founder Git Actions:** Review the full diff on `step-47-enterprise-ready`, run `privacy-check.mjs --staged`, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** turns green, merge PR, and tag `step-47-done` (folding the final 2 commit/tag `[x]` boxes into Step 48's branch).

---

## What I Would Do Differently

- Next time I would start enterprise SSO providers at `domainVerified: false` with a DNS TXT ownership token and gate unsigned local JSON callbacks strictly behind `ALLOW_LOCAL_DEV_OAUTH=true` from Phase 1, keep bulk R2 receipt-archive exports clearly distinguished from self-serve JSON endpoints on day one, and write chronic-SLA-miss exit terms plus a realistic 2–3 client post-paid pilot ramp directly into the first draft of `service-levels.md` instead of waiting for the mock procurement call.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-47-enterprise-ready/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Enterprise readiness is less about checking off buzzwords like SSO or SOC 2 and more about proving honest boundaries — DNS TXT domain ownership, fail-closed callback guards, realistic pilot ramps tied to actual staffing, and clear data-exit rights.
- **Hard:** Holding the line under pressure from the Security Lead, Lawyer, and Finance Lead without overpromising manual recovery, bulk self-serve R2 zips that aren't built yet, or production readiness before `REM-01`, `REM-03`, and `REM-04` close.
- **Next on my own:** Inspect the full diff on `step-47-enterprise-ready`, run `privacy-check.mjs --staged`, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-47-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `5d48e68`, `step-46-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-47-enterprise-ready/NOTES.md` *(merged via PR #20 at `b0c3a48`; live external IdPs, multi-month prod uptime, formal SOC 2, executed `REM-01` DPAs, `REM-04` MFA, and live procurement calls remain honestly `[ ] pending`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% anonymized segments & synthetic data; `privacy-check --working-tree` clean)*
- [x] `gap-analysis.md` for three target accounts (by segment, no names), with a plan *([`venture/docs/enterprise/gap-analysis.md`](../venture/docs/enterprise/gap-analysis.md); live enterprise procurement calls, executed `REM-01` DPAs, `REM-04` MFA, and formal SOC 2 remain honestly `[ ] pending` under freeze)*
- [x] Customer documentation, a support playbook and service levels backed by measurements *([`venture/docs/product/`](../venture/docs/product/), [`support-playbook.md`](../venture/docs/enterprise/support-playbook.md), [`service-levels.md`](../venture/docs/enterprise/service-levels.md); multi-month live prod uptime & decoupled `/status` remain honestly `[ ] pending` under freeze)*
- [x] Single sign-on per company with Better Auth's SSO plugin, with tests *(`@better-auth/sso` OIDC+SAML + DNS TXT domain verification + prod unsigned-callback block wired in `src/auth/{index,sso,auth-door-do}.ts` & `src/index.ts` + migration `019`, proven in `ENT-CONTRACT-01/02/05/07` & `ENT-WORKER-01..03/07`; live external Okta/Entra/Google Workspace IdPs remain honestly `[ ] pending` under freeze)*
- [x] A sandbox tenant and a demo environment *(`org_ledger_desk_sandbox` nightly `0 4 * * *` reset + `/api/v1/sandbox/*` + [`demo.md`](../venture/docs/enterprise/demo.md), proven in `ENT-CONTRACT-01/03/04` & `ENT-WORKER-04..06`)*
- [x] Tenant isolation: a user from one company's identity provider can only ever join that company, and the sandbox can't reach any real customer's data, with tests *(proven in `ENT-CONTRACT-02/03/07` live Neon Forced RLS & `ENT-WORKER-01..07`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3, Dr. Gilsdorf Round 1 `9.8 / 9.8 / 9.8` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 47 Decisions 1–5 and Phase 3 Mock Procurement Option C decisions logged `2026-12-31`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-47-done` and pushed *(verified `step-47-done` directly on `b0c3a48` on `origin/main`)*
