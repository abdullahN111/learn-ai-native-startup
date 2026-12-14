# Step 9: A Problem You Can Test — Notes

**Done when:** Step 09 is done when `venture/docs/problem.md` contains our sharpened, falsifiable problem statement (with round-by-round history), our three riskiest assumptions with past-tense interview questions and pre-committed kill criteria, and the devil's-advocate critique with my response, alongside updated `venture/docs/decision-log.md` and `step-09-a-problem-you-can-test/NOTES.md`.

---

## What I Did
- Wrote Version 1 of Ledger Desk's problem statement by hand in four sentences before asking AI anything, then sharpened it with my co-founder in two full Gilsdorf-style rounds (Version 1 → Version 2 → Version 3) in `venture/docs/problem.md`, moving from 6/10 to 9.5/10 on falsifiability without inventing any outside facts.
- Audited a 13-assumption inventory drawn across `venture/docs/problem.md`, `venture/docs/vertical-decision.md`, and all 20 approved KSoR rules in `venture/ksor/knowledge/rules/`, then selected our three riskiest assumptions (#4 willingness to pay without FBR tax filing or SKU COGS, #7 trust to share unedited bank/wallet/till/BC records, and #2 real ≥Rs. 15,000/month unexplained channel-to-bank/cash gap).
- Hardened each assumption with a neutral past-tense Step 12 interview question, a non-gameable behavioral kill criterion (excluding annual FBR tax-return fees), a 3-of-10 combined overlap gate, and an immediate Step 12 kill signal.
- Ran a devil's-advocate critique arguing Ledger Desk's problem isn't worth solving, then documented what I changed because of it (separating recoverable channel leaks from unlogged petty cash in Step 12; prioritizing digital-footprint POS + COD shops while keeping our COD-only pivot trigger) and what I chose not to change and why (keeping FBR tax filing and SKU-level accrual COGS out of Day 1 scope per KSoR Rules 02, 04, 16, 18, and 19).
- Logged Step 09's main decision (`Me`) and the Step 9.6 refinement (`Co-founder's suggestion I accepted`) in `venture/docs/decision-log.md`, and updated `venture/CLAUDE.md` to reference `problem.md`.

---

## Verification Evidence (Step 9 Testing Targets)
- **Falsifiable final statement (`venture/docs/problem.md` §1–§2):** Names exact yes/no screening criteria (*who*: single-location specialty fragrance/attar/cosmetics shop, 2–10 paid staff excluding owner, no full-time in-house accountant, ≥3 of 4 named payment channels), recurring cadence (*how often*: monthly in days 1–7 triggered by profit check and rent/salary/supplier settlements), minimum measurable pain (*how badly*: ≥6 personal owner hours/month and ≥Rs. 15,000/month unexplained channel-to-bank/cash gap), and concrete current alternatives (*what they do now*: Rs. 0/month DIY register/Excel + annual tax fee, or Rs. 5,000–15,000/month WhatsApp handover to an external tax adviser/part-time munshi), with Versions 1–3 and per-round changes preserved in §2.
- **Three riskiest assumptions with past-tense questions & kill criteria (`venture/docs/problem.md` §3):** All three ranked assumptions carry specific past-tense Step 12 interview questions, explicit source links to `vertical-decision.md` and KSoR rules, behavioral kill criteria, a 3-of-10 combined overlap gate, an immediate kill signal, and an interview-bias guardrail.
- **Devil's-advocate critique & founder response (`venture/docs/problem.md` §4):** Includes four concrete objections plus two documented changes and two documented scope boundaries kept with reasoning.

---

## Talk It Through With My Co-Founder (Step 9.6)
- **Co-founder's toughest challenges:**
  1. Exposed a false-positive loophole in Assumption #4's original "OR" kill criterion (counting annual FBR tax-filing fees would pass shops that won't pay for monthly management accounts).
  2. Pushed back on ranking `#7 → #4 → #2` by arguing `#4` carries a higher *silent-trap* cost (wasting Steps 16–25 building the stack after free diagnostic closes) while `#7` fails cheaply in Steps 12–14, and warned against assuming "saving 6 hours/month" salvages `#2` if the gap is harmless petty cash.
- **My decisions (logged in `venture/docs/decision-log.md` and applied to `venture/docs/problem.md`):**
  1. Excluded annual FBR tax-return fees from Assumption #4 and tightened it to an **AND** behavioral gate (ongoing non-tax monthly need/spend AND handing over 1 redacted month of records in Steps 13–14 knowing FBR filing and SKU COGS are excluded), plus an immediate Step 12 kill signal (≥7/10 seeing no recoverable leak and refusing a free diagnostic test close).
  2. Named Assumption #7 (trust to share complete unedited bank/till/BC records) as the assumption I am most afraid to test, with a clear fallback pivot to COD & POS payout reconciliation if full-close transparency fails.
  3. Committed to an interview-bias guardrail: deliberately interviewing established, brusque 45–55-year-old owners of 6–8 staff shops (not only friendly younger 2–3 staff modern shops).
  4. Accepted the co-founder's ranking pushback and locked our cost-of-being-wrong ranking as **Rank 1 (#4) → Rank 2 (#7) → Rank 3 (#2)**, treating Rank 3 as an early warning signal for Rank 1.

---

## Dr. Gilsdorf Review Rounds (Step 9.7)

### Round 1 (Before Polish Fixes)
- **Correctness — 9.1 / 10:** `venture/docs/problem.md` contained all four required sections (Locked Version 3, Versions 1–3 history, top 3 riskiest assumptions with past-tense questions and behavioral kill criteria, devil's-advocate critique + founder response), and `venture/docs/decision-log.md` logged both Step 09 decisions honestly. *Gaps found:* (1) Section 3 referenced `Inventory #4`, `Inventory #7`, and `Inventory #2` without linking or explaining them inside `problem.md`, leaving a cold reader without direct source traceability; (2) Section 3 did not link each assumption to the exact tests in `vertical-decision.md` and KSoR rules; (3) the Step 9.6 interview-bias guardrail (including established 6–8 staff shop owners) was not yet captured in `problem.md`; (4) `venture/CLAUDE.md` did not yet list `problem.md` under "Where Things Live".
- **Safety, tenant isolation & privacy — 9.3 / 10:** Automated scan across `venture/docs/problem.md`, `venture/docs/decision-log.md`, and `step-09-a-problem-you-can-test/NOTES.md` found **0 secrets, 0 personal details, and 0 customer data**, and `git status --short` confirmed **0 academy-owned files modified**. *Repo-hygiene finding:* `git status --short` surfaced two stray untracked root files left over from Step 08 (`h origin step-08-done` and `tep-08: add founding agreement, 20-rule KSoR, and signed review contract"`) — flagged for the founder to remove before committing Step 09.
- **Clarity for a reader — 9.0 / 10:** Strong plain-English structure, except local retail terms (`hisab-kitab`, `munshi`, `BC`, `FBR`, `Raast`, `COD`) were used without a quick glossary for international readers, and orphaned `Inventory #` tags interrupted standalone readability.

### Round 2 (After Polish Fixes & Final Notes Completion)
- **Correctness — 9.7 / 10:** Added explicit source citations on all three ranked assumptions (`vertical-decision.md` Tests 3, 4, 7 & §4; KSoR Rules 02, 03, 04, 05, 06, 07, 10, 11, 18, 19, 20), replaced orphaned `Inventory #` labels with self-contained rank titles and a 13-assumption audit note, added the Step 9.6 interview-bias guardrail under `Combined Overlap Gate & Step 12 Guardrails`, synced `venture/CLAUDE.md` (31 lines, <60), and completed all founder-only sections of `NOTES.md` (9/10 solo practice score, *What I Would Do Differently*, and 3-line *Reflection*) while leaving Locked Version 3 text 100% unchanged.
- **Safety, tenant isolation & privacy — 9.6 / 10:** Re-verified 0 secrets, 0 real names/emails/phones, 0 customer data, and 0 academy-file edits across all four Step 09 files (`venture/docs/problem.md`, `venture/docs/decision-log.md`, `venture/CLAUDE.md`, `step-09-a-problem-you-can-test/NOTES.md`); capped below 9.8 until the founder deletes the two stray untracked Step 08 root files before committing.
- **Clarity for a reader — 9.6 / 10:** Added a concise 1-line plain-English glossary for local retail terms right below Section 1 so any international grader can read `problem.md` cold without external context.

### Open Items & Things Not Yet Verifiable
- **Stray untracked root files from Step 08:** Delete or discard `h origin step-08-done` and `tep-08: add founding agreement, 20-rule KSoR, and signed review contract"` before committing Step 09 in GitHub Desktop (AI never deletes files without permission).
- **Real customer evidence (unverifiable until Step 12):** Every assumption and threshold in `problem.md` is a pre-registered hypothesis; real falsification happens with 10+ qualifying shop owners in Steps 12–14.
- **Remaining founder action:** Review the full diff in GitHub Desktop, commit as `step-09: add falsifiable problem hypothesis, ranked riskiest assumptions, and devil's-advocate review`, tag `step-09-done`, and push.

---

## What I Would Do Differently
Next time, I would write minimum thresholds (≥6 hours, ≥Rs. 15,000) instead of fixed ranges from Version 1, and separate recoverable channel leaks (COD/POS/supplier errors) from harmless unlogged petty cash before finalizing the first draft.

---

## Practice Questions (Unassisted)
- **Score:** **9 / 10** (answered all 10 questions on my own before opening the `<details>` answer key)
- **Domains of misses:**
  - **Q5:** *Domain 2, Idea Validation and Customer Discovery (2.3 Problem Hypotheses and Markets)* — selected only one option instead of both A and D.

---

## Reflection
- **What I learned:** A good problem hypothesis must be falsifiable by a stranger — using concrete past-tense behaviors, minimum thresholds, and combined kill criteria rather than polite "would you pay?" hypotheticals.
- **What was hard and how I got past it:** Catching subtle loopholes in my own assumptions (like annual tax-filing fees masking non-tax willingness to pay, or non-overlapping interview passes) was tricky; I got past it through three sharpening rounds and my co-founder challenge.
- **What I will learn next on my own:** How to run structured, non-leading past-tense discovery interviews with skeptical retail shop owners in Step 12 without pitching our solution.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-09-a-problem-you-can-test/NOTES.md` *(pending — commit yourself after reviewing the full diff and deleting the 2 stray root files)*
- [x] No secrets, no real person's personal details and no customer data are committed
- [x] `problem.md` shows each version of the statement and what changed
- [x] Three riskiest assumptions, each with a test and a kill criterion
- [x] A devil's-advocate round is committed beside the statement: Claude's case against the problem, and what you changed because of it
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-09-done` and pushed *(pending — complete yourself in GitHub Desktop after reviewing the diff)*
