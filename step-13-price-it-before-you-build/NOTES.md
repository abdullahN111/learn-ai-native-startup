# Step 13: Price It Before You Build — Notes

**Done when:** Done when `step-13-price-it-before-you-build/NOTES.md` has my goal, sensitivity observations, solo practice-question score, and 3-line reflection; `venture/toolkit/cost-model/SPEC.md` is authored and committed before any code; `model.test.ts` and `model.ts` pass green under strict TypeScript; `venture/docs/first-price.md` sets and defends one monthly price per close honestly grounded in our Step 12 findings (with all unquoted numbers clearly labelled); `venture/docs/decision-log.md` records the pricing decision; and the `step-13-done` tag is pushed.

---

## What I Did

- Broke down one signed Ledger Desk Monthly Close Pack (strictly within `venture/docs/review-contract.md`; keeping audited *udhaar* tracking out of Day 1 scope as a potential add-on) into plain deterministic code steps (`150` repeat-rule categorizations, `34` statement/till tie-outs, `1` Close Pack arithmetic/PDF build), five AI model lines (`Claude Haiku 4.5` for 150 receipt extractions, 150 novel categorizations, and 1 messy-PDF fallback; `Claude Sonnet 4.5` for 20 exception triages and 1 handover narrative), variable runtime (`$0.35/shop-month`), and human Domain Reviewer sign-off (`25 min @ PKR 2,000/hr`, both `guessed`).
- Authored and committed `venture/toolkit/cost-model/SPEC.md` before any implementation code (`step-13: add cost-model SPEC.md`).
- Followed TDD strictly: created `venture/toolkit/cost-model/model.test.ts` from `SPEC.md`, verified `npm test` failed first (`Cannot find module './model.js'`), then implemented `model.ts` (strict TypeScript, Zod 4 validation, dated `PRICES` constant as of `2026-12-16` with official Anthropic API prices and `usdToPkr = 276`, and explicit `measured` | `quoted` | `guessed` labels on every numeric input) until `npm run typecheck` (`0` errors) and `npm test` (`4 / 4` tests passed) went green without altering `SPEC.md`.
- Ran the 1-customer monthly economics and half/double sensitivity suite from `model.ts`, wrote `venture/docs/first-price.md` anchored honestly to `INT-01` and `INT-02`'s `PKR 0/month` DIY baseline (plus excluded `INT-00`), stress-tested `PKR 3,500/month` in Step 13.5 buyer negotiation and investor critique, and logged the **Option A** time-boxed Founding Pilot pricing decision + three guardrails in `venture/docs/decision-log.md`.

---

## Sensitivity Observations

- **Direct cost breakdown per Monthly Close Pack (base case = `PKR 1,213.94`):**
  - Human Domain Reviewer (`25 min @ PKR 2,000/hr`, `guessed`): **`PKR 833.33` (`68.6%`)**
  - AI model calls (`$1.029 × 276`, `guessed` tokens/volumes at `measured` `2026-12-16` API rates): **`PKR 284.00` (`23.4%`)**
  - Runtime & infra (`$0.35 × 276`, `guessed`): **`PKR 96.60` (`8.0%`)**
- **Contribution I at `PKR 3,500/month` (`guessed` Founding Pilot price):** **`+PKR 2,286.06/month` (`65.3%` margin)** vs. **`−PKR 1,213.94/month`** at `INT-01`/`INT-02`'s `PKR 0/month` DIY baseline.
- **Line that moves direct cost most:** **`reviewMinutes`** (tied with `reviewerHourlyRatePkr`), with a **`PKR 1,250.00` swing** between `0.5×` (`PKR 797.27` total cost) and `2×` (`PKR 2,047.27` total cost)—nearly **3×** the swing of doubling/halving *all* AI tokens combined (`PKR 426.01`) and **8.6×** the swing of runtime (`PKR 144.90`).
- **Line that moves Contribution I most overall:** **`pricePerClosePkr`** (`PKR 5,250.00` swing between `PKR 1,750` and `PKR 7,000`), directly reflecting our unvalidated Rank 1 willingness-to-pay risk.
- **Key stress-test takeaway (Option A guardrails):** Single-variable doubling of `reviewMinutes` still leaves `+PKR 1,452.73/close`, **but** compound misses (messy partial-diary closes pushing review to `50 min` at `PKR 3,000/hr` or triggering `review-contract.md §4` re-reviews) would crush Contribution I to `PKR 619/close`. Moving to a **flat per-close reviewer fee cap (`≤ PKR 1,000–1,200/close`)** plus **complete business-account intake** keeps Contribution I at **`≥ +PKR 1,919.40/close` (`54.8%`)**.

---

## Dr. Gilsdorf Review Rounds

### Pass-or-Fail Checks (Step 13 Testing Targets & Standing Rails)
- **`SPEC.md` authored & committed before code and kept immutable:** **PASS** — `git diff venture/toolkit/cost-model/SPEC.md` is empty; `model.test.ts` was written first and confirmed failing before `model.ts` existed.
- **Clean build, strict TypeScript & passing tests (including negative Contribution I below cost):** **PASS** — Verified `npm ci && npm run typecheck && npm test` inside `venture/toolkit/cost-model/` (`0` TypeScript errors under strict mode + Zod 4; `4 / 4` Vitest tests passed in `49ms`, including hand-worked sum-of-parts, negative Contribution I at `PKR 1,000` and `PKR 0` DIY baseline, single-assumption isolation, and invalid-input rejection).
- **Every assumption explicitly labelled `measured` | `quoted` | `guessed`:** **PASS** — All numeric inputs in `model.ts` and `venture/docs/first-price.md` carry explicit provenance labels; external Anthropic API prices and `usdToPkr = 276` live in one dated `PRICES` constant (`2026-12-16`); `PKR 3,500` is honestly labelled `guessed` (not falsely `quoted`), while `INT-01`/`INT-02`'s `PKR 0/month` DIY baseline is `quoted`.
- **Zero secrets, PII, customer data, or academy-owned file edits:** **PASS** — `git status --short` confirms only `venture/` and `step-13-price-it-before-you-build/NOTES.md` changed; `node_modules/` is git-ignored; zero real names, shop names, phone numbers, keys, or customer data anywhere in the diff.

### Round 1 Review (Comprehensive Audit — 2026-12-16)
- **Code, Spec Fidelity & Test Rigor — 9.7 / 10:** `model.ts` and `model.test.ts` match `SPEC.md` cleanly with strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Zod 4 validation, explicit `0`-token plain-code task tracking, dated `PRICES`, and isolated `0.5×`/`2×` sensitivity checks. *(Minor note: multi-variable compound stress checks are calculated in `first-price.md` rather than a dedicated helper—appropriate for Step 13 and easy to extend in Step 16/36.)*
- **Pricing Honesty, Evidence Grounding & Sensitivity — 9.3 / 10:** Anchors transparently to `INT-01`, `INT-02`, and excluded `INT-00`, clearly names both the #1 cost lever (`reviewMinutes × reviewerHourlyRatePkr`, `68.6%`, `PKR 1,250` swing) and the #1 revenue risk (`pricePerClosePkr` vs. `PKR 0/month`, `PKR 5,250` swing), and locks Option A Founding Pilot guardrails (`≤ PKR 1,000–1,200/close` flat reviewer fee cap, complete business-account intake preserving KSoR Rules 10–11, and `>35 min` / zero-commitment kill trigger). *(Honestly capped because operational volumes, tokens, runtime, reviewer time/rate, and `PKR 3,500` remain `guessed` until measured in Steps 14, 16, 18, and 26.)*
- **Safety, Privacy & Repo Hygiene — 9.9 / 10:** Clean diff, zero PII or secrets, immutable `SPEC.md`, honest `Who Decided: Me` entry in `venture/docs/decision-log.md`, and reproducible `npm ci && npm run typecheck && npm test` green run.

### Open Items Remaining Before Tagging `step-13-done`
- **Completed:** Committed as `416a0bf` (`step-13: add cost-model calculator, tests, first-price v1.0, and decision log`), tagged `step-13-done`, and pushed to `origin` (`refs/tags/step-13-done` verified at `416a0bf894f4d1f29b27e8f19f8e67282e3491ec`).

---

## What I Would Do Differently

Next time, I would get at least one binding per-close rate estimate from an ACCA/CA finalist before modeling hourly review time, and test our Month-1 diagnostic vs. flat pilot framing earlier so we don't risk Month-2 churn after fixing initial leaks.

---

## Practice Questions (Unassisted)

- **Score:** **10 / 10** (answered all 10 questions on my own before opening the `<details>` answer key: `1.A 2.B,D 3.C 4.B 5.A 6.C 7.D 8.B 9.C 10.A`)
- **Domains of misses:** None (`0` misses).

---

## Reflection

- **What I learned:** Human review (~68.6% of direct cost) dominates AI token cost (~23.4%) in a human-reviewed close workflow, so unit economics hinge on capping reviewer time/fees and keeping scope tight rather than optimizing model tokens.
- **What was hard and how I got past it:** Setting a price against Step 12's Rs. 0/month DIY baseline without compressing Contribution I was tough; I got past it by running half/double sensitivity checks and pairing a PKR 3,500/month Founding Pilot price with a flat per-close reviewer cap and strict intake rules.
- **What I will learn next on my own:** How to run an honest Step 14 offer test that measures real shopkeeper commitment at PKR 3,500/month before writing production automation.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo
- [x] This step's work is committed in `venture/`, with your notes in `step-13-price-it-before-you-build/NOTES.md`
- [x] No secrets, no real person's personal details and no customer data are committed
- [x] `venture/toolkit/cost-model/` has `SPEC.md`, `model.ts` and passing tests *(verified `npm ci && npm run typecheck && npm test` — 4/4 green)*
- [x] `first-price.md` sets a price per result from what interviewees spend today, with interview IDs *(`INT-01`, `INT-02`, excluded `INT-00`)*
- [x] Every assumption is labelled as measured, quoted by an interviewee, or guessed
- [x] The line that matters most is named, with how you will test it
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(`Who Decided: Me`)*
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-13-done` and pushed *(verified tag `step-13-done` at `416a0bf` on `origin`)*
