# Step 28: Pay Down the Debt — Notes

**Done when:** Step 28 is done when `debt-audit.md` captures concrete 10x-load risks with exact file/line evidence, `debt-plan.md` triages them honestly across 3 sprints with revisit dates for acceptable debt, Sprint 1 fixes pass failing-first tests plus full Workers/contract/cross-tenant suites, blocking GitHub Actions CI runs on every push/PR, approved tacit decisions are added to `venture/product/CLAUDE.md`, and `NOTES.md` logs Dr. Gilsdorf grades, Practice score, and reflection—all at $0.00 cost while keeping Step 24/26/27 live-pilot gates honestly `[ ] pending`.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-25`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze intact, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands).
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - Branch & working tree (`git status -sb`): `## main...origin/main` (clean before Phase 1 docs)
  - Current branch (`git branch --show-current`): `main`
  - `HEAD` (`git rev-parse HEAD`): `507eedeb545fa7360eeb2457ad58c2c668f21dc2` (`507eede` — Step 27 commit)
  - Latest tag: `step-26-done` (`step-27-done` explicitly held per `SUBMITTING.md` §4)
  - Secrets hygiene (`git ls-files venture/product/.dev.vars`): empty (confirmed untracked)
- **Honest Gate Status (`SUBMITTING.md` §4):** Moving ahead with Step 28 local hardening and blocking CI while keeping **`step-27-done`** and the remaining live-pilot / external-review boxes in **Steps 24, 26, and 27** honestly **`[ ] pending`** until `PILOT-01` pays `PKR 3,500` by `2026-12-31`, Trigger 4 clears, and external §4 human security + lawyer reviews clear.

---

## Locked Step 28 Founder Choices (`2026-12-25`)
- **CI Postgres Strategy (Founder-decided):** Use a **free ephemeral `postgres` service container** in GitHub Actions so CI executes real SQL migrations (`001`–`007`+) and the full `contract` Forced-RLS test suite alongside `workers`, `typecheck`, and `eval:mcp-tools` on every push and PR at `$0.00` with zero cloud secrets.

---

## Phase 1: Read-Only Baseline Checks & Code Audit (`2026-12-25`)

### Baseline Measurements (Run Separately at HEAD `507eede`, `$0.00`)
- `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
- `npm --prefix venture/product run eval:mcp-tools`: **PASS (`exit 0`, `20 / 20`, target `>= 18 / 20`, `$0.00`)**
- `npm --prefix venture/product audit --omit=dev`: **PASS (`exit 0`, `found 0 vulnerabilities`)**
- `npm --prefix venture/product test -- --project workers`: **FAIL (`exit 1`, `97 passed | 1 failed` of `98`)** — `test/worker.test.ts:149` (Step 16 deliberate `@openai/agents` mid-run crash failure) exits non-zero; `test/step19-workflows-handoff.test.ts` emits hung `workerd/io/io-context.c++:1593` exceptions; `@openai/agents-core` emits 30+ missing sourcemap warnings.
- `npm --prefix venture/product test -- --project contract`: **FAIL (`exit 1`, `41 passed | 3 skipped | 1 suite failed` of `44`)** — `test/contract/step25-usage-rls.contract.test.ts:80` timed out in `beforeAll` at Vitest's `10000ms` default (`vitest.config.ts` sets `testTimeout: 60_000` without `hookTimeout`), and `pg` emits v9 `sslmode=require` deprecation warnings.

### Audit Output
- Wrote [`venture/product/docs/debt-audit.md`](../venture/product/docs/debt-audit.md) with **22 evidence-backed findings** (`6` Critical, `10` High, `5` Medium, `1` Low) across brittle parts, expensive shortcuts, unsafe migrations (Lesson `19.6`), missing limits & multi-account gaps, drift from `venture/product/CLAUDE.md`, book lessons `33.8`/`34.8`/`35.8`, and test/CI gaps — cross-referencing carried-forward Step 24 items (`SEC-15`, `SEC-18`, `SEC-R06`/`SEC-R08`, and §3.1 dynamic `baseURL`).
- Zero product code or migration edits made in Phase 1; paused for founder critical review of `debt-audit.md`.

### Rejected Audit Findings & Reasons (Founder Critical Review)
- **None rejected outright (`0` of `22`):** Founder reviewed all 22 findings (`DEBT-01`–`DEBT-22`) in [`venture/product/docs/debt-audit.md`](../venture/product/docs/debt-audit.md) and kept every finding for triage, with one explicit **scoping guardrail**: do **not** over-engineer Sprint 1 with big architectural rewrites while Step 27's `2026-12-31` (`PILOT-01` cash + Trigger 4) and `2027-01-15` (`PILOT-02`) commercial cutoffs remain open.
- **Founder's Triage Decision (`Who Decided: Me`, before co-founder challenge):**
  - **Sprint 1 (`fix now` — 5 items):** `DEBT-01`, `DEBT-02`, `DEBT-06`, `DEBT-17` (viewer Suspense leak only), and `DEBT-21` (green `npm test` + blocking GitHub Actions CI with free ephemeral `postgres` service container).
  - **Sprint 2 (`fix in parallel` — 7 items, before scaling past 2–5 shops):** `DEBT-04`, `DEBT-05`, `DEBT-12`, `DEBT-13`, `DEBT-15`, `DEBT-18`, `DEBT-22`.
  - **Acceptable Debt (`11` items with `2027-01-15` / `> 10 shops` revisit dates):** `DEBT-03`, `DEBT-07`, `DEBT-08`, `DEBT-09`, `DEBT-10`, `DEBT-11`, `DEBT-14`, `DEBT-16`, `DEBT-17` (monolith split), `DEBT-19`, `DEBT-20` (`SEC-15`/`SEC-18`/§3.1 dynamic `baseURL`).

---

## Phase 2–6 Log
- **Phase 2 — Triage & 3-Sprint Plan (`venture/product/docs/debt-plan.md`):** Written (`2026-12-25`) strictly matching founder's triage decision (`5` Sprint 1 `fix now`, `7` Sprint 2 `fix in parallel`, `11` dated `acceptable debt` items in Sprint 3 / Acceptable Debt Register).
- **Phase 3 — Sprint 1 Execution (Failing-First Tests → Minimal Fixes, `2026-12-25`, `$0.00`):**
  - Implemented all 5 locked `fix now` items (`DEBT-01`, `DEBT-02`, `DEBT-06`, `DEBT-17` viewer Suspense leak only, `DEBT-21` green `npm test` + blocking `.github/workflows/ci.yml` with free ephemeral `postgres:16` service container).
  - Failing-first proof suite: `venture/product/test/step28-sprint1-debt.workers.test.ts` (4/4 failed before any `src/` edit → 4/4 passed after fixes).

### Sprint 1 Verification Results (Every Command Run Separately, `2026-12-25`, `$0.00`)

| Command | Before Fixes | After Sprint 1 Fixes | Evidence |
| --- | --- | --- | --- |
| `npm --prefix venture/product test -- test/step28-sprint1-debt.workers.test.ts` | **FAIL (`exit 1`)** (`4 / 4` failed) | **PASS (`exit 0`)** (`4 / 4` passed) | Proved `DEBT-01` (`410` vs `200`), `DEBT-02` (missing bank-feed entry), `DEBT-06` (`2026-02-30` vs `2026-02-28` + summary/answer/stop-switch), `DEBT-17` (viewer `cash_wages` Suspense leak) red-before-green |
| `npm --prefix venture/product run typecheck` | PASS (`exit 0`) | **PASS (`exit 0`)** | `0` TypeScript strict-mode errors |
| `npm --prefix venture/product test -- --project workers` | FAIL (`exit 1`, `97/98`) | **PASS (`exit 0`)** | `12 / 12` files, **`102 / 102` tests passed** (includes cross-tenant, security, MCP, screens, long-work, `FC-13`, `worker.test.ts`, Sprint 1) |
| `npm --prefix venture/product test -- --project contract` *(live Neon `dev`)* | FAIL (`exit 1`, `41/44`, `3` skipped) | **PASS (`exit 0`)** | `6 / 6` files, **`44 / 44` tests passed** (`0` skipped, `hookTimeout: 30_000`) |
| `npm --prefix venture/product run eval:mcp-tools` | PASS (`20 / 20`) | **PASS (`exit 0`)** | **`20 / 20`** deterministic MCP tool-selection eval (`target >= 18 / 20`, `$0.00`) |
| `npm --prefix venture/product audit --omit=dev` | PASS (`0` vulns) | **PASS (`exit 0`)** | `found 0 vulnerabilities` |

- **Prompt 5 (Branch Protection & Approved `venture/product/CLAUDE.md` Tacit Decisions, `2026-12-25`):**
  - `.github/workflows/ci.yml` created with free ephemeral `postgres:16` service container; GitHub Ruleset / Branch Protection walkthrough documented for founder click-through after push.
  - Founder approved all **7 tacit architectural decisions** + **2 Sprint 1 helpers** (`endOfMonthIsoDate`, `resolvePgSsl`), codified into `venture/product/CLAUDE.md` §6 and §8.
- **Prompt 6 (Co-Founder Talk-Through on Acceptable Debt & Decision Log, `2026-12-25`):**
  - Co-founder challenged `DEBT-03` (split-brain Face 1 / Face 2 DO SQLite) and `DEBT-07` (single global `AuthDoorDO` 2 MB `_ba_snapshot` JSON row) for having an overly loose `> 10 shops` trigger.
  - Founder accepted the pushback (`Who Decided: Me`) and tightened both triggers in `venture/product/docs/debt-plan.md` and `venture/docs/decision-log.md`:
    - **`DEBT-03`:** Hard **pre-production-deploy blocker** (must unify onto `NativeNeon*` / Hyperdrive before **Shop #1** touches `ledger-desk-prod`).
    - **`DEBT-07`:** Hard **pre-multi-shop-launch blocker** (must move off `_ba_snapshot` before any multi-shop production launch to avoid migrating live OAuth tokens).
- **Prompt 7 — Dr. Gilsdorf End-of-Step Review (Round 1, `2026-12-25`):**
  - **Pass/Fail Automated Checks (All Green Locally at `$0.00`):**
    - `npm run typecheck`: **PASS** (`0` errors)
    - `test/step28-sprint1-debt.workers.test.ts`: **PASS** (`4/4` failing-first red → `4/4` green)
    - `vitest run --project workers`: **PASS** (`12/12` files, `102/102` tests)
    - `vitest run --project contract` *(Neon `dev`)*: **PASS** (`6/6` files, `44/44` tests, `0` skipped)
    - `npm run eval:mcp-tools`: **PASS** (`20/20`, target `>= 18/20`)
    - `npm audit --omit=dev`: **PASS** (`0` vulnerabilities)
  - **Graded Areas (Round 1 — Evidence-Backed):**
    1. **Correctness — `9.5 / 10`:** All 22 findings in `venture/product/docs/debt-audit.md` cite exact files/lines and 10x-load impacts; `debt-plan.md` triages honestly across 3 sprints with dated/triggered Acceptable Debt Register tightened after co-founder pushback; all 5 locked Sprint 1 items (`DEBT-01`, `DEBT-02`, `DEBT-06`, `DEBT-17` viewer Suspense leak, `DEBT-21`) have failing-first tests that proved each bug red before green and passed 100% of Workers (`102/102`), Neon `dev` contract (`44/44`), and MCP eval (`20/20`) checks; all 7 approved tacit decisions + 2 Sprint 1 helpers are codified in `venture/product/CLAUDE.md` §6. *(Gap `-0.5`: GitHub Actions workflow `.github/workflows/ci.yml` has not yet run on GitHub's hosted `ubuntu-latest` + `postgres:16` runner because push is founder-owned.)*
    2. **Safety, Tenant Isolation & Privacy — `9.7 / 10`:** Closed active `DEBT-17` viewer leak on owner-only Suspense entries in `ledger://close-report/{month}`; closed `DEBT-02` hardcoded synthetic owner + silent-drop bug with fail-closed outbox handling; preserved strict `ssl: true` for all remote Postgres hosts in `src/dsor/pg-ssl.ts` (loopback-only `127.0.0.1`/`localhost` + `sslmode=disable` strictly for CI container); verified `cross-tenant.workers.test.ts` and all Forced-RLS contract tests (`44/44`) pass; zero secrets (`.dev.vars` untracked), zero PII, zero real `PILOT-01` data, zero academy-owned file edits, zero Git write commands. *(Gap `-0.3`: `DEBT-03` split-brain DO SQLite and `DEBT-07` `_ba_snapshot` remain open locally under the `$0.00` freeze, now gated as hard pre-prod / pre-multi-shop blockers.)*
    3. **Clarity for a Reader — `9.5 / 10`:** Clean audit/plan separation, concise `venture/product/CLAUDE.md` §6 entries with exact file/line pointers, honest `SUBMITTING.md` §4 status on Step 24/26/27 live-pilot gates, and explicit `decision-log.md` record (`Who Decided: Me`) explaining what changed after co-founder pushback. *(Gap `-0.5`: Founder's solo entries — Practice Questions score, What I Would Do Differently, and 3-line Reflection — are still pending human completion before commit.)*
  - **Hosted GitHub Actions CI & Branch Protection Verified (`2026-12-25`):**
    - Pushed `9ea9ffe` + lockfile/Node-`24.12.0` (`npm 11.6.2`) + `actions/checkout@v6` / `actions/setup-node@v6` CI fix to `origin/main`.
    - **Ledger Desk CI** passed green on GitHub's hosted `ubuntu-latest` runner with ephemeral `postgres:16` (`npm ci`, `typecheck`, `001`–`007` migrations, `contract` Forced-RLS, `workers`, `cross-tenant.workers.test.ts`, `eval:mcp-tools`, `npm audit --omit=dev`).
    - Branch ruleset **`Protect main — Ledger Desk CI`** is now **`Active`** on `main`, requiring `Typecheck, Migrations, Contract RLS, Workers, Cross-Tenant & Eval` before merges.
  - **Still Open (Honest Status per `SUBMITTING.md` §4):**
    1. Tagging and pushing `step-28-done` once this final `NOTES.md` update lands on `main`.
    2. Step 24/26/27 live-pilot and external-review gates remain honestly `[ ] pending` per `SUBMITTING.md` §4 (`2026-12-31` `PILOT-01` cash + Trigger 4 Phase A & `2027-01-15` `PILOT-02`).

---

## What I Would Do Differently
- Next time I would write a blocking CI workflow and decouple intentionally failing baseline tests right when the test harness is created, and treat split-brain DO SQLite / single-snapshot auth limits as pre-deploy blockers from the start rather than tagging them to a shop count.

---

## Practice Questions (Unassisted)
- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** A focused Sprint 1 that fixes real correctness, privacy, and green-CI bugs beats speculative architectural rewrites while commercial pilot cutoffs are still active.
- **Hard:** Tightening `DEBT-03` and `DEBT-07` from a vague `> 10 shops` threshold into hard pre-production / pre-multi-shop blockers after the co-founder pushback.
- **Next on my own:** Push this commit, watch the first GitHub Actions CI run go green on `postgres:16`, enable branch protection on `main`, and tag `step-28-done` (while keeping Step 24/26/27 live-pilot gates honestly `[ ] pending` until `PILOT-01` pays at month-end `2026-12-31`).

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `507eede` before Phase 1)*
- [x] This step's work is committed in `venture/`, with your notes in `step-28-pay-down-the-debt/NOTES.md` *(committed & pushed to `origin/main` starting at `9ea9ffe`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(full diff verified; `.dev.vars` untracked; `0` PII / `0` `PILOT-01` data)*
- [x] `debt-audit.md` has findings with evidence, and `NOTES.md` lists any you rejected and why *(22 evidence-backed findings reviewed; `0` rejected, scoping guardrail logged)*
- [x] `debt-plan.md` triages and sequences the findings, with dates for acceptable debt *(3 sprints; `DEBT-03` tightened to hard pre-prod blocker, `DEBT-07` to hard pre-multi-shop blocker, remaining items dated `2027-01-15` / `> 10 shops`)*
- [x] Sprint 1 done, each fix with a test that failed first *(4/4 failing-first red → 4/4 green; `102/102` workers, `44/44` contract, `20/20` eval, `0` prod vulns)*
- [x] CI runs the tests, the cross-tenant suite and the tool-selection eval, and blocks merges to `main` *(green on GitHub Actions `ubuntu-latest` + Node `24.12.0` + `postgres:16`; ruleset `Protect main — Ledger Desk CI` is `Active`)*
- [x] Tenant isolation: the cross-tenant suite runs in CI on every push and passes *(green on hosted `main` run: `cross-tenant.workers.test.ts` + Forced-RLS `contract` suite)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1: `9.5 / 9.7 / 9.5` logged with evidence + founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(logged `2026-12-25`, `Who Decided: Me`, including post-pushback tightening of `DEBT-03` & `DEBT-07`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-28-done` and pushed *(final founder Git action right after merging this `NOTES.md` update; Step 24/26/27 live-pilot & external-review gates remain honestly `[ ] pending` per `SUBMITTING.md` §4)*
