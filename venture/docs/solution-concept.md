# Solution Concept — Ledger Desk (`venture/docs/solution-concept.md`)

**Status:** Version 2 — Revised From Step 14 Prototype Sessions (`2026-12-16`; `n = 3` independent qualifying shops + `1` excluded supplementary family testbed — below 5-session target)  
**Grounded In:** `venture/docs/vertical-decision.md`, `venture/docs/problem.md` (Version 4), `venture/docs/review-contract.md` (Version 1.0), `venture/docs/first-price.md` (Version 1.0), `venture/evidence/interviews/synthesis-1.md`, `venture/evidence/prototype-sessions.md`.

---

## 1. The Solution in One Paragraph (Version 1)

**Ledger Desk** delivers a finished, human-verified **cash-basis Monthly Close Pack** within 3 business days of month-end for independent 2–10 staff specialty fragrance, attar, and cosmetics shops (and adjacent fragrance-trade suppliers) that have no full-time in-house accountant. Instead of forcing busy owners to learn self-serve accounting software, Ledger Desk takes their complete monthly business bank/Easypaisa statements, supplier slips, and daily till counts over WhatsApp, runs deterministic tie-outs and approved KSoR rules (Rules 01–20), sends a brief mobile check-in to clear only the few flagged discrepancies, and—after sign-off by a qualified Domain Reviewer (`human:expert`)—returns a 1-page cash-basis management P&L, matched supplier summary, Exception Summary, and tax-adviser handover schedules for a time-boxed **PKR 3,500/month Founding Pilot** (explicitly excluding FBR tax filing, SKU-level accrual COGS/stock valuation, and audited *udhaar* ledgers).

---

## 2. The One Core Interaction (Option B — Tightened Exception-to-Close-Pack)

> **Core interaction:** A shop owner receives a 3-item mobile WhatsApp-style month-end check-in for flagged discrepancies using synthetic Karachi shop data—(1) an **unmatched Easypaisa / bank customer transfer**, (2) an **unlabelled cash supplier run / personal draw** (testing KSoR Rules 05/06/07/10/20 intake honesty), and (3) a **small daily till variance** exceeding KSoR Rule 11's `Rs. 500/day` threshold—answers or skips each one, and immediately inspects the resulting **1-page cash-basis Monthly Close Pack** showing reconciled totals, any **Suspense / Blocked** status if business cash was withheld, and explicit scope boundaries (*No FBR tax filing · No SKU stock counts · No audited udhaar*). Once they finish inspecting the pack, the founder asks **outside the clickable UI** whether they would hand over **1 redacted month of real business records** for a **PKR 3,500/month Founding Pilot** (testing Ranks 1 & 2 behaviorally rather than via a fake in-app button).

### Why This Single Interaction Is the Make-or-Break Exchange
1. **Tests recurring owner behaviour (Workflow + Reviewer Time Guardrail):** Our Step 13 unit economics (`first-price.md`) depend on keeping Domain Reviewer time under `25–35 minutes/close`. If shop owners hesitate, misunderstand, or abandon a 3-question WhatsApp check-in, every close stalls in Suspense and unit economics break.
2. **Works across both Step 12 segments (`INT-01` and `INT-02`):** Using an **unmatched Easypaisa / bank transfer** for Discrepancy #1 (instead of courier COD alone) makes the interaction immediately recognizable to both B2C multi-channel retail shops (`INT-01`) and adjacent B2B/wholesale cash + Easypaisa shops (`INT-02`).
3. **Surfaces Rank 2 (Privacy & KSoR Rules 05, 06, 07, 09, 10, 11, 20) inside the interaction:** Discrepancy #1 separates customer sales from till-to-wallet internal transfers (Rule 09), while Discrepancy #2 includes a personal/committee (*BC*) drawing choice (Rules 05, 20) and an *"I'd rather not say / leave unresolved"* option, so the owner sees directly how Ledger Desk handles withheld items—keeping them **disclosed in Suspense** (Rules 06, 07, 10) rather than silently booking them as business expenses (preserving Step 13 Option A Guardrail #2: complete business-account intake, no fake "clean" packs).
4. **Tests Scope Value Without Fake-Click Noise (Rank 1):** Showing the finished 1-page Close Pack with prominent scope exclusions tests whether a cash-basis management pack actually answers the owner's profit question—or whether they immediately look for *udhaar* receivables or remaining stock (`INT-02`). Keeping the **PKR 3,500/month Founding Pilot ask outside the clickable prop UI** (as a real-world post-task question: *"Would you send 1 redacted month of your real records this week at PKR 3,500/month?"*) prevents zero-cost mockup clicks from masquerading as willingness to pay.

### Workflow vs. Agent Check ([27.1 Workflow or agent](https://agentfactory.panaversity.org/building-ai-workers/agent-architecture/workflow-or-agent/))
This core interaction is a **fixed, deterministic workflow**—not an open-ended autonomous agent. Each flagged discrepancy maps to specific approved KSoR rules (Rules 05, 06, 07, 09, 10, 11, 20), every Close Pack total is computed in plain code, and any skipped or withheld item stays explicitly flagged in Suspense for the Domain Reviewer (`human:expert`) rather than letting an LLM guess an accounting entry.

---

## 3. What the Prop Leaves Out on Purpose

To avoid Step 14's trap of building the product before the evidence is in, `venture/prototype/` intentionally excludes:

| Excluded Area | Why It Is Left Out of the Prop |
| --- | --- |
| **Sign-in, user accounts, database & cloud deploy** | MVP infrastructure (Steps 18–20); adds zero learning about whether the core interaction works and creates throwaway debt. |
| **Real customer data, real shop names, or real statements** | Hard academy rail (`docs/privacy-and-evidence.md`): the prop uses **100% synthetic data** for a fictional shop (*"Zaytoon Fragrance House — Synthetic Demo"*). |
| **Live WhatsApp Cloud API, OCR, and LLM calls** | Pre-staged synthetic discrepancies provoke the exact same owner decisions in an afternoon without API keys, webhooks, or token spend. |
| **Bank PDF upload / raw receipt intake pipeline** | Tested conversationally in the debrief (Rank 2 behavioral ask to share 1 redacted month of real records) rather than building file-upload plumbing now. |
| **Multi-month history, charts, or drill-down ledgers** | Extra screens nobody asked for; blurs whether the 1-page Monthly Close Pack itself earns trust. |
| **Clickable in-app "Sign up for PKR 3,500/month" checkout** | Tapping a fake button in a prop costs nothing and creates false positives on Rank 1; price commitment is tested live after the task. |
| **FBR tax filing, SKU accrual COGS, and audited *udhaar* ledgers** | Deliberately outside Day 1 scope (`review-contract.md`, `first-price.md`); named explicitly on the Close Pack so testers react honestly to what is excluded. |

---

## 4. Version 2 — Revised Solution Concept After Watching Real Users (`2026-12-16`)

### Updated Solution Paragraph (Version 2)
**Ledger Desk** delivers a zero-setup, human-verified **cash-basis Monthly Close Pack** within 3 business days of month-end for independent 2–10 staff specialty retail and fragrance-trade shops with no in-house accountant. Owners send their monthly bank/Easypaisa statements, supplier slips, and daily till counts over WhatsApp; Ledger Desk runs deterministic tie-outs and approved KSoR rules (Rules 01–20), sends a brief WhatsApp check-in with **sender/reference context** for the few flagged items, and—after verification by **one assigned, NDA-bound ACCA/CA accountant** (explicitly never shared with FBR or third parties)—returns a 1-page Close Pack that opens with a **3-number Cash Flow Summary (`Money In · Money Out · Cash Left / Profit`)**. Any unresolved or withheld business item is parked openly as **`Pending 1 Answer Before Final Sign-Off (Held in Suspense)`** with a plain explanation of why deleting an unmatched bank/till line breaks the real cash tie-out (preserving KSoR Rules 06 & 10 without punitive red error framing). Weekly weekend-settled customer credit enters normal cash-basis sales cleanly while open *udhaar* stays an unaudited owner memo alongside rough closing stock. To bridge `Rs. 0/month` DIY hesitation without unvalidated promises, Ledger Desk keeps standard Founding Pilot pricing at **`PKR 3,500/month`** (`guessed`) and adds a strictly capped **1-month free Diagnostic Close** on 1 redacted month for the **first 2–3 Founding Pilot shops** (max `1–2` active concurrently per `founders.md`'s Domain Reviewer cap; direct-cost exposure capped at `~PKR 1,214/shop`) before Month-2 `PKR 3,500/month` billing.

### Specific Changes Driven by Observed Prototype Behaviour (`venture/evidence/prototype-sessions.md`)

| # | What We Observed Testers Actually Do | Change Made in Version 2 (v1 → v2) | Rails Preserved |
| --- | --- | --- | --- |
| **1** | `PROP-01` left Item 1 unresolved, saw red `BLOCKED`, and asked *"What if we remove this 14,500 payment from the ledger?"*; `PROP-03` withheld Item 2 and was alarmed by red `BLOCKED`, needing verbal explanation. | Replaced punitive red `"BLOCKED"` copy with **`"Pending 1 Answer Before Final Sign-Off (Held in Suspense)"`** and added a 1-line plain explanation of why unmatched bank/till lines are parked in Suspense rather than deleted. | **KSoR Rules 06 & 10 unchanged:** unresolved/withheld business cash is never deleted or silently posted as an expense. |
| **2** | `PROP-02` hesitated over the external `"Domain Reviewer"` label seeing their shop's accounts; `PROP-01` and `PROP-02` both hesitated on Item 1 (`Easypaisa`) without sender context. | Re-labelled human sign-off as **"1 assigned, NDA-bound ACCA/CA accountant — never shared with FBR or third parties,"** and added **sender name / last-4-digit reference / receipt preview** to Item 1 WhatsApp prompts. | **`human:expert` sign-off rail unchanged:** every Monthly Close Pack still requires qualified accountant verification under `review-contract.md`. |
| **3** | `PROP-02`, `PROP-03`, and excluded `PROP-04` looked first at Total Sales / Money-In-vs-Money-Out and Net Profit (ignoring the bottom Scope Boundaries box); `PROP-03` rejected free self-serve apps due to setup friction and described Mon–Fri sales settled on the weekend. | Moved a **3-number Cash Flow Summary (`Money In · Money Out · Cash Left / Profit`)** to the very top of the 1-page Close Pack, kept onboarding strictly zero-setup Done-For-You, and explicitly noted that **weekly weekend-settled credit enters normal cash-basis sales** while open *udhaar* stays an unaudited owner memo. | **Day-1 cash-basis scope unchanged:** no FBR tax filing, no SKU accrual COGS, and no audited *udhaar* ledger in base scope. |
| **4** | **`0 / 3` qualifying shops** (`0 / 4` total) committed on the spot to sending 1 redacted month of records at `PKR 3,500/month` from a synthetic prop (`PROP-01`: *"too much right now"*; `PROP-02`: deferred; `PROP-03`: wanted Done-For-You yet hesitated on `Rs. 3,500`). | Kept `PKR 3,500/month` (`guessed`) standard Founding Pilot pricing and added a bounded **1-month free Diagnostic Close** strictly capped to the **first 2–3 Founding Pilot shops** (`1–2` active concurrently per `founders.md`) before Month-2 `PKR 3,500/month` billing. | **Honest unit-economics & Rank 1 discipline:** direct cost capped at `~PKR 1,214/shop` (`first-price.md`); free diagnostic does **not** count as Rank 1 willingness-to-pay proof until Month-2 payment or signed pilot terms convert. |

### Evidence Scope Note Heading Into Step 15 (Idea Gate)
Only **3 independent qualifying shops (`PROP-01`–`PROP-03`) + 1 excluded solo family workflow testbed (`PROP-04`)** were tested (below the Step 14 5-session target), and **0 / 3** committed on the spot to paid onboarding. Both the sample shortfall and the unvalidated Rank 1 (`0/3`) status carry transparently into the **Step 15 Idea Gate**.
