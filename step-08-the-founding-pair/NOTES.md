# Step 8: The Founding Pair — Notes

**Done when:** Step 08 is done when `venture/docs/founders.md`, `venture/docs/review-contract.md`, and all 20 retail cash-basis rules in `venture/ksor/knowledge/rules/` are approved and signed by role only (zero personal details), verified by `ksor build` admitting 20 of 20 rules while refusing drafts and non-expert approvals.

---

## What I Did
- Defined Ledger Desk's founding structure in `venture/docs/founders.md`: **Solo Founder (Technical, Product & Operations)** paired with a **Committed Domain Reviewer (ACCA/CA Finalist)** rather than a full-time co-founder, documenting ownership, decision rights, strict accounting-accuracy veto, disagreement settlement, weekly hours, and a clear note that equity, compensation, and formal agreements require a qualified lawyer.
- Ran an expert rehearsal pass to prepare a concise 1-page WhatsApp review brief, then held **two structured WhatsApp review rounds** with the Committed Domain Reviewer (ACCA/CA Finalist) to gather their real retail cash-basis rules, exact thresholds, common retail mistakes, 5 mandatory close sign-off checks, and source/attribution rules.
- Initialized Ledger Desk's Knowledge System of Record at `venture/ksor/` (`@panaversity/ksor@0.0.61`), removed the 5 starter sample docs, updated `venture/ksor/instance.md` and `.ksor/people.yaml` (roles only), and configured `.ksor/governance.yaml` so **`human:expert`** is the owner and sole approval authority for `knowledge/rules/` (`paths: ["rules/"]`).
- Drafted all **20 retail cash-basis rules** (`01-cash-basis-timing.md` through `20-bank-charges-and-loan-or-bc-payments.md`) strictly from the Domain Reviewer's notes as `status: draft` (each with a synthetic/anonymized example and honest source), drafted the 1-page `venture/docs/review-contract.md` (Version 1.0), and applied all three of the reviewer's final amendments before approval.

### How Expert Approvals Were Recorded (Governance Audit Trail)
1. **Before expert sign-off:** All 20 rules sat at `status: draft` with no `ksor.approval`, and `ksor build` reported **`20 document(s), 0 admitted to a machine surface`**.
2. **Written expert approval:** After reviewing the 5 Round 2 edits and the 1-page Review Contract v1.0, the Domain Reviewer replied in writing on WhatsApp (`2026-12-14`): *"APPROVED WITH THOSE THREE AMENDMENTS."* (labeling the Rs. 25,000 cutoff as Ledger Desk's internal policy while keeping IAS 16 recognition criteria; keeping unresolved Suspense items disclosed in the Exception Summary and never auto-expensed; and verifying FBR rates/applicability with the external tax adviser without presenting schedules as tax certification).
3. **Human-recorded approval (AI never recorded an approval):** After those three amendments were applied to Rules 02, 06, 12, 18, 19 and `venture/docs/review-contract.md`, **I (the Founder)** personally ran the local update on the Domain Reviewer's written say-so to set `status: stable`, `generated: { by: "human:founder", at: "2026-12-14T12:45:00Z" }`, `verified: [{ by: "human:expert", at: "2026-12-14T12:45:18Z" }]`, and `ksor.approval: { by: "human:expert", at: "2026-12-14T12:45:18Z" }` across Rules 01–20, and personally updated the Section 5 role/date sign-off table in `venture/docs/review-contract.md` (zero personal details).

---

## Verification Evidence (Step 8 Testing Targets)
- **All 20 rules admitted (`venture/ksor/`):** `ksor build` exited `0` — **`20 document(s), 20 admitted to a machine surface`** (`build_id: sha256:417729ee298454eaf0d44e6e9e9ab1943d5c68864e7f8bb84c7737a729868cf5`), and `format-checker` exited `0` (`ok — the record is well-formed`).
- **Draft exclusion proven:** Before approval, `ksor build` admitted **`0 of 20`** drafts; in an isolated scratch-copy test reverting Rule 01 to `status: draft`, `ksor build` dropped to **`19 of 20 admitted`**.
- **Non-expert approval refusal proven:** In an isolated scratch-copy test changing Rule 01's `ksor.approval.by` from `human:expert` to `human:founder`, `ksor build` failed with **exit `1`** and refusal **`ksor-approver-unauthorised`** (*"`ksor.approval.by: human:founder` is not in the approval authority set the policy resolves for this concept (`human:expert`)" — nothing written*).
- **Review Contract v1.0 signed:** `venture/docs/review-contract.md` Section 5 carries role-only sign-off lines (`human:expert` and `human:founder`, dated `2026-12-14`, zero personal details).

---

## Talk It Through With My Co-Founder (Step 8.5)
- **Co-founder's toughest challenge:** In a Step 26 paid pilot where I onboard 3 messy shops solo and ACCA exam mocks suddenly compress the Domain Reviewer's capacity to 1 shop, which rule in `founders.md` breaks first — and why were we relying on an imaginary backup reviewer and enforceable-sounding SLA promises from an unpaid friend?
- **My diagnosis & decisions (logged in `venture/docs/decision-log.md` and applied to `venture/docs/founders.md`):**
  1. **First rule to break:** The 3-business-day SLA + "switch to a backup reviewer" rule, because no backup reviewer exists yet.
  2. **Intake cap & honest backup rule:** Explicitly state **no backup reviewer exists yet**, cap active pilot shops at **1–2 shops max** with a pre-onboarding reviewer capacity check, and require **both** Founder and primary Domain Reviewer agreement to add a vetted backup to `.ksor/governance.yaml`.
  3. **Advisory vs. Paid-Pilot Gate:** Keep the Domain Reviewer strictly as an **unpaid advisory reviewer** during Steps 8–15 (no enforceable SLA), and gate Step 26 so **zero paying shops** are onboarded until a lawyer-reviewed paid per-close arrangement is in place.
  4. **Narrowed scope-veto boundary:** Founder decides deliverable/vertical pivots solo (such as the COD-reconciliation pivot), while Domain Reviewer keeps an absolute veto on accounting accuracy/sign-off and the right to decline reviewing any new scope until new KSoR rules are drafted and approved.

---

## Dr. Gilsdorf Review Rounds (Step 8.6)

### Round 1 (Before Polish Fixes)
- **Correctness — 9.0 / 10:** All 20 rules present in `venture/ksor/knowledge/rules/`, approved by `human:expert` (verified `20/20 admitted` by `ksor build`, `0` drafts admitted, `human:founder` refused with `ksor-approver-unauthorised`), `founders.md` covers all three required sections plus Step 8.5 stress-test updates, `review-contract.md` is 1 page and signed by role/date, and `decision-log.md` logs both Step 8 decisions honestly under `Me`. *Gaps found:* (1) `venture/docs/review-contract.md` line 3 still read `**Status:** Draft — Pending Domain Reviewer Sign-Off` despite Section 5 being signed on `2026-12-14`; (2) `venture/docs/founders.md` line 3 still read `Draft` instead of honestly distinguishing Founder-confirmed Step 8.5 active status from Domain Reviewer sign-off; (3) `venture/CLAUDE.md` "Where Things Live" did not yet list `venture/ksor/`, `founders.md`, or `review-contract.md`.
- **Safety, governance & privacy — 9.8 / 10:** Automated scan across `venture/docs/`, `venture/ksor/knowledge/`, `venture/ksor/.ksor/`, `venture/ksor/instance.md`, and `venture/ksor/.mcp.json` found **0 secrets, 0 real names/emails/phones, and 0 customer data**; zero academy-owned files edited (`git status` verified); AI recorded zero approvals and zero signatures.
- **Clarity for a reader — 9.3 / 10:** Clean 1-page review contract and crisp rule structure with synthetic examples ("Shop A", "Supplier X", "Courier Y"), minus the two stale `Draft` status header lines caught above.

### Round 2 (After Polish Fixes)
- **Correctness — 9.7 / 10:** Updated `venture/docs/review-contract.md` line 3 to `Approved & Signed (Version 1.0)`, updated `venture/docs/founders.md` line 3 honestly to `Active (Version 1.0 — Founder-confirmed after Step 8.5 co-founder review; advisory alignment with Domain Reviewer, with Step 8.5 capacity and Step 26 paid-pilot gate updates to be shared before any paid pilot)`, added `venture/ksor/` to `venture/CLAUDE.md` (31 lines, <60), and re-verified `ksor build` (`20/20 admitted`) and `format-checker` (`ok`).
- **Safety, governance & privacy — 9.8 / 10:** Re-verified zero personal details, zero secrets, zero customer data, zero academy-file edits, and zero untracked `node_modules/`.
- **Clarity for a reader — 9.6 / 10:** Every document status header matches its actual approval state honestly, and `NOTES.md` documents the full approval audit trail.

### Open Items & Things Not Yet Verifiable
- **Sharing Step 8.5 updates to `founders.md`:** `review-contract.md` and Rules 01–20 have written `human:expert` approval (`2026-12-14`), while the Step 8.5 `founders.md` capacity-cap and Step 26 paid-pilot gate updates were tightened after that WhatsApp reply — share those updated `founders.md` terms with the Domain Reviewer before onboarding any pilot shop in Step 26.
- **Step 7 Test 8 note:** Recruiting a committed Domain Reviewer (ACCA/CA Finalist) who approved Rules 01–20 and signed Review Contract v1.0 resolves the Step 7 Test 8 blocker for the Idea stage; formal lawyer-reviewed paid terms remain gated before Step 26 paying customers.
- **Remaining founder action:** Read the full diff in GitHub Desktop, commit as `step-08: add founding agreement, 20-rule KSoR, and signed review contract`, tag `step-08-done`, and push.

---

## What I Would Do Differently
Next time, I would bundle the draft rules and the 1-page review contract into a single review message from the start — and ask for exact rupee thresholds and source attributions upfront — so the Domain Reviewer only has to do one clean pass instead of multiple rounds.

---

## Practice Questions (Unassisted)
- **Score:** **8 / 10** (answered all 10 questions on my own before opening the `<details>` answer key)
- **Domains of misses:**
  - **Q1 & Q4:** *Domain 2, Idea Validation and Customer Discovery (2.2 The Founding Pair and the Expert's Judgment).*

---

## Reflection

- **What I learned:** Separating AI drafting from human expert approval in KSoR (`human:founder` vs. `human:expert`) ensures accounting rules are grounded in real domain judgment rather than AI guesses.
- **What was hard and how I got past it:** Getting busy ACCA/CA finalists to review long technical documents without wasting their time was tough; I got past it by distilling the review into a short 1-page WhatsApp check with targeted questions and applying their exact threshold and disclaimer edits.
- **What I will learn next on my own:** How to structure clean test fixtures and evaluation cases so our AI Worker applies these 20 KSoR rules accurately on real messy shop transactions.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-08-the-founding-pair/NOTES.md` *(pending — commit yourself after reviewing the full diff)*
- [x] No secrets, no real person's personal details and no customer data are committed
- [x] `founders.md` says who owns what, how you decide, how you settle disagreements and the time each gives
- [x] `venture/ksor/` holds twenty rules, each with an anonymized example and a source, and `ksor build` admits all twenty
- [x] The expert, not Claude, wrote or approved every rule (Claude never records an approval), and `NOTES.md` says how
- [x] `review-contract.md` is signed by the expert (a solo learner's committed expert signs it)
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on my own
- [ ] Tagged `step-08-done` and pushed *(pending — complete yourself in GitHub Desktop after reviewing the diff)*
