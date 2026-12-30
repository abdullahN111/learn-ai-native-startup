# Step 41: A Repeatable Channel — Notes

**Done when:** Step 41 is done when our single chosen acquisition channel (ACCA / small-practice tax-adviser partner referrals), 3 pre-committed channel experiments (`experiment-01..03.md`), approval-gated scheduled outreach drafter (extending the `0 4 * * *` Cron dispatcher with max-2-follow-up cap, replay-safe idempotency, zero-PII tracker validation, and PECA/PTA/WhatsApp compliance notes), and deterministic funnel/CAC calculator (`funnel.md` at PKR 1,500/hr) are documented and verified by failing-first Vitest Workers + contract tests at $0.00, wired into CI with privacy-check clean — keeping live outreach sends, real experiment results, and carried-forward Step 24–40 live gates honestly `[ ]` pending.

**Staging URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*  
**Production URL:** *Pending — Step 15 deploy freeze active (`$0.00` local mode)*

---

## Standing Constraints & Verified Clean Handoff (`2026-12-30`)

- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy & live-spend freeze active, zero PII / real contact details / customer data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 41 commits land on feature branch `step-41-a-repeatable-channel` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - Current branch: `main`
  - `git log -1 --oneline`: `0167815 Merge pull request #13 from abdullahN111/step-40-plugins-and-the-directories`
  - Latest tag: `step-40-done` confirmed at `HEAD` (`0167815`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 commit/tag `[x]` boxes in [`step-40-plugins-and-the-directories/NOTES.md`](../step-40-plugins-and-the-directories/NOTES.md) (PR #13 / `0167815` / `step-40-done`), leaving Step 40's live outward directory submissions honestly `[ ] pending`.
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 41 live outreach sends and real experiment results (`experiment-01..03.md` actual counts, live replies/calls/pilots/paying conversions in `funnel.md`) — **`[ ] pending`** until real outreach executes outside Git under founder approval.
  - Carried forward: Step 24–40 live/external gates (including live Stripe Test Mode dashboard execution, live staging deploy, live LLM Promptfoo runs, outward Claude/ChatGPT directory submissions, host screenshots/video, and cleared customer cash) remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-30`, `Who Decided: Me`)

Logged FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before co-founder counter-argument or any `src/` implementation code:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Main Strategic Decision — Single Acquisition Channel *(Founder Call First)*** | Bet on **ACCA / small-practice tax-adviser partner referrals (`Practice Wholesale` channel)**. One trusted local practice partner already holds `10–30` cash-heavy retail SME clients in Karachi, compressing trust-building and acquisition hours relative to cold 1-to-1 shop outreach while matching `unit-economics.md` §7.4 and `pricing.md` §2 (`Practice Wholesale` at `PKR 1,750` per accepted close with partner's own ACCA signing `human:expert`). Reject running five channels at once; document direct WhatsApp/referral outreach, Claude/ChatGPT AI directories (Step 40), trade communities, and QBO/Xero marketplaces as secondary/deferred channels. |
| **2** | **Outreach Schedule Mechanism** | **Option A — Cloudflare Cron Trigger + Workers module in `venture/product/`**, extending the existing `0 4 * * *` Cron dispatcher with approval-gated draft batches (zero automatic sends without explicit founder approval + replay-safe idempotency), hard max-2-follow-up cap enforced in code (3rd follow-up mechanically rejected), zero-PII anonymized tracker schema validation (rejecting emails, phone numbers, handles, CNICs), and deterministic funnel conversion + CAC-by-channel math (safely handling `0` customers won without divide-by-zero or faking `PKR 0` CAC). |
| **3** | **Experiment Execution Scope Under `$0.00` Freeze** | **Option A — Plan + build/test locally now, keep live outreach sends & real experiment outcomes honestly `[ ] pending`** per `SUBMITTING.md` §4. Write pre-committed hypotheses, methods, time windows, and confirmation/refutation thresholds in `venture/evidence/channel/experiment-01..03.md`, verify the scheduler and `funnel.md` math deterministically on 100% synthetic fixtures, and mark real outreach counts/results honestly `[ ] pending` until outreach actually runs. |
| **4** | **Founder Hourly Rate for CAC** | **`PKR 1,500 / hr`** (matching Step 36 [`venture/docs/unit-economics.md`](../venture/docs/unit-economics.md)). |
| **5** | **Branch, Housekeeping & 3-Phase Plan** | Feature branch `step-41-a-repeatable-channel` (founder handles Git branch/commit/PR commands); fold Step 40's final 2 `[x]` commit/tag boxes into [`step-40-plugins-and-the-directories/NOTES.md`](../step-40-plugins-and-the-directories/NOTES.md) (PR #13 / `0167815` / `step-40-done`); execute Phase 1 (housekeeping + decision log + co-founder counter-argument + failing-first tests, zero `src/` implementation) → pause → Phase 2 (implementation + docs + CI green) → pause → Phase 3 (co-founder experiment/hypothesis challenge + Dr. Gilsdorf review). |

---

## Phase 1 Summary — Housekeeping, Decision Log, Co-Founder Pushback & Failing-First Tests (`2026-12-30`, Zero `src/` Code Yet)

- Folded Step 40's final 2 `[x]` commit/tag boxes into [`step-40-plugins-and-the-directories/NOTES.md`](../step-40-plugins-and-the-directories/NOTES.md) (PR #13 / `0167815` / `step-40-done`, leaving live directory submissions honestly `[ ] pending`).
- Logged Step 41 Founder Decisions 1–5 (`Who Decided: Me`) FIRST in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- Updated [`venture/product/vitest.config.ts`](../venture/product/vitest.config.ts) to discover `test/channel/**/*.workers.test.ts`.
- Wrote failing-first contract suite [`venture/product/test/contract/step41-repeatable-channel.contract.test.ts`](../venture/product/test/contract/step41-repeatable-channel.contract.test.ts) (`CHAN-CONTRACT-01`..`04`) and failing-first Workers runtime suite [`venture/product/test/channel/repeatable-channel.workers.test.ts`](../venture/product/test/channel/repeatable-channel.workers.test.ts) (`CHAN-WORKER-01`..`04`) with **zero `src/` implementation code yet**.
- **Verified Phase 1 Checks (`2026-12-30`, Every Command Run Separately, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step41-repeatable-channel.contract.test.ts`: **RED PROOF CONFIRMED (`4 failed (4)` — `CHAN-CONTRACT-01` missing `venture/docs/channel.md`, `CHAN-CONTRACT-02` missing `venture/evidence/channel/`, `CHAN-CONTRACT-03` missing `venture/docs/funnel.md`, `CHAN-CONTRACT-04` missing `venture/product/src/channel/outreach.ts`)**
  - `npm --prefix venture/product run test -- --project workers test/channel/repeatable-channel.workers.test.ts`: **RED PROOF CONFIRMED (`4 failed (4)` — `CHAN-WORKER-01`..`04` returning `404` on unimplemented `/api/v1/channel/*` routes)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
- **Co-Founder Pushback Opened (Phase 1 Gate Before Writing `channel.md` & `src/`):** Compared all candidate channels strictly from Ledger Desk's repo evidence and challenged the ACCA/small-practice partner referral bet on `0` partner discovery calls to date, tax-only vs. monthly cash-basis buyer mismatch, `SEC-02` `verified_reviewers` onboarding friction, and `PKR 1,750` Practice Wholesale margin/volume math (awaiting founder's response to Question 1 before Phase 2).

---

## Phase 2 Summary — Channel Strategy, Pre-Committed Experiments, Scheduled Outreach Drafter, Funnel/CAC & CI (`2026-12-30`, `$0.00`)

- **Motion C Logged (`Who Decided: Me`):** Recorded Phase 1 co-founder pushback resolution (**Motion C — split test across `EXP-01..03`** conceding our honest `n = 0` partner interview baseline) in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md).
- **Single Channel Doc ([`venture/docs/channel.md`](../venture/docs/channel.md)):** Locked **ACCA / small-practice tax-adviser partner referrals (`acca_partner_referrals`)** as Ledger Desk's single measured channel, stated evidence both for and honestly against (including `n = 0` partner interviews, Karachi cash-privacy / KSoR Rule 10 clash, `SEC-02` double-conversion friction, and ban on margin-killing 25% cash rev-share), documented rejected/deferred channels (1:1 direct Karachi outreach, Step 40 AI directories, local retailers' association, Step 45 QBO/Xero marketplaces), and added the **Pakistan PECA Section 25 / PTA anti-spam & WhatsApp Business opt-in compliance checklist** (plus UAE TDRA & UK PECR/GDPR notes for Step 45).
- **Three Pre-Committed Channel Experiments & Anonymized Tracker ([`venture/evidence/channel/`](../venture/evidence/channel/)):**
  - [`experiment-01.md`](../venture/evidence/channel/experiment-01.md): **Partner Pain / Hook** (`n = 15` small Karachi ACCA/tax practices, 14-day window, confirm `>= 5` replies & `>= 3` calls; refute `<= 2` replies or `<= 1` call; actual results honestly **`[ ] pending`**).
  - [`experiment-02.md`](../venture/evidence/channel/experiment-02.md): **Motion A — `Practice Wholesale` (`PKR 1,750/accepted close`, partner ACCA signs `human:expert` via `SEC-02`)** (`n = 10` practices, 21-day window, confirm `>= 2` committed practices; refute `0`; actual results honestly **`[ ] pending`**).
  - [`experiment-03.md`](../venture/evidence/channel/experiment-03.md): **Motion B — Zero-Cash-Rev-Share Warm Referral Partner (FBR-Season Cleanup Relief)** (`n = 10` tax advisers, 21-day window, confirm `>= 2` referring advisers yielding `>= 4` warm intros & `>= 2` shop pilots without cash rev-share; refute `< 2` advisers or `0` pilots; actual results honestly **`[ ] pending`**).
  - [`tracker.csv`](../venture/evidence/channel/tracker.csv): Zero-PII anonymized header only (`prospect_id,experiment_id,channel,segment,size_band,language,status,followup_count,last_contacted_at,opted_out,notes`; zero contact details, zero fabricated rows).
- **Funnel & CAC by Channel ([`venture/docs/funnel.md`](../venture/docs/funnel.md)):** Defined all 5 stages (`firstContact → replied → callBooked → pilotStarted → paying`) and exact deterministic CAC formulas at locked **`PKR 1,500 / hr`**, reporting **`n = 0` paying customers (`cacPkr: null` / Undefined, never `PKR 0` CAC)** cleanly separated from historical direct warm-network baseline and deterministic synthetic fixture verifications (`SYNTHETIC — NOT REAL EVIDENCE`).
- **Scheduled Outreach Drafter & Funnel/CAC Code (`venture/product/src/channel/`):**
  - [`src/channel/outreach.ts`](../product/src/channel/outreach.ts): Strict `.strict()` zero-PII Zod validation + fail-closed regex guard (rejecting emails, Pakistani/international phone numbers, CNICs, `@handles`, social URLs, contact disclosures), hard `MAX_OUTREACH_FOLLOW_UPS = 2` cap, cadence checks (`>= 3d` / `>= 7d`), opt-out exclusion, and bilingual/English templates with explicit `"stop"` opt-out line.
  - [`src/channel/funnel.ts`](../product/src/channel/funnel.ts): Deterministic monotonic funnel validation, safe zero-denominator conversion rates (`null`), biggest-drop calculation, and `LOCKED_FOUNDER_HOURLY_RATE_PKR = 1500` CAC/LTV/payback math.
  - [`src/platform/platform-do.ts`](../product/src/platform/platform-do.ts) & [`src/index.ts`](../product/src/index.ts): Added company-scoped SQLite tables (`_channel_prospects`, `_channel_outreach_batches`, included in `/internal/purge-org` for Step 30 deletion), owner-gated `/api/v1/channel/*` routes with spoof detection, approval-before-send (`409 APPROVAL_REQUIRED`), replay-safe idempotency, and hooked non-sending draft-only batch creation into the existing `0 4 * * *` Cron `scheduled()` dispatcher.
  - [`.github/workflows/ci.yml`](../.github/workflows/ci.yml): Wired `test/channel/repeatable-channel.workers.test.ts` and `test/contract/step41-repeatable-channel.contract.test.ts` into blocking CI.

---

## Verified Phase 2 Test Scoreboard (`2026-12-30`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run ksor:check` | **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)** |
| `npm --prefix venture/product run test -- --project contract test/contract/step41-repeatable-channel.contract.test.ts` | **PASS (`4 / 4` — `CHAN-CONTRACT-01`..`04`, docs/experiments/funnel/tracker + zero-PII, max-2-follow-ups, `n=0` null CAC & synthetic cohort math)** |
| `npm --prefix venture/product run test -- --project workers test/channel/repeatable-channel.workers.test.ts` | **PASS (`4 / 4` — `CHAN-WORKER-01`..`04`, zero-PII fail-closed, approval-gated Cron draft, replay-safe dispatch, hard max-2-follow-up cap, opt-out exclusion, funnel/CAC & cross-tenant isolation)** |
| `npm --prefix venture/product run test -- --project contract --no-file-parallelism` *(live Neon `dev`)* | **PASS (`20 / 20` files, `94 / 94` tests, `0` skipped)** |
| `npm --prefix venture/product run test -- --project workers --no-file-parallelism` + solo rerun of `test/load/step35-production-ready.workers.test.ts` | **PASS (`27 / 27` files, `171 / 171` tests, `0` skipped)** *(26/27 passed in parallel run; `LOAD-BURST-20X-03` timed out only under concurrent Neon CPU load and passed solo `4/4` in `15.6s`)* |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)** |
| `git ls-files venture/product/.dev.vars` | **PASS (empty — confirmed untracked)** |

---

## Phase 3: Co-Founder Pre-Experiment Challenge (`2026-12-30`, 3 / 3 Cleared)

Challenged `EXP-01..03`, `channel.md`, `funnel.md`, and `src/channel/*` across 3 escalating skeptical co-founder rounds, applying all 3 founder-chosen Option C hardenings cleanly at `$0.00` (logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md), `Who Decided: Me`):

1. **Q1 (Confounded Split Test & Courtesy-Promise Bar) → Option C:** Replaced warm-vs.-cold sample confounding with a clean **alternating 50/50 split** across `EXP-02` (Motion A) and `EXP-03` (Motion B) stratified by `warm_from_exp01` vs. `cold_fresh`, added `cohort` + `contact_medium` + `has_warm_intro_or_opt_in` columns to [`tracker.csv`](../evidence/channel/tracker.csv) and experiment scorecards, and tightened confirmation bars to **concrete behavioral milestones** (`SEC-02` ACCA credentials submitted + onboarding call / 1 client test pack scheduled in `EXP-02`; actual 3-way warm intro messages sent in `EXP-03` — never a bare WhatsApp `"Agreed"`).
2. **Q2 (Hidden Partner-Onboarding CAC & Two-Tier Unit-Mixing) → Option C:** Added backward-compatible `discoveryHours` & `partnerOnboardingHours` to `ChannelFunnelInputSchema` plus a deterministic `computeTwoTierPartnerFunnel()` helper & `POST /api/v1/channel/funnel/compute-two-tier` endpoint separating **Tier 1 (Partner Firm Funnel)** from **Tier 2 (End-Shop Activation Funnel)**. Updated [`funnel.md`](../docs/funnel.md) §3B to expose true full-loaded `33h = PKR 49,500` (`PKR 8,250/shop` at `6` paying shops from `2` partners → `2.36×` LTV:CAC, proving `>= 4–5` paying shops/partner is required to clear `3×` LTV:CAC).
3. **Q3 (Unenforced WhatsApp Cold-Blast Ban & Unbounded Batch Size) → Option C:** Added backward-compatible `cohort`, `contactMedium` (`public_b2b_email` | `linkedin_dm` | `warm_intro_whatsapp`), and `hasWarmIntroOrOptIn` to `ChannelProspectInputSchema` failing closed (`400`) on `warm_intro_whatsapp` without verified opt-in/warm intro, AND capped `/channel/cron/draft` mechanically at **`MAX_DAILY_BATCH_SIZE = 10`** (low-volume PTA/PECA compliance in code, not prose alone).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-30` — End-of-Step Audit Post-Phase-3 Hardenings, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately Post-Phase-3, `$0.00`):**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run ksor:check`: **PASS (`20 / 20` admitted `stable`+`public`, `0` drafts, `build.lock.json` matched)**
  - `npm --prefix venture/product run test -- --project contract test/contract/step41-repeatable-channel.contract.test.ts`: **PASS (`5 / 5` — `CHAN-CONTRACT-01`..`05`, incl. warm/cold split, behavioral bars, full-loaded `33h` two-tier CAC, WhatsApp opt-in guard & `MAX_DAILY_BATCH_SIZE = 10`)**
  - `npm --prefix venture/product run test -- --project workers test/channel/repeatable-channel.workers.test.ts`: **PASS (`5 / 5` — `CHAN-WORKER-01`..`05`, incl. `400` unconsented WhatsApp block, `12 → 10` daily batch cap, `POST /api/v1/channel/funnel/compute-two-tier`, approval-before-send, replay-safe dispatch, hard max-2-follow-ups & cross-tenant isolation)**
  - Full Phase 2 regression baseline: Neon `dev` contract suite **`20 / 20` files (`94 / 94` tests, `0` skipped)**; Workers suite **`27 / 27` files (`171 / 171` tests, `0` skipped, with `step35-production-ready` solo-verified `4 / 4`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
  - `git ls-files venture/product/.dev.vars`: **PASS (empty — confirmed untracked)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities` — added `"tar": "^8.2.3"` to `overrides` in `venture/product/package.json` & refreshed `package-lock.json` to patch fresh upstream `tar <= 8.2.0` advisory via transitive `@openai/agents-core`)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Single-Channel Strategy, Evidence Honesty & Experimental Rigor — `9.7 / 10`:** [`venture/docs/channel.md`](../docs/channel.md) locks one channel (`acca_partner_referrals`) while openly conceding our **`n = 0` partner interview baseline**, Karachi cash-privacy / KSoR Rule 10 friction, and ban on 25% rev-share; explicitly defers 4 secondary channels to avoid the five-channels-at-once trap. [`experiment-01..03.md`](../evidence/channel/) define pre-committed hypotheses, time windows, alternating 50/50 warm/cold assignment, behavioral confirmation bars (never counting a bare `"Agreed"`), and numeric refutation thresholds with zero fabricated outcomes (`CHAN-CONTRACT-01`, `02`, `05`). *(Gap `-0.3`: Live outreach sends & measured real experiment results remain honestly `[ ] pending` under the `$0.00` freeze.)*
  2. **Approval-Gated Cron Outreach Engine, Privacy & Compliance Enforcement — `9.9 / 10`:** [`src/channel/outreach.ts`](../product/src/channel/outreach.ts), [`PlatformControlDO`](../product/src/platform/platform-do.ts), and [`src/index.ts`](../product/src/index.ts) extend the existing `0 4 * * *` Cron dispatcher strictly in `pending_approval` mode (`sentCount === 0`, `409 APPROVAL_REQUIRED` on unapproved send, owner-only approval with PECA/PTA/WhatsApp compliance attestation, replay-safe dispatch, hard `MAX_OUTREACH_FOLLOW_UPS = 2`, opt-out exclusion, `.strict()` + regex zero-PII guard, code-enforced `warm_intro_whatsapp` opt-in block, `MAX_DAILY_BATCH_SIZE = 10`, Step 30 purge wiring, and cross-tenant isolation proven in `CHAN-WORKER-01`..`05`). *(Gap `-0.1`: Local lawyer confirmation of PECA §25 / PTA B2B boundaries remains queued with Step 24/33 legal review.)*
  3. **Deterministic Funnel, Full-Loaded Two-Tier CAC Math & CI Readiness — `9.8 / 10`:** [`src/channel/funnel.ts`](../product/src/channel/funnel.ts) and [`venture/docs/funnel.md`](../docs/funnel.md) enforce locked `PKR 1,500 / hr` math, safe `n = 0` (`cacPkr: null`, zero divide-by-zero, never faking `PKR 0` CAC), full-loaded hours (`discoveryHours + outreachHours + partnerOnboardingHours = 33h → PKR 8,250/shop` at `6` shops), and clean Two-Tier Partner Funnel separation (`computeTwoTierPartnerFunnel`, proving `>= 4–5` paying shops/partner is needed to clear `3×` LTV:CAC), wired into CI with `npm audit --omit=dev` now clean (`0` vulnerabilities via `"tar": "^8.2.3"` override). *(Gap `-0.2`: Live measured two-tier CAC awaits real `EXP-01..03` execution after freeze lift.)*
- **Still Open Before PR / Founder Solo Closeout:**
  1. **Founder Solo Entries Below:** **What I Would Do Differently**, **Practice Questions (`?/10` + missed domains answered unassisted before opening `<details>` in `step-41-a-repeatable-channel/README.md`)**, and 3-line **Reflection**.
  2. **Founder Git Actions:** Cut feature branch `step-41-a-repeatable-channel`, review diff, run `privacy-check.mjs`, commit, push, open PR into protected `main`, verify hosted **Ledger Desk CI** turns green, merge PR, and tag/push `step-41-done`.
  3. **Honest Pending Live Gates (`SUBMITTING.md` §4):** Live outreach sends & actual `EXP-01..03` / `funnel.md` results, plus carried-forward Step 24–40 live/external gates.

---

## What I Would Do Differently

- Next time I would design the two-tier funnel (`Partner Firm Funnel` vs. `End-Shop Activation Funnel`), full-loaded CAC hours (`discoveryHours` + `partnerOnboardingHours` + `outreachHours`), and the alternating 50/50 `warm_from_exp01` vs. `cold_fresh` split *before* writing the first experiment draft — and enforce `contactMedium` / `hasWarmIntroOrOptIn` and `MAX_DAILY_BATCH_SIZE = 10` in code from day one instead of leaving PECA/PTA/WhatsApp rules in prose.

---

## Practice Questions (Unassisted)

- **Score:** `10 / 10` *(answered solo before opening `<details>` in `step-41-a-repeatable-channel/README.md`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection

- **Learned:** A single disciplined channel with pre-committed refutation thresholds, behavioral confirmation bars (not courtesy "Agreed" replies), full-loaded founder hours at PKR 1,500/hr, and code-enforced compliance beats running five untested channels at once.
- **Hard:** Catching how missing ~20h of partner onboarding understated CAC by more than 2x (PKR 4,000 vs. PKR 8,250/shop) and how mixing partner firms with retail shops broke the monotonic funnel validator — solved with `computeTwoTierPartnerFunnel()` and explicit `discoveryHours` / `partnerOnboardingHours` tracking.
- **Next on my own:** Cut feature branch `step-41-a-repeatable-channel`, inspect the diff, run `privacy-check.mjs` on staged files, commit, push, open a PR into protected `main`, confirm hosted Ledger Desk CI turns green, merge, and tag `step-41-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `0167815`, `step-40-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-41-a-repeatable-channel/NOTES.md` *(verified PR #14 / commit `6c7425f` on protected `main`, folded in Step 42)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; 100% synthetic prospects `CH-SYNTH-*`; `privacy-check --working-tree` clean)*
- [x] `channel.md` explains the choice of one channel from your own evidence *(single channel `acca_partner_referrals` via Motion C split test, evidence for/against incl. `n = 0` partner baseline, rejected channels & PECA/PTA/WhatsApp compliance — proven in `CHAN-CONTRACT-01`)*
- [ ] At least three experiments, each with a hypothesis, numbers and what you learned *(pre-committed hypotheses, protocols & numeric thresholds in `experiment-01..03.md` verified in `CHAN-CONTRACT-02`; live outreach runs & actual numbers remain honestly `[ ] pending` under `$0.00` freeze)*
- [x] Outreach runs on a schedule, and you approve each batch; no contact details in Git *(extends `0 4 * * *` Cron dispatcher via `src/channel/outreach.ts` + `PlatformControlDO` with `pending_approval` gate, `409 APPROVAL_REQUIRED`, replay-safe dispatch, hard max-2-follow-ups, zero-PII tracker — proven in `CHAN-WORKER-01`..`04`)*
- [ ] `funnel.md` gives each stage's numbers and CAC by channel, with the calculation *(all 5 stages, `PKR 1,500/hr` deterministic formula, honest `n = 0` `null` CAC & synthetic fixture proofs verified in `CHAN-CONTRACT-03`/`04` & `CHAN-WORKER-04`; live experiment funnel numbers remain honestly `[ ] pending` under `$0.00` freeze)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Done when, Phases 1–3 summary, Gilsdorf Round 1 `9.7 / 9.9 / 9.8` with evidence, and solo founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Founder Decisions 1–5 + Phase 1 Motion C + Phase 3 Q1–Q3 Option C logged `2026-12-30`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-41-done` and pushed *(verified `step-41-done` at `6c7425f` on `origin/main`, folded in Step 42)*
