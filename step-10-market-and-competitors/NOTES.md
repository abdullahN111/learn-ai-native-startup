# Step 10: Market and Competitors — Notes

**Done when:** Step 10 is done when `venture/docs/market.md` contains our 4-tier competitor map (with strongest competitor cases and API/marketplace notes), grouped public-review complaints with verified source links, bottom-up TAM/SAM/SOM sizing, buyer/influencer/blocker map, three sourced trends, and our road-to-scale math with my written verdict, alongside updated `venture/docs/decision-log.md` and `step-10-market-and-competitors/NOTES.md`.

---

## Road-to-Scale Initial Guess (Written Before AI Checks the Math)
- **Target valuation:** **$10M USD** (~PKR 2.76B) over 5–7 years.
- **Assumed revenue multiple (and why):** **4× ARR** — because Ledger Desk sells AI-assisted finished bookkeeping work with mandatory human reviewer sign-off (service-plus-software margins, typically valued lower than pure 8×–10× self-serve SaaS).
- **Price anchor:** **PKR 7,500/month** (~$27.17/mo, or ~$326/yr per shop) as our conservative floor.
- **Initial guess on whether our market can carry it:** Standalone fragrance/attar/cosmetics shops in Pakistan alone (SAM-Narrow ~$805K–$1.07M/yr) **cannot** carry a $10M valuation—even capturing 100% of those 2,470 shops would only be ~$3.2M–$4.3M at 4×. Initial leaning before seeing the math: either build a strong, profitable bootstrapped company in Pakistan's broader specialty retail market (`SAM-Broad`), OR expand into adjacent local retail verticals first and then GCC/UAE specialty retail shops (where monthly ARPU is 5×–8× higher) to reach venture scale.

---

## Source Link Verification Log
- **Verified by founder (`2026-12-15`):** Opened and checked the external source links in `venture/docs/market.md` (including all 7 replaced canonical URLs after catching the broken `pbs.gov.pk/content/economic-census` and 6 other stale links) and confirmed they resolve properly with zero broken links remaining.

---

## What I Did
- Mapped Ledger Desk's competitors across **four tiers** (Direct, Indirect including DIY registers/Excel/free khata apps, Possible Acquirers, and Adjacent Players) in `venture/docs/market.md`, documenting pricing, target buyers, verified source URLs, `[Unconfirmed]` flags, and incumbent API/app-marketplace maturity for PPP (confirming Native First now and QBO/Xero/Zoho adapters in Step 45).
- Wrote the strongest salesperson's case for why each of the **five most important competitors** wins over Ledger Desk, and grouped recurring customer complaints from public reviews (Google Play, Capterra, G2, Trustpilot) with links and zero reviewer names.
- Built a **bottom-up TAM, SAM (Narrow & Broad), and SOM** model anchored to the PBS Economic Census 2023, SMEDA, and SBP FY26 Payment Systems Review, challenging every assumption as a skeptical investor and headlining the **smallest defensible SOM (PKR 2.25M/yr ≈ $8.2K/yr from 25 Karachi shops at PKR 7,500/mo)**.
- Mapped the budget holder, influencers, and blockers in our beachhead (§4), documented three sourced regulatory/technological/buyer trends marked as tailwind/headwind (§5), and ran the **road-to-scale work-back** from my $10M target valuation at an assumed 4× ARR multiple ($2.5M ARR = 7,667 PKR shops — impossible in `SAM-Narrow` and indefensible in `SAM-Broad`), sizing three ordered bottom-up expansion markets (Pakistan 7-hub specialty retail, UAE retail/trading SMEs, UK independent specialty retail) and locking my **Choice (a)** written verdict plus Step 10.7 PostEx defense guardrails.
- Logged both Step 10 decisions (`Me`) in `venture/docs/decision-log.md` and synced `venture/CLAUDE.md` to reference `market.md`.

---

## Talk It Through With My Co-Founder (Step 10.7)
- **Best-funded local competitor attack (PostEx):** Role-playing PostEx's VP of Merchant Products exposed that PostEx already sits on thousands of Pakistani merchants' COD settlements and can bundle single-courier COD-to-bank reconciliation for **PKR 0/month** (cross-subsidized by shipping volume and upfront COD financing). However, PostEx will never copy offline counter cash, handwritten supplier bills, cross-courier reconciliation (TCS/Leopards/Trax), or human ACCA/CA reviewer sign-off for tiny 2–10 staff physical shops.
- **My three decisions (logged in `venture/docs/decision-log.md` and added to `venture/docs/market.md` §6.5):**
  1. **Defending against PostEx's free COD bundling:** Keep our Step 7 fallback pivot only if Step 12 shows owners need **multi-courier + POS + cash-to-bank reconciliation** across all channels (PostEx, TCS, Leopards, Raast, POS cards, and till cash)—never single-courier COD alone.
  2. **Karachi proof-wedge graduation gate:** Graduate Karachi once we hit **10–15 paying shops** with **2 consecutive months of on-time closes under 35 minutes of human review per shop**, hard-capped at **6–9 months** from launch so we never get trapped in a $27/mo market.
  3. **Stage 1 as a bridge, not a grind:** Cap Stage 1 (broader Pakistan specialty retail) strictly as a **15–30 shop cash-flow bridge** to prove the core AI Worker and DSoR port, then move directly to **Stage 2 (UAE SMEs via Zoho/Xero/QBO adapters)**.

---

## Dr. Gilsdorf Review Rounds (Step 10.8)

### Round 1 (Before Polish Fixes)
- **Correctness — 9.1 / 10:** `venture/docs/market.md` covers all six required sections (4-tier competitor map with incumbent API/marketplace notes and top-5 strongest cases, grouped public-review complaints with links, bottom-up TAM/SAM/SOM headlining the smallest defensible SOM of PKR 2.25M/yr ≈ $8.2K/yr, buyer/influencer/blocker map, three sourced trends marked tailwind/headwind, and Section 6 work-back arithmetic + 3-stage expansion path + skeptical counter-argument + founder's written Choice (a) verdict), `venture/docs/decision-log.md` logs both Step 10 decisions honestly under `Me`, and `venture/CLAUDE.md` stays concise (31 lines, <60). *Gaps found:* (1) Section 6.3's Blended Path Illustration still showed 400 Pakistani shops after the founder capped Stage 1 at 15–30 shops in Step 10.7; (2) Stage 2 (UAE) and Stage 3 (UK) bookkeeping retainer benchmarks lacked explicit `[Unconfirmed — verify live firm quotes]` tags alongside the public links; (3) checklist item 12 in `NOTES.md` had a minor pronoun typo (`how I got past it` vs. `how you got past it`).
- **Safety, tenant isolation & privacy — 9.7 / 10:** Full audit across `venture/docs/market.md`, `venture/docs/decision-log.md`, `venture/CLAUDE.md`, and `step-10-market-and-competitors/NOTES.md` confirmed **0 secrets, 0 reviewer names, 0 personal details, 0 customer data, and 0 academy-owned files edited**.
- **Clarity for a reader — 9.2 / 10:** Clean tables, explicit `[Unconfirmed]` flags, transparent PKR↔USD math, and sharp operational capacity check (~160 close-week reviewers at PKR 7,500/mo), minus the Stage 1 blended-path mismatch caught above.

### Round 2 (After Polish Fixes, Link Audit & Founder Verification)
- **Correctness — 9.7 / 10:** Aligned Section 6.3's Stage 1 note and Blended Path Illustration strictly with the founder's Step 10.7 15–30 shop cap (30 PK + 650 UAE + 400 UK = $2.51M ARR across 1,080 shops, 7.1× lower close-week review load), explicitly tagged UAE/UK monthly firm retainer benchmarks as `[Unconfirmed — verify live firm quotes]`, caught and replaced all 7 broken/stale external URLs (including `pbs.gov.pk/content/economic-census` and `sbp.org.pk/dfs/raast-p2m.htm`) with verified live canonical links confirmed by the founder, and completed all founder-only `NOTES.md` sections (9/10 solo practice score, *What I Would Do Differently*, and 3-line *Reflection*).
- **Safety, tenant isolation & privacy — 9.8 / 10:** Re-verified 0 secrets, 0 reviewer names, 0 personal details, 0 customer data, and 0 academy-file edits across all Step 10 files (`git status --short` verified).
- **Clarity for a reader — 9.7 / 10:** Sections 1–6 read cohesively end-to-end with zero contradiction between Section 3 sizing, Section 6.3 expansion math, Section 6.5 verdict/guardrails, and `decision-log.md`.

### Open Items & Things Not Yet Verifiable
- **Real buyer & pricing validation (unverifiable until Steps 12–13):** Every sub-segment filter marked `[Unconfirmed]` in `venture/docs/market.md` (fragrance/cosmetics shop share, local munshi tariff range, COD/RTO percentages, PKR 7,500–10,000/mo willingness to pay) will be ground-truthed with 10+ qualifying Karachi shop owners in Steps 12–13.
- **Remaining founder action:** Review the full diff in GitHub Desktop (including the verified `[x]` tag-checklist updates in Steps 00, 07, 08, and 09 `NOTES.md`), commit as `step-10: add 4-tier market map, bottom-up sizing, expansion path, and scale verdict`, tag `step-10-done`, and push.

---

## What I Would Do Differently
Next time, I would check the UAE/UK expansion math and human-review capacity limits earlier in the step before estimating broad local shop counts, so we spot ARPU and SLA bottlenecks right away.

---

## Practice Questions (Unassisted)
- **Score:** **9 / 10** (answered all 10 questions on my own before opening the `<details>` answer key)
- **Domains of misses:**
  - **Q4:** *Domain 2, Idea Validation and Customer Discovery (2.3 Problem Hypotheses and Markets)* — missed selecting both indirect alternatives (`C` and `D`).

---

## Reflection
- **What I learned:** Bottom-up market sizing (TAM/SAM/SOM) combined with competitor reality checks exposes when a local market is great for proving an AI workflow but too low-ARPU to reach venture scale on its own.
- **What was hard and how I got past it:** Separating realistic addressable shops from inflated national retail statistics and accounting for free courier/khata workarounds was tough; I got past it by using conservative floors and setting a strict Karachi graduation gate before expanding to UAE/UK.
- **What I will learn next on my own:** How to design non-leading customer discovery interview scripts in Step 11 that uncover real past behavior without pitching Ledger Desk.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo
- [ ] This step's work is committed in `venture/`, with your notes in `step-10-market-and-competitors/NOTES.md` *(pending — commit yourself after reviewing the full diff)*
- [x] No secrets, no real person's personal details and no customer data are committed
- [x] `market.md` has all six sections, with competitors in four tiers and the strongest case for each
- [x] The market size is built bottom-up, and its headline is the smallest defensible number, not the largest
- [x] Section 6, the road to scale: your target worked back to revenue and customers, checked against your SAM, an expansion path if one market isn't enough, and your verdict in your own words
- [x] Every source is linked, and you opened and checked each one (say so in `NOTES.md`)
- [x] No reviewer's or other person's name is copied into the repo
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-10-done` and pushed *(pending — complete yourself in GitHub Desktop after reviewing the diff)*
