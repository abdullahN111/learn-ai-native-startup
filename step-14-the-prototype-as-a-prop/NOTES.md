# Step 14: The Prototype as a Prop — Notes

**Done when:** Done when `step-14-the-prototype-as-a-prop/NOTES.md` has my goal, pre-session predictions, solo practice-question score, and 3-line reflection; `venture/docs/solution-concept.md` defines the core interaction and deliberate exclusions before sessions and is revised afterward based on observed tester behaviour; a lightweight throwaway prop using synthetic data only lives in `venture/prototype/` with a runnable `README.md`; `venture/evidence/prototype-sessions.md` separates what testers did from what they said; `venture/docs/decision-log.md` logs the main Step 14 decision; and `step-14-done` is committed and tagged.

---

## What I Did

- Chose **Option B** (tightened Exception-to-Close-Pack prop with an **unmatched Easypaisa / bank transfer** for Item 1 so the prop works across both B2C retail and B2B/wholesale shops) after a co-founder challenge, and locked `venture/docs/solution-concept.md` **Version 1** with explicit Day-1 exclusions and zero clickable in-app checkout button.
- Built a zero-dependency, single-file throwaway prop (`venture/prototype/index.html` + `venture/prototype/README.md`) using **100% synthetic data** (*Zaytoon Fragrance House — Nov 2026*), verified all arithmetic and KSoR rule branches (`Rules 01, 02, 04, 05, 06, 07, 09, 10, 11, 18, 19, 20`) via Node, and kept sign-in, database, deploy, live APIs, and real customer data strictly out.
- Locked three falsifiable **pre-session predictions** below before running any sessions, and rehearsed watching-not-pitching with my AI teammate role-playing a sceptical 5-staff Karachi shop owner.
- Ran **4 real, consented sessions** (`PROP-01`, `PROP-02`, `PROP-03` = `3` independent qualifying `2–10` staff shops; `PROP-04` = `1` excluded supplementary solo family workflow testbed, `0` paid staff), documented observed behaviour separately from opinions in `venture/evidence/prototype-sessions.md`, compared predictions vs. reality, revised `venture/docs/solution-concept.md` to **Version 2** with four evidence-backed changes, and logged the decision (including the honest `3+1` vs. `5`-session shortfall) in `venture/docs/decision-log.md`.

---

## Pre-Session Predictions (Before Showing the Prop — Recorded `2026-12-16`)

*Founder's falsifiable pre-session predictions across **5 target shop owners**, locked before running real Step 14 sessions:*

1. **Tab 1 — 3-Item WhatsApp Check-In (Privacy Friction vs. Speed):**
   - **3 out of 5** will hesitate on **Item 2** (the `Rs. 9,200` unlabelled cash outflow) and question why a bookkeeping service needs to classify personal/owner cash draws, with **2 out of 5** choosing *"prefer not to share / keep it off the record"* on their first pass (triggering the `Blocked / Suspense` state), while **3 out of 5** tap through all 3 prompts cleanly in under 90 seconds once they see how quick the options are.
   - On **Item 3** (the `Rs. 1,450` daily till variance), **4 out of 5** will resolve it quickly because small petty-cash/till differences feel normal to shopkeepers, whereas personal/owner cash draws (Item 2) carry higher privacy friction.
2. **Tab 2 — 1-Page Cash-Basis Close Pack & Scope Boundaries:**
   - **4 out of 5** will jump straight to the bottom **Net Cash-Basis Operating Profit** figure and skip the top line-by-line reconciliation math unless an item is marked `Blocked` or `Suspense`.
   - At least **3 out of 5** will immediately push back on the yellow **Scope Boundaries** box—specifically asking where customer *udhaar* balances or remaining bottle/oil stock are tracked (echoing `INT-02`'s true-profit pain)—while **2 out of 5** will ask how this connects to their FBR tax filing.
3. **Post-Task Behavioral Ask (`PKR 3,500/month` Founding Pilot + 1 Redacted Month of Records — Outside UI):**
   - At most **1 out of 5** (likely **0 to 1**) will concretely commit on the spot to sending 1 redacted month of real records this week at `PKR 3,500/month`.
   - At least **3 out of 5** will give polite praise (*"nice idea, very clean"*) while stalling or asking to run 1 month free first, and **1 out of 5** will refuse outright.
   - **Predicted #1 objection:** Paying `Rs. 3,500/month` on top of a `Rs. 0/month` DIY baseline when FBR filing, SKU stock counts, and audited customer *udhaar* balances are still excluded.

---

## Predictions vs. Observed Behaviour (`n = 3` Qualifying + `1` Excluded Supplementary)

| Area | What I Predicted | What Actually Happened | What Changed in `solution-concept.md` v2 |
| --- | --- | --- | --- |
| **Tab 1 — Check-In & Privacy** | Item 2 (`Rs. 9,200` cash draw) triggers main hesitation (`3/5` hesitate, `2/5` withhold); Item 3 fast (`4/5`). | **Item 1 (`Easypaisa`) caused more hesitation (`2/3`: `PROP-01` left unresolved → `Blocked`; `PROP-02` hesitated)**; only `1/3` (`PROP-03`) withheld Item 2; `3/3` resolved Item 3 quickly. **All `3/3` qualifying owners reacted negatively to our own enforcement/trust copy:** `PROP-01` asked to *delete* the blocked `Rs. 14,500` line, `PROP-02` worried about an external *"Domain Reviewer"*, and `PROP-03` was alarmed by red `BLOCKED`. | Reframed `"BLOCKED"` to **`Pending 1 Answer Before Final Sign-Off (Held in Suspense)`** + 1-line explanation of why deleting breaks tie-outs (KSoR Rules 06 & 10 unchanged); re-labelled reviewer as **`1 assigned, NDA-bound ACCA/CA accountant — never shared with FBR or third parties`**; added sender/last-4-digit context to Item 1. |
| **Tab 2 — Close Pack & Scope** | `4/5` jump straight to Net Profit; `≥3/5` push back on yellow Scope Boundaries (*udhaar*/stock); `2/5` ask about FBR. | **`0/3` qualifying focused on the yellow Scope Boundaries box or raised SKU stock / FBR filing.** Eyes went to red `BLOCKED` first (`PROP-01`, `PROP-03`), then **Total Sales / Money In vs. Out** (`PROP-02`, `PROP-03`, `PROP-04`) and **Net Profit**. Only `1/3` qualifying (`PROP-03`) raised *udhaar*—specifically **weekly Mon–Fri sales settled on the weekend**—and explicitly wanted zero-setup Done-For-You over free self-serve apps. | Put a **3-number Cash Flow Summary (`Money In · Money Out · Cash Left / Profit`)** at the top of the 1-page Close Pack; kept onboarding zero-setup Done-For-You; noted that weekly weekend-settled credit enters normal cash-basis sales while open *udhaar* stays an unaudited owner memo. |
| **Post-Task Ask (`PKR 3,500/month`)** | `0–1/5` commit on the spot; #1 objection = paying `Rs. 3,500` without FBR/stock/*udhaar*. | **`0/3` qualifying (`0/4` total) committed on the spot**—even *without* FBR/SKU objections (`PROP-01`: *"Rs. 3,500 is too much right now"*; `PROP-02`: deferred; `PROP-03`: wanted Done-For-You yet hesitated on `Rs. 3,500`; `PROP-04` excluded solo: too small). | Kept standard `PKR 3,500/month` (`guessed`) pricing and added a bounded **1-month free Diagnostic Close** capped strictly to the **first 2–3 Founding Pilot shops** (`1–2` active concurrently per `founders.md`; `~PKR 1,214/shop` direct-cost cap) before Month-2 billing—still honestly counting `0/3` paid Rank 1 proof entering Step 15. |

---

## Dr. Gilsdorf Review Rounds

### Pass-or-Fail Checks (Step 14 Testing Targets & Standing Rails)
- **Prop runs from its `README.md` with synthetic data only (no sign-in, no DB, no deploy, no real customer data):** **PASS** — `venture/prototype/index.html` is a zero-dependency single HTML file using 100% synthetic data (*Zaytoon Fragrance House — Nov 2026*); Node verification confirmed all math and KSoR rule branches (`Rules 01, 02, 04, 05, 06, 07, 09, 10, 11, 18, 19, 20`) pass (`unansweredSuspense: 25150`, `cleanNetProfit: 116900`, `withheldBlocked: true`, `withheldSuspense: 9200`).
- **Sessions recorded as behaviour kept strictly apart from opinions, all real with consent:** **PARTIAL / HONEST SHORTFALL** — `venture/evidence/prototype-sessions.md` cleanly separates `What They DID` from `What They SAID` across **4 real consented sessions** (`PROP-01`–`PROP-03` = `3` independent qualifying `2–10` staff shops; `PROP-04` = `1` excluded supplementary solo family workflow testbed, `0` paid staff), **below Step 14's 5-session target**. Logged transparently without fabricating a 5th session.
- **At least one change to `solution-concept.md` driven by observed behaviour:** **PASS** — `venture/docs/solution-concept.md` preserves Version 1 and documents **Version 2** with four specific changes traceable directly to `PROP-01`–`PROP-04` (`Pending 1 Answer` Suspense copy + tie-out explanation; NDA-bound ACCA/CA reviewer framing + Item 1 sender context; top 3-number Cash Flow box + weekend-settled *udhaar* note; capped 1-month free Diagnostic Close for first 2–3 pilot shops).
- **Zero secrets, PII, customer data, or academy-owned file edits:** **PASS** — `git status --short` confirms only `venture/` and `step-14-the-prototype-as-a-prop/NOTES.md` changed; regex scan confirmed zero personal names, family descriptors, bazaar/street names, phone numbers, emails, keys, or customer data.

### Round 1 Review (Comprehensive Audit — `2026-12-16`)
- **Prop Discipline & KSoR Fidelity — 9.6 / 10:** Minimal, runnable single-file prop with zero product bloat (no auth, no DB, no deploy, no fake in-app checkout button), verified arithmetic across every state transition, and faithful alignment with KSoR Rules `01–20` (catching Rule 07's `<Rs. 1,000` petty-cash limit before testing).
- **Evidence Rigor, Behaviour-vs-Opinion Discipline & Concept Iteration — 8.2 / 10 *(capped for sample shortfall)*:** Strong, honest separation of actions vs. quotes, locked pre-session predictions cleanly contrasted against real surprises (`BLOCKED` / `"Domain Reviewer"` distrust, zero FBR/SKU pushback, `0/3` cold commitments at `PKR 3,500/mo`), and transparent exclusion of solo family testbed `PROP-04`. Score honestly reflects being at `3` qualifying (`4` total) sessions vs. the 5-session target (`step-14-done-v2` remains open if 2 more qualifying sessions land before Step 15).
- **Safety, Privacy & Decision-Log Hygiene — 9.8 / 10:** Clean diff, zero PII or secrets, all four sessions consented, and honest `Who Decided: Me` entry in `venture/docs/decision-log.md`.

### Open Items Remaining Before Tagging `step-14-done`
- **Completed:** Committed as `1a51d61` (`step-14: add prototype prop, session evidence, solution-concept v2, and decision log`), tagged `step-14-done`, and pushed to `origin` (`refs/tags/step-14-done` verified at `1a51d6116232857e32d45967308c8dc62604498a`).

---

## What I Would Do Differently

Next time, I would show sender reference details on mobile wallet transfers up front and replace punitive "Blocked" wording with plain "Pending 1 Answer" copy before testing, so trust and confidentiality friction do not overshadow the core workflow.

---

## Practice Questions (Unassisted)

- **Score:** **9 / 10** (answered all 10 questions on my own before opening the `<details>` answer key: `1.B 2.C 3.A 4.C,D 5.B 6.A 7.D 8.C 9.C 10.B`)
- **Domains of misses:** Q9 (`C` vs. key `A`) — *Domain 2, Idea Validation and Customer Discovery (2.4 Customer Discovery and Prototypes)* *(re-read `Key concepts`: name the core interaction before building the prop)*.

---

## Reflection

- **What I learned:** Watching what shop owners actually click and hesitate on reveals hidden trust blockers—like fear of red "Blocked" banners and an unfamiliar "Domain Reviewer"—that polite praise completely hides.
- **What was hard and how I got past it:** Staying silent during walkthroughs without pitching and converting Rs. 0/month DIY owners to PKR 3,500/month off a synthetic demo was tough; I got past it by separating observed actions from polite words and adding a capped 1-month free Diagnostic Close to prove real value first.
- **What I will learn next on my own:** How to structure our minimum viable technical architecture and KSoR pipeline in Step 15 without overbuilding before our first real diagnostic close.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo
- [x] This step's work is committed in `venture/`, with your notes in `step-14-the-prototype-as-a-prop/NOTES.md`
- [x] No secrets, no real person's personal details and no customer data are committed *(verified via `git status` + PII/secrets scan on `2026-12-16`)*
- [x] `solution-concept.md` names the one core interaction, and has a new version after the sessions *(v1 pre-session + v2 post-session in `venture/docs/solution-concept.md`)*
- [x] `venture/prototype/` runs from its README and uses synthetic data only *(verified zero-dependency `index.html` + Node math/rule check)*
- [ ] `prototype-sessions.md` records five real sessions, anonymized, keeping what people did apart from what they said *(honest shortfall: `3` independent qualifying shops `PROP-01`–`PROP-03` + `1` excluded solo family testbed `PROP-04` = `4` real sessions; zero fabricated sessions — below the 5-session target)*
- [x] Every session is real and began with consent: you can show a grader one session's consent and raw notes privately if asked (invented sessions fail the step) *(all 4 real sessions consented; raw notes kept outside Git)*
- [x] At least one change to the solution concept came from watching people use the prop *(4 behaviour-driven changes in `solution-concept.md` v2)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`9 / 10`; missed Q9 — Domain 2, 2.4)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(`Who Decided: Me`)*
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-14-done` and pushed *(verified tag `step-14-done` at `1a51d61` on `origin`)*
