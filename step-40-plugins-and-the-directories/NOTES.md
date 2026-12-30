# Step 40: Plugins and the Directories — Notes

**Done when:** Step 40 is done when `venture/docs/distribution.md`, `venture/plugin/` (v0.1.0 manifest, CHANGELOG, active Slice A shared skill, 3 slash commands, OAuth `.mcp.json`, zero offline paid logic), both `venture/docs/listing/` packages (dated 2026-12-29 rules checklists, synthetic reviewer test account, aligned privacy/data-use statements), and `venture/docs/customer-setup.md` (walked through locally with owner `connector_access_policies` approval and update check) are complete and verified by failing-first Workers + Neon dev Forced-RLS contract tests at $0.00 (plugin static/zero-paid check, unpaid vs. paid command enforcement, reviewer tenant isolation, local setup/update flow), wired into CI with privacy-check clean — keeping live directory submissions, live staging plugin tests, host screenshots, and carried-forward Step 24–39 live gates honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-29`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 40 commits land on feature branch `step-40-plugins-and-the-directories` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - Current branch: `main`
  - `git log -1 --oneline`: `cdb20b0 Merge pull request #12 from abdullahN111/step-39-skills-over-mcp`
  - Latest tag: `step-39-done` confirmed at `HEAD` (`cdb20b0`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-39-skills-over-mcp/NOTES.md`](../step-39-skills-over-mcp/NOTES.md) (PR #12 / `cdb20b0` / `step-39-done`), leaving Step 39's live hosted Claude/ChatGPT app testing & `skills.png` item honestly `[ ] pending`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 40 live outward submissions to Claude Connectors Directory (`claude.ai/directory/manage`) and ChatGPT Apps Directory (`platform.openai.com/apps-manage`), live staging plugin testing, and live host screenshots / walkthrough video — **`[ ] pending`** until the Step 15 deploy freeze lifts (both directories require a live public HTTPS `/mcp` server).
  - Carried forward: prior Step 24–39 live/external gates (including live Stripe Test Mode dashboard execution, live staging deploy, live LLM Promptfoo runs, `claude.png`/`chatgpt.png`/`text.png`/`skills.png` host screenshots, and cleared customer cash) remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-29`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder audit of `venture/docs/distribution.md` or any plugin/listing implementation files:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Strategic Decision — Distribution Channel Focus *(Founder Call First)*** | **Option A:** Prepare all four distinct host-specific deliverables in full (`venture/plugin/` Claude plugin, Claude Connectors Directory listing package, ChatGPT Apps Directory submission package, and Direct URL installation) without ever claiming one package serves every host. Keep live outward directory submissions, live staging plugin tests, and live host screenshots honestly `[ ] pending` until the Step 15 deploy freeze lifts. |
| **2** | **Plugin Commands, Version & `.mcp.json`** | Ship **3 slash commands** in `venture/plugin/`: `/close-status` (`query_monthly_close_summary` / `show_dashboard`), `/open-questions` (`list_open_questions` / `review_open_questions`), and `/start-close` (`start_close` — directly exercising a Step 37 paid write through `/mcp`). Initial version **`0.1.0`** with `CHANGELOG.md`. Use `${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}` in `.mcp.json` (OAuth 2.1 + PKCE, zero embedded secrets) with `http://127.0.0.1:8787/mcp` documented as the local override. |
| **3** | **Official Directory Guidelines & `subprocessors.md` Alignment** | Verified current official **Claude Code plugins**, **Anthropic Connectors Directory**, and **OpenAI Apps SDK submission** guidelines on **`2026-12-29`**, dating all rules checklists and marking deploy-freeze items honestly. Updated Stripe's row in [`venture/docs/security/subprocessors.md`](../venture/docs/security/subprocessors.md) from *"Planned (Step 37)"* to *"Active in architecture (local sandbox verified; Stripe Test/Live mode pending freeze lift)"* so Step 40 listing privacy statements match Step 33 cleanly. |
| **4** | **Branch, Walk-Through & Phased Plan** | Feature branch `step-40-plugins-and-the-directories`; fold Step 39's final 2 `[x]` commit/tag boxes into `step-39-skills-over-mcp/NOTES.md` (PR #12 / `cdb20b0` / `step-39-done`); walk through `venture/docs/customer-setup.md` locally on `wrangler dev` + Neon `dev` using a 100% synthetic company; execute Phase 1 (housekeeping + spec + failing-first tests + co-founder audit of `distribution.md`, zero plugin/listing files) → pause → Phase 2 (implementation + CI green) → pause → Phase 3 (skeptical-customer co-founder challenge + Dr. Gilsdorf review). |

---

## Official Plugin & Directory Guidelines Checked (`2026-12-29`)

1. **Claude Code Plugins (`code.claude.com/docs/en/plugins`):** Standard layout (`.claude-plugin/plugin.json`, `skills/`, `commands/`, `.mcp.json`), `${CLAUDE_PLUGIN_ROOT}` for relative paths, local validation via `claude plugin validate`, local testing via `claude --plugin-dir ./venture/plugin`, and session management via `/plugin`.
2. **Anthropic Connectors Directory (`support.claude.com` & `claude.ai/directory/manage`):** Requires paid Claude account (Owner or Directory management role on Team/Enterprise), public HTTPS port 443 reachable from Anthropic cloud egress IPs, Streamable HTTP transport, `<10s` OAuth/endpoint probes, OAuth 2.1 + PKCE with 401 discovery, accurate `readOnlyHint`/`destructiveHint` tool annotations, and zero prompt-injection steering in tool descriptions. Direct Custom Connector install (`Settings → Connectors → Add custom connector`) works without waiting for directory approval.
3. **OpenAI Apps SDK Submission (`developers.openai.com/apps-sdk/deploy/submission` & `platform.openai.com/apps-manage`):** Requires verified developer/org identity (`Apps Management Write`), stable locked public HTTPS origin (Streamable HTTP/SSE without proxy buffering), domain ownership proof (`/.well-known/openai-apps-challenge`), non-beta stability, accurate read/write annotations, non-generic naming (avoiding generic *"MCP"* suffixes), public Privacy Policy & Terms of Service links, MFA-free reviewer demo account, **5 positive + 3 negative** functional test cases, and a walkthrough video.

---

## Phase 1 Summary — Housekeeping, Spec & Failing-First Tests (`2026-12-29`, Zero Plugin/Listing Files Yet)

- Folded Step 39's final 2 `[x]` commit/tag boxes into [`step-39-skills-over-mcp/NOTES.md`](../step-39-skills-over-mcp/NOTES.md) (PR #12 / `cdb20b0` / `step-39-done`).
- Aligned Stripe's status row in [`venture/docs/security/subprocessors.md`](../venture/docs/security/subprocessors.md) (`Active in architecture`, local sandbox verified; Stripe Test/Live mode pending freeze lift).
- Logged Step 40 Founder Decisions 1–4 (`Who Decided: Me`) in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- Drafted [`venture/docs/distribution.md`](../venture/docs/distribution.md) separating all 4 host-specific deliverables, PPP channel-independence rationale, unchanged Step 37 "Free door, paid work" server-side paid check, synthetic reviewer isolation policy, and deploy-freeze boundary.
- Updated [`venture/product/vitest.config.ts`](../venture/product/vitest.config.ts) to discover `test/plugin/**/*.workers.test.ts`.
- Wrote failing-first contract & Neon `dev` Forced-RLS suite [`venture/product/test/contract/step40-plugin-distribution.contract.test.ts`](../venture/product/test/contract/step40-plugin-distribution.contract.test.ts) (`DIST-CONTRACT-01`..`04`) and Workers runtime paid-check / reviewer-isolation / setup suite [`venture/product/test/plugin/plugin-and-directories.workers.test.ts`](../venture/product/test/plugin/plugin-and-directories.workers.test.ts) (`PLUGIN-01`..`04`).
- **Verified Phase 1 Checks (`2026-12-29`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step40-plugin-distribution.contract.test.ts`: **RED PROOF CONFIRMED (`3 failed | 1 passed (4)` — `DIST-CONTRACT-01` missing `venture/plugin/`, `DIST-CONTRACT-02` missing `venture/docs/listing/claude/`, `DIST-CONTRACT-03` missing `venture/docs/customer-setup.md`; `DIST-CONTRACT-04` live Neon `dev` Forced-RLS reviewer isolation PASSED)**
  - `npm --prefix venture/product run test -- --project workers test/plugin/plugin-and-directories.workers.test.ts`: **PASS (`4 / 4` — `PLUGIN-01` unpaid company blocked with `/billing/pay` URL-mode elicitation across `/start-close` + all 7 other mutating MCP tools and 0 writes persisted; `PLUGIN-02` paid company succeeds on `/close-status`, `/open-questions`, `/start-close`, and `record_expense`; `PLUGIN-03` synthetic `dir-reviewer-demo` tenant isolation; `PLUGIN-04` owner `connector_access_policies` approval, OAuth connect, skill `v1 → v2` update propagation, and instant revocation)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Co-Founder Audit of `venture/docs/distribution.md` Accepted (`Who Decided: Co-founder's suggestion I accepted / Me`):** All 5 tightenings adopted into `venture/docs/distribution.md`, `venture/docs/decision-log.md`, and Phase 2 deliverables: (1) exact byte-parity drift guard between bundled `venture/plugin/skills/ledger-desk-monthly-close-method/SKILL.md` and `renderSharedMonthlyCloseSkillMarkdown()` (`build.lock.json` `KSOR_BUILD_ID` + active 17 Slice A rules) with KSoR rebuild → `0.1.x` bump policy; (2) explicit separation of Server-Side updates (immediate, zero reinstall via `/mcp` + SEP-2640 digest) vs. Client-Packaged plugin updates (`/plugin` or `git pull` + `claude --plugin-dir`); (3) honest Pure-Metered framing (`PKR 0` base, `PKR 3,500–5,000` per ACCA-approved close via `/billing/pay`, unpaid/overdue writes blocked); (4) OpenAI listing rejection guardrails (brand strictly **"Ledger Desk"**, non-beta copy, off-platform B2B accounting-service billing, `/.well-known/openai-apps-challenge` pre-submission gate); and (5) automated CI check across all 13 `MCP_EXPOSED_TOOL_DEFINITIONS` for explicit boolean `readOnlyHint`/`destructiveHint` annotations and zero prompt-injection steering + Cloudflare WAF egress `<10s` probe checklist item.

---

## Phase 2 Implementation — Plugin, Directory Packages, Customer Setup & CI (`2026-12-29`, `$0.00`)

- **Versioned Claude Plugin (`venture/plugin/`, `v0.1.0`):** Created `.claude-plugin/plugin.json` (`name: "ledger-desk"`, `version: "0.1.0"`), `CHANGELOG.md`, `README.md`, `.mcp.json` (`${LEDGER_DESK_MCP_URL:-https://ledger-desk-prod.workers.dev/mcp}`, OAuth 2.1 + PKCE, zero embedded secrets), 3 slash commands (`commands/close-status.md`, `commands/open-questions.md`, `commands/start-close.md`), and bundled shared skill `skills/ledger-desk-monthly-close-method/SKILL.md` verified byte-identical to `renderSharedMonthlyCloseSkillMarkdown()`. Zero executable code, zero DB URLs, zero secrets, zero per-company playbooks, and zero internal founder skills (`DIST-CONTRACT-01`).
- **Claude Connectors Directory Package (`venture/docs/listing/claude/`):** Created `listing.md` (honest Pure-Metered copy + synthetic screenshot plan), `privacy-and-data-use.md` (aligned with Step 33 `subprocessors.md`, naming Google Gemini Paid Tier + optional Anthropic + Cloudflare + Neon + Stripe + Meta), `reviewer-test-guide.md` (`dir-reviewer-demo`, `@synth.ledgerdesk.test`), and `rules-checklist.md` (dated `2026-12-29`, marking deploy-freeze HTTPS/WAF/portal items honestly).
- **ChatGPT Apps Directory Package (`venture/docs/listing/chatgpt/`):** Created `listing.md` (brand name strictly **"Ledger Desk"**, `64×64` icon spec, non-beta B2B off-platform billing copy, screenshot + video plan), `privacy-and-data-use.md` (aligned with Step 33 `subprocessors.md` & `terms.md`, clarifying OpenAI is customer's chosen host and NOT a subprocessor for the self-hosted privacy filter), `reviewer-test-guide.md` (MFA-free `dir-reviewer-demo`, **5 positive + 3 negative** cases), and `rules-checklist.md` (dated `2026-12-29`, marking verified org identity, locked HTTPS origin, `/.well-known/openai-apps-challenge`, and video/portal upload honestly under deploy freeze).
- **Customer Setup & Synthetic Walk-Through (`venture/docs/customer-setup.md`):** Documented host install routes (plugin, direct URL, directories), two-layer admin approval (`connector_access_policies` via `PUT /api/v1/settings/connector-access`), member OAuth connect, server vs. client updates, and recorded the end-to-end synthetic walk-through (including fixing the first-run `start_close.batch` and `show_dashboard.parts` command parameter gap and re-verifying green).
- **CI Integration ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):** Wired `test/plugin/plugin-and-directories.workers.test.ts` and `test/contract/step40-plugin-distribution.contract.test.ts` into blocking CI alongside Audit Items 1, 4, and 5 assertions.

---

## Verified Phase 2 Test Scoreboard (`2026-12-29`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)** |
| `npm --prefix venture/product run test -- --project contract test/contract/step40-plugin-distribution.contract.test.ts` | **PASS (`4 / 4` — `DIST-CONTRACT-01`..`04`, incl. byte-parity skill drift guard, all 13 tools annotation/steering audit & live Neon `dev` Forced-RLS reviewer isolation)** |
| `npm --prefix venture/product run test -- --project workers test/plugin/plugin-and-directories.workers.test.ts` | **PASS (`4 / 4` — `PLUGIN-01`..`04`, unpaid blocked on `/start-close` + all 7 mutating tools → `/billing/pay`, paid succeeds, `dir-reviewer-demo` isolated, admin approval + `v1 → v2` skill update + revocation)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`19 / 19` files, `90 / 90` tests, `0` skipped)** |
| `npm --prefix venture/product run test -- --project workers --no-file-parallelism` *(solo Workers run)* | **PASS (`26 / 26` files, `167 / 167` tests, `0` skipped)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20` across all 13 exposed tools)** |
| `npm --prefix venture/product run eval:intents` | **PASS (`20 / 20` `100.0%`, no-screen `3 / 3` `100%`)** |
| `npm --prefix venture/product run eval:connector` | **PASS (`44 / 44` connector + `20 / 20` intents = `64 / 64` `100.0%`)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |
| `git ls-files venture/product/.dev.vars` | **PASS (empty — confirmed untracked)** |

---

## Phase 3: Skeptical-Customer & Directory-Reviewer Co-Founder Challenge (`2026-12-29`, 3 / 3 Cleared)

Challenged both directory listings, plugin copy, and `venture/docs/customer-setup.md` across 3 escalating rounds, applying targeted doc/plugin hardenings with zero `src/` edits (logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md), `Who Decided: Me`):

1. **Q1 (Cold-Start Dead End, ACCA Ownership & Jargon) → Option B:** Added plain-English **"Your First 5 Minutes"** walkthrough to both `listing.md` files and `venture/plugin/README.md`, clarified WhatsApp/web statement handover in `venture/plugin/commands/start-close.md`, stated explicitly that **Ledger Desk includes the NDA-bound ACCA reviewer inside the `PKR 3,500–5,000` accepted-close fee** (while accounting practices bring their own on Practice Wholesale), and translated *"Suspense"* / *"KSoR"* / *"DSoR"* into plain shop-owner words. *(Parked Option C's read-only sample workspace button as a post-freeze candidate.)*
2. **Q2 (Raw HTTP JSON Admin Wall & `403` Lockout Friction) → Option B:** Restructured [`venture/docs/customer-setup.md`](../venture/docs/customer-setup.md) into **Track 1 (Shop Owner & Accounting Partner — Zero Terminal / Zero JSON)** leading with Directory/Direct URL install, concierge **Assisted Owner Approval**, a prominent **"If a Teammate Sees `Access Denied (403)`"** troubleshooting callout, and zero-reinstall Server Updates, followed by **Track 2 (Technical Admin, Claude Code Plugin & Local Dev)** keeping `claude plugin validate`, `claude --plugin-dir`, `LEDGER_DESK_MCP_URL`, and `GET`/`PUT /api/v1/settings/connector-access`. *(Parked Option C's live HTML Owner Settings toggle page for post-freeze.)*
3. **Q3 (Karachi Shop-Owner Trust Fears & Draft-Banner Auto-Rejection Trap) → Option B:** Rebuilt both `privacy-and-data-use.md` files (plus a 3-bullet **Trust Summary** box in both `listing.md` files) to lead with publishable plain-English commitments — never shared with FBR/competitors/other shops (database-level Forced RLS walls), full book ownership with read access and 90-day exports even when paused/canceled, zero AI model training on Paid-Tier Google Gemini & optional Anthropic, and honest non-SOC-2 / measured privacy-filter limits — while isolating legal-review, vendor DPA, and public-URL blockers inside a clearly labeled bottom **Internal Pre-Submission Release Gate (Do Not Paste Into Portal)** box mirrored in both `rules-checklist.md` files. *(Parked Option C's standalone `trust-one-pager.md` for post-freeze collateral.)*

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-29` — End-of-Step Audit Post-Phase-3 Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step40-plugin-distribution.contract.test.ts`: **PASS (`4 / 4` — `DIST-CONTRACT-01`..`04`, incl. byte-identical plugin skill drift guard against `renderSharedMonthlyCloseSkillMarkdown()`, brand/annotation/steering audit on all 13 MCP tools, and live Neon `dev` Forced-RLS reviewer isolation)**
  - `npm --prefix venture/product run test -- --project workers test/plugin/plugin-and-directories.workers.test.ts`: **PASS (`4 / 4` — `PLUGIN-01`..`04`, unpaid blocked on `/start-close` + all 7 mutating MCP tools with `/billing/pay` URL elicitation and 0 writes persisted; paid succeeds; `dir-reviewer-demo` isolated; admin approval + `v1 → v2` skill update + instant revocation)**
  - Full Phase 2 regression baseline (zero `src/` or migration edits since): Neon `dev` contract suite **`19 / 19` files (`90 / 90` tests, `0` skipped)**; solo Workers suite **`26 / 26` files (`167 / 167` tests, `0` skipped)**; `eval:mcp-tools` **`20 / 20`**; `eval:intents` **`20 / 20` (`100%`)**; `eval:connector` **`64 / 64` (`100%`)**; `npm audit --omit=dev` **`0` vulnerabilities**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `26` files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Four-Deliverable Separation, Versioned Plugin & Drift Control — `9.8 / 10`:** [`venture/docs/distribution.md`](../venture/docs/distribution.md) cleanly separates all four host-specific deliverables (Claude plugin, Claude Connectors Directory, ChatGPT Apps Directory, Direct URL install), explicitly rejects one-size-fits-all packaging, articulates PPP channel independence, and splits Server-Side vs. Client-Packaged updates. [`venture/plugin/`](../venture/plugin/) packages `v0.1.0` (`.claude-plugin/plugin.json`, `CHANGELOG.md`, `README.md`, env-overridable `.mcp.json`, `/close-status`, `/open-questions`, `/start-close`) and pins `skills/ledger-desk-monthly-close-method/SKILL.md` byte-for-byte to `renderSharedMonthlyCloseSkillMarkdown()` (`build.lock.json`, 17 active Slice A rules, Out-of-MVP-Scope Guard), with static CI proof of zero executable code, zero secrets, and zero internal skills. *(Gap `-0.2`: Live `claude plugin validate` / `claude --plugin-dir` execution against live staging awaits deploy-freeze lift.)*
  2. **Free Door / Paid Work Enforcement, Reviewer Tenant Isolation & Customer Walk-Through — `9.9 / 10`:** Step 37's `enforceTenantPaidAccess` remains completely unchanged on `/mcp` (zero `src/` changes) and is proven end to end in `PLUGIN-01` & `PLUGIN-02` across `/start-close` and all 7 other mutating MCP tools (zero DB writes on `unpaid`, `/billing/pay` URL-mode elicitation + plain-text fallback). Synthetic directory-reviewer workspace `dir-reviewer-demo` is proven strictly isolated across both Workers `/mcp` (`PLUGIN-03`, incl. cross-company URIs and spoofed `x-org-id`) and live Neon `dev` Forced RLS (`DIST-CONTRACT-04`). [`venture/docs/customer-setup.md`](../venture/docs/customer-setup.md) delivers a Two-Track runbook (non-technical Track 1 + technical Track 2), captures a real first-run walk-through schema gap (`start_close.batch` and `show_dashboard.parts`) fixed in plugin commands and re-verified green, and proves owner `connector_access_policies` approval, `v1 → v2` skill update delivery, and instant revocation (`PLUGIN-04`). *(Gap `-0.1`: Real-world customer walk-through on live hosted Claude/ChatGPT awaits freeze lift.)*
  3. **Directory Listing Quality, Buyer Trust Copy & Privacy Alignment — `9.6 / 10`:** Both [`venture/docs/listing/claude/`](../venture/docs/listing/claude/) and [`venture/docs/listing/chatgpt/`](../venture/docs/listing/chatgpt/) are complete, dated (`2026-12-29`), aligned with reconciled Step 33 [`subprocessors.md`](../venture/docs/security/subprocessors.md) (explicitly naming Google Gemini Paid Tier + optional Anthropic as model processors and Stripe active in architecture), lead with plain-English First 5 Minutes, included ACCA ownership, and publishable Trust commitments, isolate internal legal/DPA/URL blockers inside an explicit *Do Not Paste Into Portal* footer, and enforce all 13 tools' `readOnlyHint`/`destructiveHint` + zero-steering audit in CI (`DIST-CONTRACT-02`). *(Gap `-0.4`: Live outward submissions to `claude.ai/directory/manage` and `platform.openai.com/apps-manage`, live screenshots/video, and founder solo closeout entries remain pending.)*
- **Still Open / Pending Founder Solo Closeout:**
  1. Founder solo entries below: **What I Would Do Differently**, **Practice Questions** (`?/10` + missed domains answered solo before opening `<details>` in `step-40-plugins-and-the-directories/README.md`), and 3-line **Reflection**.
  2. Founder Git actions: cut feature branch `step-40-plugins-and-the-directories`, inspect full diff, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, push, open PR into protected `main`, confirm hosted **Ledger Desk CI** (including `step40-plugin-distribution.contract.test.ts` and `plugin-and-directories.workers.test.ts`) turns green, merge PR, and tag/push `step-40-done`.
  3. Honest pending live gates (`SUBMITTING.md` §4): live Claude & ChatGPT directory submissions, live staging plugin testing, host screenshots & walkthrough video, plus carried-forward Step 24–39 live/external gates.

---

## What I Would Do Differently

- Next time I would write the buyer-facing listing copy, "Your First 5 Minutes" walkthrough, and non-technical Owner Track in `customer-setup.md` *before* drafting technical specs—keeping internal jargon (`Suspense`, `KSoR`, `DSoR`) out of directory copy and separating publishable trust commitments from internal pre-launch gates from day one. I would also pair the server-side `connector_access_policies` API with a simple owner HTML toggle UI as soon as the deploy freeze lifts so shop owners never need concierge JSON updates.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-40-plugins-and-the-directories/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** Separating our four distribution channels (Claude plugin, Claude Connectors Directory, ChatGPT Apps Directory, and Direct URL) while keeping all paid checks, Forced-RLS tenant isolation, and active Slice A skill parity strictly server-side lets us ship cleanly across hosts without duplicating logic or risking offline bypasses.
- **Hard:** Catching the cold-start friction in our directory copy and the risk of pasting an internal "Pre-Launch Draft" banner into live review portals—solved by shifting to plain-English trust commitments at the top, isolating internal release gates at the bottom, and restructuring `customer-setup.md` into Owner vs. Technical tracks.
- **Next on my own:** Cut feature branch `step-40-plugins-and-the-directories`, inspect the diff, run `privacy-check.mjs` on staged files, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-40-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `cdb20b0`, `step-39-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-40-plugins-and-the-directories/NOTES.md` *(merged via PR #13 at `0167815`, folded into Step 41 branch)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic data & fixtures; `privacy-check --working-tree` clean)*
- [x] `venture/docs/distribution.md` separates the four deliverables (plugin, Claude connector listing, ChatGPT app submission, direct installation by URL), each with its host's rules
- [x] `venture/plugin/` packages your skills, commands and connector, with a version and a changelog *(`v0.1.0`, `CHANGELOG.md`, active Slice A shared skill byte-synced with `build.lock.json`, `/close-status`, `/open-questions`, `/start-close`, `.mcp.json` OAuth — proven in `DIST-CONTRACT-01`)*
- [x] The paid check stays on your server, with a test that an unpaid company gets no paid work *(Step 37 `enforceTenantPaidAccess` unchanged on `/mcp`; proven across `/start-close` + all 7 mutating tools in `PLUGIN-01` & `PLUGIN-02` plus static zero-executable free-door check in `DIST-CONTRACT-01`)*
- [x] A listing package for each directory, with its rules checked and dated *(`venture/docs/listing/claude/` and `venture/docs/listing/chatgpt/` dated `2026-12-29`, aligned with Step 33 `subprocessors.md`, proven in `DIST-CONTRACT-02`)*
- [x] `customer-setup.md` walked through with one customer or a made-up company *(walked through locally on `2026-12-29` with synthetic `Synthetic Plugin Shop SETUP`, first-run schema gap fixed & re-verified in `PLUGIN-04` & `DIST-CONTRACT-03`)*
- [ ] Submitted to the directories your customers use, with dates in `NOTES.md`; or, if your customers use neither Claude nor ChatGPT, the plugin built and tested and the reason for skipping the submission in `NOTES.md` *(live submissions honestly `[ ] pending` under Step 15 deploy freeze — both directories require a live public HTTPS `/mcp` endpoint)*
- [x] Tenant isolation: the reviewers' test account is a made-up company, and it can't see any real customer's data *(`dir-reviewer-demo` proven isolated across live Neon `dev` Forced RLS in `DIST-CONTRACT-04` and Workers `/mcp` + spoofed headers in `PLUGIN-03`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3 summary, Gilsdorf Round 1 `9.8 / 9.9 / 9.6` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Founder Decisions 1–4 + Phase 1 Audit Tightenings 1–5 + Phase 3 Q1–Q3 Option B hardenings logged `2026-12-29`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-40-done` and pushed *(verified at `0167815` on `main`, folded into Step 41 branch)*
