# Step 49: The Financial Model — Notes

**Done when:** Step 49 is done when `venture/product/reports/financial-model.ts` (12-month slow/expected/fast cash model, 3 earning routes, 37.6 fleet price, 37.7 build-vs-rent crossover with maintenance hours, and 3-round cap-table dilution engine), one-shot runner (`npm run report:financial-model`), and `venture/docs/finance/{fleet-and-price,plan,raising,reference-worker}.md` are complete and verified by failing-first Vitest contract tests at `$0.00`, wired into CI with `privacy-check` clean and Prompt 6 investor challenge logged — keeping live cleared revenue, live paid deployments, formal legal/tax advice, and live fundraising honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2027-01-01`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real personal bank details / real company names / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 49 commits land on feature branch `step-49-the-financial-model` and merge via PR once hosted CI is green.
- **Verified Pre-Step Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main` *(founder creates/switches to `step-49-the-financial-model` before committing Phase 1)*
  - `git log -1 --oneline`: `f4b0e58 Merge pull request #22 from abdullahN111/step-48-build-go-to-market`
  - `git describe --tags --abbrev=0`: `step-48-done` confirmed directly on `f4b0e58`
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into Step 49's Feature Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-48-build-go-to-market/NOTES.md`](../step-48-build-go-to-market/NOTES.md) citing `PR #22 / f4b0e58 / step-48-done`, while keeping carried-forward Step 24–48 live/external gates honestly `[ ]` pending.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 49 live cleared revenue, live paid deployments, formal legal/tax adviser sign-off on incorporation/SECP/FBR/PSEB/term-sheet instruments, and any live fundraising — **`[ ] pending`** under `$0.00` deploy & live-spend freeze.
  - Carried forward: Step 24–48 live/external gates remain honestly **`[ ] pending`**.

---

## Prompt 5 Solo Founder Pre-Calculation Raising & Dilution Note (Written BEFORE Dilution Math)

- **Default Funding Stance:** **Bootstrap** (funded by Services + `Practice Wholesale` contribution, revisiting outside capital only on explicit numeric triggers).
- **Milestone Outside Money Would Buy (and By When):** Raise outside capital **ONLY** for the **Stage 2 milestone** — UAE/UK QuickBooks Online + VAT/accrual KSoR expansion, hired backup ACCA reviewers (eliminating the single-reviewer bottleneck), and formal legal / vendor-DPA / SOC-2 readiness — within **`18` months post-freeze** once Pakistan proof clears.
- **Maximum Acceptable Round 1 Dilution (Founder Expectation Before Math):** **`~15%–20%`** maximum ownership given up in Round 1.
- **Cap Table Starting Point (`measured` today per [`founders.md`](../venture/docs/founders.md)):** **`100%` solo founder**; advisory Domain Reviewer holds **`0%` equity** today.
- **Assumed Rounds to Model (`assumed` planning inputs — verified against this note in Phase 2 `raising.md`):**
  - **Round 1 (Pre-Seed):** `$1.5M` pre-money valuation, `$250k` raise, `10%` pre-money option pool.
  - **Round 2 (Seed):** `$6M` pre-money valuation, `$1M` raise.
  - **Round 3 (Series A):** `$20M` pre-money valuation, `$4M` raise.
  - *(No legal or tax advice; nothing signed in Step 49; a qualified lawyer and tax adviser must check any real instrument, option pool, or cross-border entity structure.)*

---

## Locked Founder Decisions (`2027-01-01`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder investor challenge or any `reports/financial-model.ts` edits:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Starting Cash & Monthly Fixed Costs *(All `assumed`, Zero Real Bank Data)*** | Month 0 starting reserve **`PKR 250,000`**; founder cash draw **`PKR 0`** Months 1–6 then **`PKR 40,000/mo`** Months 7–12 strictly once operating contribution covers non-draw fixed costs + draw (tracking **`PKR 1,500/hr`** solo opportunity cost separately as a non-cash memo); fixed platform floor anchored on Step 36 Paid-Pilot **`$26/mo` (`PKR 7,176/mo`**: CF Workers Paid `$5` + Neon Launch `$19` + Domain/Email `$2`) + **`PKR 15,000/mo`** assumed compliance/tools/FX/SECP-tax-adviser allowance + **`PKR 25,000/mo`** Backup ACCA retainer reserve starting Month 4 (or earlier once active closes `>= 10/mo`). |
| **2** | **Three Scenarios & Three Earning Routes *(Months 1–12 Post-Freeze, Starting at Honest `0` Cleared Shops)*** | Keep Segment C (UAE/UK QBO) at **`0`** in `slow` and `expected`, appearing only in `fast` Months 9–12 gated on Step 41 clearing (`1`–`3` pilot SMEs at `~PKR 55,000/mo` assumed PPP tier). Routes: **(a) Services** (per-result closes: `Starter` `PKR 3,500` / `Growth` `PKR 5,000` / `Practice Wholesale` `PKR 1,750` + `PKR 1,500` Paid Diagnostic Credit from Shop #3+) active Month 1+; **(b) Recurring revenue** (monthly practice-platform seat/block commitments) starting Month 4 in `expected`/`fast` and Month 7 in `slow`; **(c) Training & enablement** (fixed-fee ACCA practice workflow onboarding workshops) `PKR 0` in `slow` and modest fixed-fee workshops starting Month 7 in `expected`/`fast` once `>= 3` live practice deployments exist. |
| **3** | **Build vs. Rent (`37.7`)** | Keep **Build** (Cloudflare Workers + Pi Durable + Neon core) against **Rent** (Claude Managed Agents / hosted runtime) using [`venture/docs/foundation-memo.md`](../venture/docs/foundation-memo.md) rates, explicitly including solo-founder maintenance hours (**`6 hrs/mo @ PKR 1,500/hr` = `PKR 9,000/mo` `assumed`**) so the crossover volume is honest rather than ignoring upkeep. |
| **4** | **Main Decision — Funding Stance & Cap-Table Assumptions *(Founder Call First)*** | Default to **Bootstrap** (Services + `Practice Wholesale` contribution, revisiting only on explicit triggers); Prompt 5 pre-math note locked above (`Stage 2` UAE/UK QBO/VAT + backup ACCAs + legal/SOC-2 milestone within `18` months, max acceptable Round 1 dilution `~15%–20%`, 3-round model: Pre-Seed `$1.5M / $250k / 10% pre-money pool`, Seed `$6M / $1M`, Series A `$20M / $4M`; `100%` solo founder today, advisory Domain Reviewer `0%` equity). |
| **5** | **Branch & 3-Phase Plan** | Feature branch `step-49-the-financial-model` (zero new SQL migrations — `019` remains latest): Phase 1 = Step 48 housekeeping + decision log + `NOTES.md` + failing-first Vitest contract tests (zero `reports/financial-model.ts` edits, zero migrations, zero `package.json` edits); Phase 2 = `reports/financial-model.ts` + `npm run report:financial-model` + 4 `venture/docs/finance/*.md` docs + CI; Phase 3 = Prompt 6 investor challenge + Dr. Gilsdorf audit + founder solo closeout. |

---

## Phase 1 Summary — Housekeeping, Decision Log, `NOTES.md` & Failing-First Contract Tests (`2027-01-01`, Zero `reports/financial-model.ts` Edits, Zero Migrations, Zero `package.json` Edits)

- Folded Step 48's final 2 `[x]` commit/tag boxes into [`step-48-build-go-to-market/NOTES.md`](../step-48-build-go-to-market/NOTES.md) (`PR #22` / `f4b0e58` / `step-48-done`), keeping carried-forward Step 24–48 live/external gates honestly `[ ]` pending.
- Logged all 5 Step 49 Locked Founder Decisions (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before any financial-model implementation or Prompt 6 investor challenge.
- Recorded the founder's Prompt 5 pre-calculation raising & dilution note above before running cap-table math in Phase 2.
- Wrote failing-first Vitest contract suite [`venture/product/test/contract/step49-financial-model.contract.test.ts`](../venture/product/test/contract/step49-financial-model.contract.test.ts) (`FIN-CONTRACT-01..07`) covering:
  - `FIN-CONTRACT-01`: All 4 `venture/docs/finance/{fleet-and-price,plan,raising,reference-worker}.md` docs present, zero PII, labelled assumptions, honest freeze disclosure, and legal/tax adviser boundary.
  - `FIN-CONTRACT-02`: 12-month `slow` / `expected` / `fast` cash & runway engine, 3 earning routes, Segment C lock, conditional Month 7+ founder draw (`PKR 40,000/mo`) + separate `PKR 1,500/hr` opportunity-cost memo, Backup ACCA `PKR 25,000/mo` reserve trigger (Month 4 or `>= 10` closes), and break-even math.
  - `FIN-CONTRACT-03`: 37.6 fleet pricing and fixed-cost spreading across Ledger Desk's worker fleet with `50%` & `70%` target-margin floors.
  - `FIN-CONTRACT-04`: 37.7 Build-vs-Rent comparison including `6 hrs/mo @ PKR 1,500/hr` solo maintenance hours and crossover calculation.
  - `FIN-CONTRACT-05`: 3-round cap-table dilution engine (Pre-Seed `$1.5M / $250k / 10%` pre-money pool → Seed `$6M / $1M` → Series A `$20M / $4M`), ownership conservation (`100.00%`), and `NOTES.md` `15%–20%` max-dilution disagreement detection.
  - `FIN-CONTRACT-06`: Zero new SQL migrations (`019_step47_enterprise_sso_and_sandbox.sql` remains latest) and `reports/financial-model.ts` presence.
  - `FIN-CONTRACT-07`: One-shot runner (`report:financial-model` + `scripts/run-financial-model-report.mjs`) and blocking CI wiring in `.github/workflows/ci.yml`.
- **Verified Phase 1 Checks (`2027-01-01`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step49-financial-model.contract.test.ts`: **RED PROOF CONFIRMED (`7 failed (7)` — `FIN-CONTRACT-01` missing Phase 2 `venture/docs/finance/*.md`; `FIN-CONTRACT-02..06` missing `reports/financial-model.ts`; `FIN-CONTRACT-07` missing `scripts/run-financial-model-report.mjs`, `report:financial-model` script & CI wiring)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings across `4` scanned files)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `git status -sb`: **PASS (`0` `reports/financial-model.ts` edits, `0` `src/` edits, `0` academy-owned edits, `0` `package.json` edits, `0` SQL migrations created/run)**

---

## Phase 2 Summary — Pending Founder Approval

*(Pending Phase 2 implementation.)*

---

## Phase 3 Summary — Prompt 6 Investor Challenge & Dr. Gilsdorf Review

*(Pending Phase 3.)*

---

## What I Would Do Differently

*(Founder solo closeout entry pending Phase 3.)*

---

## Practice Questions (Unassisted)

- **Score:** *Pending — founder answers all 10 questions in `step-49-the-financial-model/README.md` solo before opening `<details>`.*
- **Domains of misses:** *Pending.*

---

## Reflection

- **Learned:** *Pending founder solo reflection.*
- **Hard:** *Pending founder solo reflection.*
- **Next on my own:** *Pending founder solo reflection.*

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `f4b0e58`, `step-48-done` tagged)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-49-the-financial-model/NOTES.md`
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic/assumed planning inputs; `privacy-check --working-tree` clean)*
- [ ] A tested twelve-month model with break-even and runway, every assumption labelled
- [ ] `fleet-and-price.md` with build or rent decided by your numbers
- [ ] `plan.md` with three scenarios, the three earning routes and their timing, and the bootstrapping or raising decision
- [ ] `raising.md` with the milestone money would buy, cap tables before and after one round and two more, and the signs you shouldn't raise, from labelled assumptions
- [ ] `reference-worker.md` states the reference worker's limits plainly
- [ ] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [ ] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Step 49 Locked Founder Decisions 1–5 logged `2027-01-01`, `Who Decided: Me`)*
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-49-done` and pushed
