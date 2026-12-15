# Customer Discovery Interview Guide — Ledger Desk

**Status:** Finalized After Audit & Step 11.5 Rehearsal *(Founder accepted all 10 audit rewrites, added the 5-question Persona 2 Tax-Adviser addendum, and folded in Step 11.5 mock-rehearsal field rules & Karachi Rs. 0/month DIY reality check)*  
**Date:** 2026-12-15  
**Target Interview Length:** 20 minutes  
**Strict Rules:** Ask about the **past**, never about the future. **Never pitch Ledger Desk.** Follow `venture/docs/discovery/consent.md` before question 1. Never store real names, shop names, or contact details in Git.

---

## 1. Founder's Hand-Written First Draft (Unedited)

*Written by hand by the founder before AI audit, covering the three riskiest assumptions in `venture/docs/problem.md` and the multi-courier check from `venture/docs/market.md`.*

1. Walk me through how your shop takes payments across counter cash, card machine, bank/Raast transfers, and courier COD—roughly how is your monthly volume split across them?
2. Tell me about the first week of this month: what did you actually do to check how last month went, and which numbers did you compare?
3. The last time the money in your bank account and cash drawer didn't match what your sales records showed, how big was the gap and what caused it?
4. Thinking back to your last 2–3 courier COD payouts (PostEx, TCS, Leopards, etc.), tell me about a time a settlement or returned parcel didn't match what you expected.
5. Tell me about the last time you had to track down a missing supplier bill, petty cash expense, or staff advance at the end of the month—how long did that take you?
6. Who currently handles your daily hisab-kitab and your annual FBR tax filing, and what did you pay for that help over the past 12 months?
7. When you send records to your tax adviser or munshi, what parts of your shop's cash or personal/BC transfers do you keep separate or handle yourself?
8. If an outside bookkeeping service helped reconcile your channels each month—without filing FBR taxes or tracking bottle-by-bottle stock—what would make you hesitate to share your unedited bank PDFs and daily till totals?
9. Tell me about the last software, khata app, or POS system you tried for your shop—what worked and why did you keep or drop it?
10. Who else in your shop or family weighs in before you pay for a new monthly service or change how accounts are kept?

---

## 2. Co-Founder Audit Table (Accept / Edit / Reject Before Rewriting)

*Every question audited against four bias checks (**Leading**, **Future-facing**, **Too broad**, **Socially desirable**) plus **No-pitch** and **Riskiest Assumption coverage**.*

| # | Original Question (Summary) | Bias / Issue Flags | Assumption / Check Tested | Suggested Past-Tense Rewrite | Founder Decision *(Accept / Edit / Reject)* |
| :---: | --- | --- | --- | --- | :---: |
| **Q1** | How shop takes payments across cash/POS/Raast/COD + rough monthly split | **Too broad** (2 questions in 1); **mildly leading** (lists all 4 channels upfront instead of letting them name active ones); lacks a **last-month anchor** and misses counting **how many couriers** they use. | Screening (`≥3 of 4 channels`) + Step 10 multi-courier check (partial) | *"Thinking about last month's sales, which payment methods did customers actually use to pay your shop, and roughly what share came through each? For courier orders last month, which courier companies did you use?"* | **Accepted** |
| **Q2** | First week of this month: what you actually did to check last month & which numbers you compared | **Strong / Clean.** Past-tense, specific, zero pitch. Minor gap: doesn't capture **personal owner hours** (`≥6 hrs/month` threshold in `problem.md`). | Rank 3 (`days 1–7` trigger & actual behavior) | *"Tell me about the first week of this month: walk me through step by step what you actually did to check how last month went, which numbers or records you compared, and roughly how many hours you personally spent on it."* | **Accepted** |
| **Q3** | Last time bank & cash drawer didn't match sales records: gap size & cause | **Mildly leading** (presumes a mismatch happened); risks **socially desirable/defensive answer** (sounds like accusing them of cash leaks); needs explicit split between **recoverable channel/supplier leakage vs. unlogged petty cash** (`problem.md` §4). | Rank 3 (`≥Rs. 15,000/mo` gap + recoverable vs. petty cash) | *"In the last three months, has there been a month where the money in your bank and cash drawer didn't line up with your sales totals? If yes, walk me through the most recent one—roughly how big was the gap, how much turned out to be unlogged small expenses versus missing courier, POS, or supplier money, and what did you do about it?"* | **Accepted** |
| **Q4** | Last 2–3 courier COD payouts: a time settlement or return didn't match | **Mostly strong** (concrete, past-tense). **Mildly leading** (assumes a mismatch occurred); misses checking **actual rupee amount lost/recovered** and **how long it took to spot/dispute**. | Rank 3 (recoverable COD leak) + Step 7/10 multi-courier pivot trigger | *"Walk me through how you checked your last 2–3 courier COD settlement sheets against your bank deposits—did everything match, or was a payout, fee, or returned parcel off? If anything was off, how much was involved and how did you trace or dispute it?"* | **Accepted** |
| **Q5** | Last time tracking down missing supplier bill, petty cash, or staff advance at month-end | **Too broad** (bundles 3 unrelated items at once); **mildly leading** (assumes they chase missing slips at month-end rather than ignoring them). | Rank 3 (time cost) + Test 7 / KSoR Rules 10–11 receipt completeness | *"Think about the last time you paid a supplier or counter expense in cash or via WhatsApp transfer—how was that receipt saved, and what happened the last time a slip or WhatsApp screenshot went missing when you checked the month?"* | **Accepted** |
| **Q6** | Who handles daily hisab-kitab & annual FBR filing + total paid over last 12 months | **Strong core, critical scope gap:** lumps annual FBR filing fees together with monthly bookkeeping spend, which risks a **false positive on Rank 1's kill criterion** (`problem.md` §3 explicitly excludes annual FBR fees). Also misses *what they got back* and *what stayed unanswered*. | **Rank 1** (non-tax monthly spend & unmet bookkeeping need) | *"Walk me through every rupee you paid over the past 12 months for bookkeeping, a part-time munshi, software, or tax filing—separating annual FBR filing fees from anything paid for monthly hisab-kitab. What did you actually get back each month, and what questions about your shop's money were still left unanswered?"* | **Accepted** |
| **Q7** | When sending records to tax adviser/munshi, what cash or personal/BC transfers do you keep separate? | **High socially desirable / evasive risk:** asking directly "what cash do you hide/keep separate from your tax adviser?" feels like an FBR interrogation and triggers polite denial. Also assumes they currently use a tax adviser/munshi. | **Rank 2** (trust to share unedited bank, till, and BC records) | *"Think back to the last time you shared shop records with an outsider—like a tax adviser, munshi, or software. Which exact files or registers did you hand over, and which day-to-day items—like counter cash, personal bank transfers, or family/BC money—did you keep in your own notebook instead?"* | **Accepted** |
| **Q8** | *"If an outside bookkeeping service helped reconcile your channels each month—without filing FBR taxes or tracking bottle-by-bottle stock—what would make you hesitate..."* | **FAIL — Future-facing ("If...") + Subtle Pitch!** Describes Ledger Desk's exact offer and scope, then asks for a hypothetical prediction. Will produce vague, polite answers instead of real past trust boundaries or real priority between stock shrinkage and cash reconciliation. | Intended: **Rank 1 + Rank 2** *(fails both as currently written because it is hypothetical)* | **Replace with two clean past-tense questions (or keep 10 total by merging Q1/Q4 follow-up):**<br>• **Q8a (Rank 2 — Past trust boundary):** *"Has anyone outside your family ever asked to see your full monthly bank statements or daily till counts—a bank, tax adviser, partner, or software provider? Walk me through what happened and what you chose to share or hold back."*<br>• **Q8b (Rank 1 — Cash vs. Stock/Tax priority without pitching):** *"Thinking back over the last three months, when you felt unsure how the shop actually performed, what worried you more—uncounted bottle/stock shrinkage, FBR tax paperwork, or cash and channel payouts not matching? Tell me about the specific moment that frustrated you."* | **Accepted** |
| **Q9** | Last software, khata app, or POS tried: what worked and why kept/dropped | **Strong / Clean.** Past-tense, specific, uncovers real switching history and competitor failure modes (`market.md` §2). Minor upgrade: probe **staff usage** to test the cashier blocker (`market.md` §4). | Indirect competitors + operational feasibility (staff blocker) | *"Tell me about the last app, POS machine, Excel sheet, or khata app you tried for your shop—walk me through how you and your staff actually used it in the first month, and what made you keep it or stop using it."* | **Accepted** |
| **Q10** | Who else in shop/family weighs in before paying for a new monthly service | **General / Hypothetical:** asks for a general rule ("before you pay for a new service") rather than a real past decision; owners often claim "I decide alone" until asked about a specific past purchase. | Buyer / Influencer / Blocker map (`market.md` §4) + Test 4 | *"Think about the last paid service or tool you signed up for at the shop—like a POS machine, courier account, tax adviser, or marketing help. Walk me through who else you consulted before saying yes, and whether anyone pushed back."* | **Accepted** |

---

## 3. Audit Checks: Riskiest Assumptions, Pitch Check & Deflection Probes

### Coverage Check Against `venture/docs/problem.md` & `venture/docs/market.md`

| Requirement | Covered by Draft? | Audit Verdict |
| --- | :---: | --- |
| **Rank 1:** Willingness to pay for cash-basis management accounts *excluding* FBR tax filing & SKU-level COGS | Partial (Q6, Q8) | **Needs fix:** Q6 must separate monthly non-tax spend from annual FBR fees; Q8 must drop the hypothetical pitch and replace it with Q8b (past-tense frustration priority). *(Note: the behavioral "share 1 redacted month of records" gate runs in Steps 13–14, never as a pitch during Step 12 discovery.)* |
| **Rank 2:** Trust to share complete, unedited bank, wallet, till, and BC records | Partial (Q7, Q8) | **Needs fix:** Q7 needs non-accusatory framing to avoid polite denial; Q8 must switch from hypothetical "would you hesitate" to past-tense Q8a ("the last time an outsider asked to see full bank/till records"). |
| **Rank 3:** Real, noticed `≥Rs. 15,000/month` unexplained gap (recoverable leakage vs. petty cash) | Yes (Q2, Q3, Q4, Q5) | **Needs minor sharpening:** Q2 should ask personal hours spent; Q3 must explicitly separate recoverable channel/supplier leakage from unlogged petty cash. |
| **Step 10 Guardrail:** Multi-courier vs. single-courier COD check (PostEx defense) | Partial (Q1, Q4) | **Needs fix:** Add explicit count of which couriers were used last month in Q1/Q4 so we know whether PostEx alone solves their COD pain. |
| **No-Pitch Check:** Zero pitching of Ledger Desk anywhere in the guide | **Failed on Q8** | **Fix required:** Remove Q8's hypothetical description of Ledger Desk ("If an outside bookkeeping service helped reconcile your channels..."). |

### Deflection Probes (For Moments Owners Give Vague or Polite Answers)

1. **The "Everything is fine / I know my numbers" Probe:**
   - *When they say:* "Hisab-kitab is fine mostly, I know my business from my bank balance."
   - *Probe:* **"When was the last time it *wasn't* fine—even a small surprise where cash, a courier payout, or a supplier bill didn't match what you expected? Walk me through that specific week."**
2. **The "General / Opinion" Deflection Probe:**
   - *When they say:* "Usually couriers delay things" or "Normally my munshi handles all of that."
   - *Probe:* **"Take me back to last month specifically—not usually, just last month. What happened step by step, and what number or message did you actually look at?"**
3. **Bonus Silence / "Why?" Probe (for emotional or trust hesitation):**
   - *When they pause or give a clipped answer on cash/bank sharing:* Wait 3 full seconds silently, then ask: **"What made you handle it that way last time?"**

### Open Note on Secondary Persona (External FBR Tax Advisers)

- Because `target-profile.md` includes **2–3 interviews with External FBR Tax Advisers (Persona 2)**, the shop-owner questions above will not apply to them directly. Once you accept/reject the audit table above, decide whether to add a short **5-question Persona 2 addendum** to this guide (covering: what messy retail clients hand them each month, how much they charge for monthly cleanup vs. annual FBR filing, what records clients hold back, and what happened the last time a retail client brought pre-reconciled books).

---

## 4. Revised Final Interview Guide (Shop Owners — Personas 1A & 1B)

*Before Question 1: Deliver `venture/docs/discovery/consent.md` (explicitly stating **"no audio recording / koi recording nahi hogi"**) and record consent status in `venture/evidence/discovery-tracker.csv`. Confirm quick screening basics naturally (single location, 2–10 paid staff excluding owner, no full-time in-house accountant).*

> **Field Delivery Rules (From Step 11.5 Rehearsal):**
> 1. **Ask one short question per breath**—never stack 3 sub-questions at once or list all 4 payment channels upfront before letting the owner answer.
> 2. **Expect Rs. 0/month DIY as the baseline:** Most Karachi 2–5 staff shops (and ~60%+ of 6–10 staff shops) pay Rs. 0/month for ongoing bookkeeping and only pay annually for FBR tax filing. When an owner says "Rs. 0/month," probe *why* they haven't paid for monthly help and what concrete cash/COD leaks went unfixed.
> 3. **Never bundle counter cash / BC privacy into the FBR tax question:** Keep Q6 (spend) and Q7 (what gets shared vs. kept in a personal diary) strictly separate so owners don't become defensive.

### Part A: Payment Channels & Monthly Close Reality (Minutes 1–8)

1. **Payment channels & courier count *(Screening + Step 10 multi-courier check — ask in two short breaths)*:**  
   - *Breath 1:* *"Thinking about last month's sales, which payment methods did customers actually use to pay your shop, and roughly what share came through each?"* *(Let them name channels unprompted.)*
   - *Breath 2:* *"For courier orders last month, which courier companies did you use?"*
2. **Last month's close workflow & owner hours *(Rank 3 — days 1–7 trigger & ≥6 hrs threshold)*:**  
   *"Tell me about the first week of this month: walk me through step by step what you actually did to check how last month went, which numbers or records you compared, and roughly how many hours you personally spent on it."*
3. **Unexplained gap — recoverable leakage vs. petty cash *(Rank 3 — ≥Rs. 15,000/mo kill criterion)*:**  
   *"In the last three months, has there been a month where the money in your bank and cash drawer didn't line up with your sales totals? If yes, walk me through the most recent one—roughly how big was the gap, how much turned out to be unlogged small expenses versus missing courier, POS, or supplier money, and what did you do about it?"*
4. **Courier COD reconciliation *(Rank 3 + Step 7/10 multi-courier pivot trigger)*:**  
   *"Walk me through how you checked your last 2–3 courier COD settlement sheets against your bank deposits—did everything match, or was a payout, fee, or returned parcel off? If anything was off, how much was involved and how did you trace or dispute it?"*
5. **Receipt capture & missing slips *(Rank 3 + Test 7 / KSoR Rules 10–11)*:**  
   *"Think about the last time you paid a supplier or counter expense in cash or via WhatsApp transfer—how was that receipt saved, and what happened the last time a slip or WhatsApp screenshot went missing when you checked the month?"*

### Part B: Current Spend, Privacy Boundaries & Real Priorities (Minutes 9–17)

6. **Last 12 months' spend — monthly bookkeeping vs. annual FBR filing *(Rank 1 kill criterion — DIY Rs. 0/month baseline)*:**  
   *"Walk me through every rupee you paid over the past 12 months for bookkeeping, a part-time munshi, software, or tax filing—separating annual FBR filing fees from anything paid for monthly hisab-kitab. What did you actually get back each month, and what questions about your shop's money were still left unanswered?"*  
   *(If Rs. 0/month ongoing bookkeeping—the expected Karachi baseline—follow up: "What made you handle monthly hisab-kitab yourself instead of paying someone for it over the past year?")*
7. **What gets shared vs. kept separate *(Rank 2 kill criterion — ask separately from FBR tax!)*:**  
   *"Think back to the last time you shared shop records with an outsider—like a tax adviser, munshi, or software. Which exact files or registers did you hand over, and which day-to-day items—like counter cash, personal bank transfers, or family/BC money—did you keep in your own notebook instead?"*
8. **Past bank/till sharing boundary *(Rank 2 — replaces hypothetical Q8)*:**  
   *"Has anyone outside your family ever asked to see your full monthly bank statements or daily till counts—a bank, tax adviser, partner, or software provider? Walk me through what happened and what you chose to share or hold back."*
9. **Biggest recent worry — stock shrinkage vs. tax vs. cash/payouts *(Rank 1 — replaces hypothetical Q8 without pitching)*:**  
   *"Thinking back over the last three months, when you felt unsure how the shop actually performed, what worried you more—uncounted bottle/stock shrinkage, FBR tax paperwork, or cash and channel payouts not matching? Tell me about the specific moment that frustrated you."*

### Part C: Tools Tried & Decision-Makers (Minutes 18–20)

10. **Past software/POS/khata attempts & staff adoption *(Indirect competitors + staff blocker)*:**  
    *"Tell me about the last app, POS machine, Excel sheet, or khata app you tried for your shop—walk me through how you and your staff actually used it in the first month, and what made you keep it or stop using it."*
11. **Last paid-service buying decision *(Buyer/influencer/blocker map + Test 4)*:**  
    *"Think about the last paid service or tool you signed up for at the shop—like a POS machine, courier account, tax adviser, or marketing help. Walk me through who else you consulted before saying yes, and whether anyone pushed back."*

*(Close by thanking them for their time and asking: "Is there another independent shop owner in your circle whose monthly hisab-kitab setup is totally different from yours that I should learn from?" — never pitch Ledger Desk.)*

---

## 5. Persona 2 Addendum — External FBR Tax Advisers (5 Past-Tense Questions, 15–20 Minutes)

*Used for our **2–3 parallel influencer interviews** (counted separately from the 10-shop owner qualification sample). Deliver `consent.md` first; never pitch.*

1. **TA-1 (How retail records arrive today):**  
   *"Thinking about the last 3–4 independent retail shop clients (2–10 staff) who sent you records for their accounts or FBR filings—what exact format did those records arrive in, and roughly how many hours did your office spend cleaning them up?"*
2. **TA-2 (Real pricing split — annual tax vs. monthly bookkeeping):**  
   *"Over the past 12 months, for single-location retail shops with 2–10 staff, what did you actually charge for annual FBR filing alone versus ongoing monthly bookkeeping or sales-tax reconciliation—and roughly how many of those shops paid for monthly work?"*
3. **TA-3 (What retail clients hold back — Rank 2 corroboration):**  
   *"Thinking back to last tax season, what parts of a retail shop's money—such as counter cash, personal bank transfers, courier COD payouts, or BC/committee payments—did shop owners typically leave out of the files they handed you?"*
4. **TA-4 (Unanswered client questions & friction):**  
   *"Tell me about the last time a retail shop client asked you a question about their monthly profit, missing cash, or courier deductions that you couldn't answer from the records they gave you—what happened?"*
5. **TA-5 (Partner vs. Blocker behavior — past precedent):**  
   *"Has a retail client ever brought you monthly cash-basis summaries or software reports prepared by someone else—an app, a munshi, or an outside bookkeeper? Walk me through what happened: did it save your team time, create extra cleanup work, or affect your monthly fee?"*

---

## 6. Summary of Audit Changes Made

- **Eliminated the only pitch & hypothetical question (Q8):** Removed *"If an outside bookkeeping service helped reconcile your channels..."* and split it into two past-tense questions (Q8 on past bank/till sharing boundaries and Q9 on real recent frustration between stock shrinkage, FBR paperwork, and cash/payout mismatches).
- **Protected Rank 1 from false positives (Q6):** Separated annual FBR tax-filing fees from ongoing monthly bookkeeping/munshi spend and added *"what did you get back / what stayed unanswered."*
- **Reduced defensive/evasive bias (Q3, Q7):** Reframed Q3 neutrally (not presuming a mismatch) while separating recoverable channel leakage from petty cash; softened Q7 so keeping personal/BC notebooks feels normal rather than like an FBR audit.
- **Closed Step 9 & Step 10 evidence gaps (Q1, Q2, Q4, Q5, Q9, Q10):** Added last-month courier count (Step 10 PostEx defense), owner personal hours (`≥6 hrs/mo`), staff adoption checks (`market.md` blocker), and anchored Q11 to the *last* actual paid service decision.
- **Added Persona 2 addendum (TA-1 to TA-5):** Dedicated 5-question past-tense guide for the 2–3 parallel external FBR tax-adviser interviews.
- **Folded in Step 11.5 rehearsal & Karachi ground-truth upgrades:** Split Q1 into two spoken breaths (never listing all 4 channels upfront), added an explicit "never bundle cash/BC privacy into the FBR tax question" delivery guardrail, and added a follow-up probe on Q6 specifically for the majority **Rs. 0/month DIY** baseline.
