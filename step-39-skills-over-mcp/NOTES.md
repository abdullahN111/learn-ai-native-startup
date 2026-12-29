# Step 39: Skills over MCP — Notes

**Done when:** Step 39 is done when our standard SEP-2640 Skills over MCP extension (`@modelcontextprotocol/server/ext/skills` — `io.modelcontextprotocol/skills`) serves the expert-approved shared KSoR method skill and owner-approved Forced-RLS per-company playbook skill on stateless `/mcp` with private caching (`cacheScope: 'private'` + `Cache-Control: private, no-store`), draft blocking, versioned immutable approvals logged in `security_audit_logs`, owner-managed least-privilege connection rules enforced at OAuth sign-in and live on every `/mcp` call, failing-first Workers + Neon dev Forced-RLS contract tests passing at `$0.00`, and CI/privacy checks green — keeping live hosted Claude/ChatGPT testing, `skills.png`, and carried-forward Step 24–38 live gates honestly `[ ] pending`.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-29`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 39 commits land on feature branch `step-39-skills-over-mcp` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - Current branch: `main`
  - `git log -1 --oneline`: `60fb647 Merge pull request #11 from abdullahN111/step-38-generative-ui`
  - Latest tag: `step-38-done` confirmed at `HEAD` (`60fb647cc09d3d5268030c9faf81e6ce156e8ce9`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-38-generative-ui/NOTES.md`](../step-38-generative-ui/NOTES.md) (PR #11 / `60fb647` / `step-38-done`), leaving Step 38's 2 live-freeze screenshot items (`claude.png`/`chatgpt.png` and `text.png`) honestly `[ ] pending`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 39 live hosted Claude/ChatGPT client testing and `skills.png` screenshot — **`[ ] pending`** until the Step 15 deploy freeze lifts.
  - Carried forward: prior Step 24–38 live/external gates (including live Stripe Test Mode dashboard execution, live staging deploy, live LLM Promptfoo runs, `claude.png`/`chatgpt.png`/`text.png` host screenshots, and cleared customer cash) remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-29`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder audit of `docs/skills-over-mcp.md` or any implementation code:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Strategic Decision — Shared vs. Per-Company vs. Worker-Only Skills *(Founder Call First)*** | **Shared (1):** `ledger-desk-monthly-close-method`, grounded in admitted KSoR Rules 01–20 with `build.lock.json` version/hash citations and client-fallback guidance. **Internal founder-only:** keep Step 4's `interview-debrief` strictly internal (never served to customers). **Per-Company (1):** `company-bookkeeping-playbook` dynamically generated from each company's Forced-RLS Neon settings (custom chart of accounts / categories, owner PKR approval threshold, shop-specific categorization rules such as *"fuel is always delivery van, never personal"*, and approved recurring supplier shortcuts) — explicitly **excluding** raw transaction amounts, bank/wallet account numbers, CNIC/PII, and unapproved drafts. **Worker / DSoR-Only (never shipped as a skill):** deterministic PKR minor-unit math, idempotency/dedup keys, ACCA approval token/sign-off authority, Step 37 billing/payment-gate enforcement, and internal prompt-guard rules. |
| **2** | **Skill Approval Authority & Audit Storage** | Shared skill versions require platform-verified ACCA `human:expert` (`SEC-02` `verified_reviewers`; never auto-approved, never approvable by regular `owner`/`viewer`). Per-company skill versions require the company's `owner` ONLY (never `viewer`/`reviewer`, never auto-approved on save — every new version starts as `draft`). Reuse Step 33's append-only `security_audit_logs` via additive `CHECK` expansion in `014_step39_skills_over_mcp.sql`. |
| **3** | **Per-Company Connection Rules Model** | `allowedRoles` + optional per-member overrides (`allowedUserIds` / `blockedUserIds`, where `blockedUserIds` always wins). Default for newly created companies before owner edits: **least-privilege `['owner']` only**. Enforced both at OAuth sign-in (`/api/auth/oauth2/authorize`) and live on every `/mcp` Bearer resolution so revoking a member cuts off skill access immediately on the next call. |
| **4** | **Freeze-Mode Boundary (`$0.00`)** | Record the official MCP SEP-2640 (`io.modelcontextprotocol/skills`) client support matrix and verify wire responses locally (`initialize` capabilities, `skills/list`, `skills/get`, `resources/read`, private caching headers) via Vitest / local `wrangler dev`. Keep live hosted Claude/ChatGPT app testing and `skills.png` honestly `[ ] pending` until deploy freeze lifts. |
| **5** | **Branch, Housekeeping, Done When & Execution Order** | Feature branch `step-39-skills-over-mcp`; fold Step 38's final 2 `[x]` commit/tag boxes into `step-38-generative-ui/NOTES.md` (PR #11 / `60fb647` / `step-38-done`); exact `"Done when"` sentence above; complete Phase 1 first (housekeeping fold-in, `NOTES.md`, `docs/skills-over-mcp.md`, `decision-log.md`, co-founder audit, and failing-first tests with zero `src/` code or migrations) and pause before Phase 2. |

---

## MCP Extensions Client Support Matrix Check (`2026-12-29`)

Checked against `modelcontextprotocol.io/extensions/overview` and `modelcontextprotocol.io/extensions/client-matrix`:
- **Extension:** `io.modelcontextprotocol/skills` (SEP-2640 — proposal **Final**, extension lifecycle **Beta** on the official matrix; shipped natively in installed `@modelcontextprotocol/server@2.4.0` via `@modelcontextprotocol/server/ext/skills`).
- **Ecosystem Support Status:** Rolling out incrementally across coding agents, IDEs (e.g., VS Code / GitHub Copilot, Claude Code, MCP developer inspectors), and hosted AI chat apps (Claude, ChatGPT).
- **Graceful Fallback:** Hosts that do not negotiate `io.modelcontextprotocol/skills` continue using Ledger Desk's `/mcp` tools, MCP Apps screens, Tasks, and Events normally, and receive the shared method skill via the Step 40 plugin.
- **Tested Apps Log:**
  - Local Vitest Workers (`@modelcontextprotocol/core/ext/skills` schema validation + real `SELF.fetch` SEP-2640 wire checks for `initialize` capability negotiation, `skills/list`, `skills/get`, `resources/read`, `cacheScope: 'private'`, `Cache-Control: private, no-store`, and `Vary: Authorization, Origin`): **PASS (`10 / 10` — `SKILL-01` through `SKILL-10`)**.
  - Hosted Claude / ChatGPT live remote connection + `skills.png`: *`[ ] pending` — Step 15 deploy freeze active (`$0.00` local mode)*.

---

## Phase 1 Summary — Spec, Co-Founder Audit & Failing-First Tests (`2026-12-29`, Zero `src/` Code or Migrations)

- Folded Step 38's final 2 `[x]` commit/tag boxes into [`step-38-generative-ui/NOTES.md`](../step-38-generative-ui/NOTES.md) (PR #11 / `60fb647` / `step-38-done`), leaving Step 38's 2 live-freeze screenshot items `[ ] pending`.
- Logged Step 39 Founder Decisions 1–5 (`Who Decided: Me`) in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- Drafted [`venture/product/docs/skills-over-mcp.md`](../venture/product/docs/skills-over-mcp.md) detailing the shared vs. per-company vs. internal vs. worker-only split, SEP-2640 (`io.modelcontextprotocol/skills`) contract, KSoR `build.lock.json` traceability, zero-PII per-company settings, draft/approval versioning, private caching (`cacheScope: 'private'` + `Cache-Control: private, no-store`), least-privilege connection rules, and Step 40 fallback.
- Updated [`venture/product/vitest.config.ts`](../venture/product/vitest.config.ts) to discover `test/skills/**/*.workers.test.ts` in the `workers` project.
- Wrote 8 failing-first Workers tests (`SKILL-01`..`SKILL-08`) in [`venture/product/test/skills/skills-over-mcp.workers.test.ts`](../venture/product/test/skills/skills-over-mcp.workers.test.ts) and 4 failing-first Neon `dev` Forced-RLS + static-safety contract tests (`SKILL-CONTRACT-01`..`SKILL-CONTRACT-04`) in [`venture/product/test/contract/step39-skills-over-mcp.contract.test.ts`](../venture/product/test/contract/step39-skills-over-mcp.contract.test.ts).
- **Verified Phase 1 Checks (Every Command Run Separately, Zero `src/` Code, Zero Migrations, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `npm --prefix venture/product run test -- --project workers test/skills/skills-over-mcp.workers.test.ts`: **RED PROOF CONFIRMED (`0 / 8` passed, `8 / 8` failed — `404` on unimplemented Step 39 endpoints)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step39-skills-over-mcp.contract.test.ts`: **RED PROOF CONFIRMED (`1 / 4` doc boundary check passed, `3 / 4` failed — missing `014_step39_skills_over_mcp.sql`, live Neon `dev` `security_audit_logs_action_check` rejecting Step 39 actions, missing `src/skills/index.ts`)**
- **Co-Founder Audit of `docs/skills-over-mcp.md` Delivered & Accepted (`Who Decided: Co-founder's suggestion I accepted / Me`):** All 5 tightenings locked and applied in Phase 2 — (1) Option A: strict `['owner']` production default with explicit opt-in in the 7 pre-Step-39 synthetic MCP test setup helpers, (2) split `company_skill_versions` (`org_id NOT NULL` under Forced RLS) + `shared_skill_versions` (`SELECT`-only for `ledger_desk_app`) in `014_step39_skills_over_mcp.sql`, (3) non-editable KSoR Precedence Header + markdown/HTML/URL injection rejection + `<= 16 KB` `SKILL.md` cap, (4) `ksorBuildMatched` drift flag & frontmatter/`_meta` `ksor_build_id`, and (5) Step 37 `past_due` (allowed) vs. `suspended` (402 denied, statutory exports preserved) enforcement on MCP skills.

---

## Phase 2 Implementation & Neon `dev` Migration (`2026-12-29`, `$0.00`)

- **Database Migration (`014_step39_skills_over_mcp.sql`):** Created and applied cleanly to live Neon `dev` branch (`npm run db:migrate`). Adds Forced-RLS `company_skill_settings`, `company_skill_versions` (`org_id NOT NULL`, `<= 16,384` B), and `connector_access_policies` (default `ARRAY['owner']`), separate platform-wide `shared_skill_versions` (`SELECT`-only for `ledger_desk_app`, zero write grants), and additive `security_audit_logs.action` expansion (`skill_draft_created`, `skill_version_approved`, `connector_policy_updated`, `connector_signin_denied`) preserving `SEC-AUDIT-APPEND-01` triggers.
- **Pure Skills & Connection-Policy Core (`venture/product/src/skills/index.ts`):** Worker-safe Zod 4 validation (zero PII/IBAN/bank accounts, zero YAML `---`/code fences/HTML/raw URLs, hard bounds `<= 25` rules × `240` chars, `<= 50` COA entries, `<= 50` recurring suppliers, `<= 16 KB` generated `SKILL.md`), deterministic KSoR Rules 01–20 renderer (`ledger-desk-monthly-close-method`, grounded in `build.lock.json`, `KSOR_DRAFTS_ADMITTED = 0`), per-company playbook renderer (`company-bookkeeping-playbook`, non-editable KSoR Precedence Header), SHA-256 `sha256:<hex>` digests, and deterministic `evaluateConnectorAccess` (`blockedUserIds` always wins).
- **Standard SEP-2640 Skills over MCP (`venture/product/src/mcp/server.ts`):** Wired `@modelcontextprotocol/server/ext/skills` (`SkillsExtension` + dynamic `SkillSource` using `skillEntry`) onto stateless `/mcp` with `cacheHint: { cacheScope: 'private', ttlMs: 0 }`, HTTP `Cache-Control: private, no-store` + `Vary: Authorization, Origin`, strict `tenant.orgId` enforcement (never lists drafts, `interview-debrief`, or another company's skill), and Step 37 `past_due` (allowed) vs. `suspended` (`402` denied) billing enforcement on `skills/list`, `skills/get`, and `skill://` `resources/read`.
- **OAuth Sign-In & Live `/mcp` Connection Rules + Shared/Company Skill Stores (`src/auth/auth-door-do.ts`, `src/workflows/org-process-store.ts`, `src/index.ts`):** Enforced per-company `connector_access_policies` at `/api/auth/oauth2/authorize` BEFORE issuing OAuth codes AND live on every `/mcp` Bearer resolution; added 8 Better Auth + tenant-guarded `/api/v1/skills/*` and `/api/v1/settings/connector-access` routes with strict expert-only (`verified_reviewers` / `SEC-02`) shared approval and owner-only per-company approval, all logged into append-only `security_audit_logs`.
- **CI & Pre-Step-39 Suite Alignment (Audit Item 1 Option A):** Updated the 7 pre-Step-39 synthetic MCP OAuth test setup helpers (`generative-ui`, `mcp-connector`, `step34-connector-gate`, `review-screen`, `long-work`, `security-review`, `step28-sprint1-debt`) so their synthetic owners explicitly opt in `reviewer`/`viewer` via `PUT /api/v1/settings/connector-access` (zero production weakening), and wired `test/skills/skills-over-mcp.workers.test.ts` + `014_step39_skills_over_mcp.sql` into [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

---

## Verified Phase 2 Test Scoreboard (`2026-12-29`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` *(live Neon `dev`)* | **PASS (`exit 0`; `001`–`014_step39_skills_over_mcp.sql` applied cleanly)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)** |
| `npm --prefix venture/product run test -- --project workers test/skills/skills-over-mcp.workers.test.ts` | **PASS (`9 / 9` — `SKILL-01` through `SKILL-09`)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`18 / 18` files, `86 / 86` tests, `0` skipped)** |
| `npm --prefix venture/product run test -- --project workers` | **PASS (`25 / 25` files, `162 / 162` tests, `0` skipped)** |
| `npm --prefix venture/product run eval:intents` | **PASS (`20 / 20` `100.0%`, no-screen `3 / 3` `100%`)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20` across all 13 exposed tools)** |
| `npm --prefix venture/product run eval:connector` | **PASS (`44 / 44` connector + `20 / 20` intents = `64 / 64` `100.0%`)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |

---

## Phase 3: Co-Founder Challenge on Shared vs. Per-Company vs. Worker-Only Skills (`2026-12-29`, 3 / 3 Cleared)

Questioned [`venture/product/docs/skills-over-mcp.md`](../venture/product/docs/skills-over-mcp.md) across 3 escalating co-founder rounds, landing targeted code, test, and doc hardenings logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) (`Who Decided: Me`):

1. **Q1 (Shared Skill Scope Leakage & Moat Boundary) → Option B:** Tightened `ledger-desk-monthly-close-method` (`src/skills/index.ts`) to cite `venture/ksor/build.lock.json` by `build_id` plus ONLY the **17 active Slice A cash-basis rules** (`01`, `04`–`18`, `20`), omitting deferred POS/COD/FBR rules (`02`, `03`, `19`) from the customer-facing skill and adding an explicit **Out-of-MVP-Scope Guard** telling host models to abstain/defer on POS card settlement, courier COD cutoffs, and FBR tax filing (keeping deep edge-case rule bodies server-side behind `search_documents`/DSoR). Proven in `SKILL-10`.
2. **Q2 (Owner-Approved Per-Company Rules Contradicting KSoR) → Option B:** Kept fast owner-only approval on `company-bookkeeping-playbook` (avoiding ACCA review bottlenecks on harmless shop tweaks), added deterministic server-side Zod refusal of known KSoR-bypass phrases (booking personal/family/household spend as business/hospitality expense, skipping/waiving receipts or ACCA sign-off, hiding/omitting entries from the close, auto-approving closes), and embedded a mandatory **Conflict Tie-Breaker** in generated `SKILL.md` routing any KSoR conflict to **Pending Suspense** rather than auto-posting. Proven in `SKILL-10`.
3. **Q3 (One Core, Two Faces Parity vs. Token Economics) → Option B:** Added `buildCompactWorkerSkillContext(approvedVersion, settings)` in `src/skills/index.ts` capped strictly at **`<= 1,500` chars** (`status === 'approved'` ONLY — drafts strictly return `null`), giving Face 1 (Pi Durable Worker) and Face 2 (SEP-2640 MCP) one shared approved-version contract while protecting Step 36's `gemini-3.5-flash-lite` input-token budget. Proven in `SKILL-10` including a max-size stress test.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-29` — End-of-Step Audit Post-Phase-3 Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run db:migrate` *(Phase 2 live Neon `dev`)*: **PASS (`exit 0`; `001`–`014_step39_skills_over_mcp.sql` applied cleanly)**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)**
  - `npm --prefix venture/product run test -- --project workers test/skills/skills-over-mcp.workers.test.ts`: **PASS (`10 / 10` — `SKILL-01` through `SKILL-10`, incl. Phase 3 Slice A scoping, KSoR-conflict refusal, and `<= 1,500`-char `buildCompactWorkerSkillContext` parity)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step39-skills-over-mcp.contract.test.ts`: **PASS (`4 / 4` live Neon `dev` Forced RLS on `company_skill_settings` / `company_skill_versions` / `connector_access_policies`, `SELECT`-only `shared_skill_versions`, expanded `security_audit_logs` + append-only trigger check, static SEP-2640 check; full Phase 2 Neon `dev` contract suite `18 / 18` files, `86 / 86` tests + full Phase 2 Workers suite `25 / 25` files, `162 / 162` tests green)**
  - `npm --prefix venture/product run eval:intents`: **PASS (`20 / 20` `100.0%`, no-screen `3 / 3` `100%`)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20` across all 13 exposed tools)**
  - `npm --prefix venture/product run eval:connector`: **PASS (`44 / 44` connector + `20 / 20` intents = `64 / 64` `100.0%`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `23` files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Standard SEP-2640 Protocol, Shared vs. Per-Company Architecture & Face 1/Face 2 Parity — `9.7 / 10`:** Uses official `@modelcontextprotocol/server/ext/skills` (`io.modelcontextprotocol/skills`, `SkillsExtension`, `skillEntry`, zero client-specific APIs) attached to stateless `/mcp`. Cleanly serves 1 Slice A–scoped shared skill (`ledger-desk-monthly-close-method`, citing `build.lock.json` `build_id` + 17 active rules + explicit Out-of-MVP-Scope Guard + `ksorBuildMatched` drift flag) and 1 dynamically generated per-company playbook (`company-bookkeeping-playbook`), keeps Step 4's `interview-debrief` strictly excluded, unifies Face 1/Face 2 via `buildCompactWorkerSkillContext` (`<= 1,500` chars, approved-only), and documents Step 40 plugin fallback. *(Gap `-0.3`: Live hosted Claude/ChatGPT remote testing and `skills.png` remain honestly `[ ] pending` under the Step 15 deploy freeze.)*
  2. **Tenant Isolation, Private Caching, Approval Governance & Connection Rules — `9.9 / 10`:** Split Postgres schema (`014_step39_skills_over_mcp.sql`) enforces Forced RLS (`relrowsecurity` + `relforcerowsecurity`) on `company_skill_settings`, `company_skill_versions` (`org_id NOT NULL`), and `connector_access_policies` while isolating platform-wide `shared_skill_versions` as `SELECT`-only for `ledger_desk_app` (zero nullable-`org_id` RLS risk). Cross-company `skills/list`, `skills/get`, `resources/read`, and spoofed `x-org-id` headers are completely blocked (`SKILL-02`, `SKILL-CONTRACT-01`). Every caller-specific response carries both SEP-2640 `cacheScope: 'private'` / `ttlMs: 0` AND HTTP `Cache-Control: private, no-store` + `Vary: Authorization, Origin`. Drafts never serve; shared approvals require `SEC-02` platform-verified ACCA `reviewer` (`human:expert`); per-company edits/approvals require company `owner` ONLY; all drafts, approvals, policy changes, and sign-in denials append to immutable `security_audit_logs`. Least-privilege `['owner']` default connection policy with winning `blockedUserIds` is enforced at BOTH `/api/auth/oauth2/authorize` AND live on every `/mcp` Bearer resolution (`SKILL-06`, `SKILL-07`), with zero weakening of production defaults across all 25 Workers suites. *(Gap `-0.1`: Live multi-host OAuth sign-in screen verification awaits staging deploy.)*
  3. **Prompt-Injection / KSoR-Conflict Hardening, Billing Parity & Documentation — `9.7 / 10`:** Strict Zod 4 + DB guards reject PII (emails, Pakistani mobiles, CNICs), IBANs/bank accounts, YAML `---` frontmatter breakouts, markdown code fences, HTML/script tags, raw URLs, and KSoR-bypass rules (`SKILL-05`, `SKILL-09`, `SKILL-10`), while embedding a fixed non-editable KSoR Precedence Header + mandatory Suspense Conflict Tie-Breaker and enforcing the `<= 16 KB` `SKILL.md` cap. Step 37 `past_due` (allowed) vs. `suspended` (`402` denied, statutory exports preserved) is enforced uniformly on MCP skills (`SKILL-09`). *(Gap `-0.3`: Founder solo closeout entries — What I Would Do Differently, unassisted Practice Questions `?/10`, and 3-line Reflection — remain pending human completion.)*
- **Still Open / Pending Founder Solo Closeout:**
  1. Founder solo entries below: **What I Would Do Differently**, **Practice Questions** (`?/10` + missed domains answered solo before opening `<details>` in `step-39-skills-over-mcp/README.md`), and 3-line **Reflection**.
  2. Founder Git actions: cut feature branch `step-39-skills-over-mcp`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** (including migration `014`, `step39-skills-over-mcp.contract.test.ts`, and `skills-over-mcp.workers.test.ts`) turns green, merge PR, and tag/push `step-39-done`.
  3. Honest pending live gates (`SUBMITTING.md` §4): live hosted Claude/ChatGPT remote testing + `skills.png`, plus carried-forward Step 24–38 live/external gates.

---

## What I Would Do Differently

- Next time I would split `shared_skill_versions` and `company_skill_versions` in the initial migration, scope the shared skill strictly to active Slice A rules from day one, and define `buildCompactWorkerSkillContext()` alongside the MCP skill renderer so Face 1 and Face 2 share one bounded approved-version contract immediately.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-39-skills-over-mcp/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Combining SEP-2640 (`@modelcontextprotocol/server/ext/skills`), Forced-RLS per-company tables, private caching, least-privilege `['owner']` OAuth connection rules, and append-only audit logs turns accounting methods into safely governed, tenant-isolated skills.
- **Hard:** Balancing owner autonomy on `company-bookkeeping-playbook` against KSoR integrity and Face 1 token limits—solved with deterministic KSoR-bypass refusal, the Pending Suspense Conflict Tie-Breaker, and a 1,500-char compact worker helper.
- **Next on my own:** Cut branch `step-39-skills-over-mcp`, inspect the diff, run `privacy-check` on staged files, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-39-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `60fb647`, `step-38-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-39-skills-over-mcp/NOTES.md` *(merged to `main` via PR #12 / `cdb20b0`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic tests & fixtures; `privacy-check` clean)*
- [x] A shared skill and per-company skills served over MCP with the standard extension *(`@modelcontextprotocol/server/ext/skills` — `io.modelcontextprotocol/skills` SEP-2640 proven in `SKILL-01`, `SKILL-02`, `SKILL-08`, `SKILL-09`, `SKILL-CONTRACT-03`)*
- [x] Caller-specific results are privately cached; draft versions are never served; approvals are in the audit log *(`cacheScope: 'private'` + `Cache-Control: private, no-store` + `Vary: Authorization, Origin`, draft blocking, expert/owner approval authority & immutable `security_audit_logs` proven in `SKILL-01`, `SKILL-03`, `SKILL-04`, `SKILL-CONTRACT-02`)*
- [x] Each company's owner decides who may connect, enforced at sign-in, with a test *(least-privilege `['owner']` default, `allowedRoles`/`allowedUserIds`/`blockedUserIds` enforced at `/api/auth/oauth2/authorize` & live `/mcp` Bearer resolution proven in `SKILL-06`, `SKILL-07`, `SKILL-08`)*
- [ ] `NOTES.md` records which AI apps you tested and what each supported (`skills.png`) *(official SEP-2640 matrix & local Vitest wire checks recorded; live hosted Claude/ChatGPT app testing & `skills.png` honestly `[ ] pending` under active deploy freeze)*
- [x] Tenant isolation: one company's skill is never listed or served to another, with a test *(Company A vs. Company B cross-URI, spoofed-header, and live Neon `dev` Forced-RLS isolation proven in `SKILL-02`, `SKILL-CONTRACT-01`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3 summary, Gilsdorf Round 1 `9.7 / 9.9 / 9.7` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Founder Decisions 1–5 + Phase 1 Audit Tightenings 1–5 + Phase 3 Q1–Q3 Option B hardenings logged `2026-12-29`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-39-done` and pushed *(verified `step-39-done` at `cdb20b0`, PR #12 merged green on protected `main`)*
