# Step 11: Plan Customer Discovery — Notes

**Done when:** Step 11 is done when `venture/docs/discovery/` contains our `target-profile.md`, audited `interview-guide.md`, bilingual `outreach.md`, `consent.md`, and PII-free `discovery-tracker.csv` (in `venture/evidence/`), after rehearsing a mock interview and logging our outreach priority decision in `venture/docs/decision-log.md`.

---

## What I Did

- Defined our qualification gate (single-location, 2–10 paid staff excluding owner, no full-time in-house accountant, ≥3 of 4 payment channels) and personas (`Persona 1A` modern 2–5 staff hybrid shops, `Persona 1B` established 6–10 staff bazaar shops, and `Persona 2` external FBR tax advisers as a separate 2–3 interview influencer track) in `venture/docs/discovery/target-profile.md`.
- Made my initial outreach priority call, weighed my co-founder's challenge against three alternative orderings, and locked **Option B + Option C (Interleaved 50/50 Primary Wave from Week 1 + Parallel Tax Advisers)** in `venture/docs/discovery/target-profile.md` and `venture/docs/decision-log.md`.
- Wrote my 10-question discovery interview guide by hand first in `venture/docs/discovery/interview-guide.md`, had my co-founder audit every question for leading, future-facing, broad, socially desirable, and pitch flaws, accepted all 10 rewrites (eliminating Q8's hypothetical pitch, separating annual FBR fees from monthly spend in Q6, softening Q7's cash/BC framing, and adding multi-courier count, owner hours, and recoverable-leakage checks), and added a 5-question past-tense addendum for Persona 2 tax advisers plus deflection probes.
- Created bilingual (English + natural Roman Urdu) outreach messages across all 4 channels with a strict max-2 follow-up cadence (`venture/docs/discovery/outreach.md`), bilingual notes-only-by-default consent and privacy scripts (`venture/docs/discovery/consent.md`), and the PII-free `venture/evidence/discovery-tracker.csv` (headers only, zero rows). Confirmed my private outreach list and raw notes live strictly outside this Git repository.

---

## Mock Interview Rehearsal (Step 11.5)

- **Scenario rehearsed:** Busy, polite, mildly disinterested Karachi established 6–10 staff fragrance/attar shop owner (Persona 1B) during a quiet afternoon walk-in.
- **What worked well:** Zero pitching; natural Karachi Roman Urdu rapport (*"ohh sahi sahi"*, picking up the interviewee's mention of *"apka bhatija"*); anchoring directly to *"is month k first week"* and *"pichle 2–3 mahino"* courier COD mismatches (which cracked the polite *"sab theek hai"* shell and uncovered a realistic multi-courier story).
- **What slipped & how we fixed it:**
  1. **Consent opener:** Realistic 10-minute walk-in ask, but omitted explicit *"no audio recording / koi recording nahi hogi"* — added as a mandatory spoken cue in `venture/docs/discovery/consent.md` and `outreach.md` (with a 10–15 min cold walk-in variant alongside the 20-min scheduled version).
  2. **Q1 stacking & channel listing:** Stacked 3 questions in one breath and listed all 4 payment channels upfront — split Q1 in `interview-guide.md` §4 into two short spoken breaths so owners name their active channels unprompted.
  3. **FBR + Cash/BC collision:** Bundling *"aur kya koi daily counter cash ya BC wagaira aap alag rakhte hain?"* onto the end of the FBR tax question immediately raised defensive pushback — added an explicit field rule in `interview-guide.md` §4 never to bundle cash/BC privacy into the FBR spend question.
  4. **Missed probes on *"sab theek hai"*:** Caught the courier breadcrumb well, but skipped probing personal owner hours and petty-cash vs. recoverable-leakage size right away.
- **Critical Karachi Ground-Truth Correction (Founder Reality Check):** During the rehearsal, the AI persona claimed to pay both Rs. 8,000–10,000/month to a tax consultant *and* Rs. 6,000/month to a part-time *munshi*. **Ground-truth correction:** In Karachi, 2–5 staff retail shops almost never pay monthly retainers for both, and even among 6–10 staff shops having both on monthly retainers is roughly **60%+ unlikely**. Most owners run **DIY paper registers / WhatsApp tracking at Rs. 0/month** and pay an adviser only once a year for annual FBR tax filing. Therefore, our primary competitor in most shops is **DIY / doing nothing (Rs. 0/month)**—not displacing a Rs. 15,000/month retainer. Updated `venture/docs/discovery/target-profile.md` (Personas 1A & 1B) and `venture/docs/discovery/interview-guide.md` (Q6 DIY follow-up probe) so Step 12 explicitly tests whether owners spending Rs. 0/month today will pay for monthly channel/COD reconciliation.

---

## Dr. Gilsdorf Review Rounds (Step 11.6)

### Pass-or-Fail Checks (Testing Targets & Submission Checklist)
- **Every riskiest assumption tested by ≥1 question about the past:** **PASS** — Rank 1 (Q6, Q9), Rank 2 (Q7, Q8), Rank 3 (Q2, Q3, Q4, Q5), plus Step 10 multi-courier check (Q1, Q4) and zero pitching anywhere in `interview-guide.md` §4–§5.
- **Tracker has no column that could hold a name, email, phone, or company name:** **PASS** — `venture/evidence/discovery-tracker.csv` contains exactly 1 header row (`interview_id,role,segment,company_size_band,channel,status,consent_status,date`) and 0 data rows.
- **Zero secrets, personal details, customer data, or academy-file edits:** **PASS** — line-by-line inspection across all 7 Step 11 files confirmed 0 names, 0 emails, 0 phone numbers, 0 street addresses, 0 shop names, 0 social handles, and 0 academy-owned files touched.

### Round 1 (Before Polish Fixes)
- **Correctness — 9.1 / 10:** All required files (`target-profile.md`, `interview-guide.md`, `outreach.md`, `consent.md`, `discovery-tracker.csv`, `decision-log.md`, `NOTES.md`) existed with the founder's verbatim hand-written draft preserved, full 10-row audit table, finalized past-tense guide, Persona 2 addendum, bilingual outreach/consent scripts, and locked Option B + Option C priority decision. *Gaps found:* (1) `target-profile.md` over-assumed monthly *munshi* + tax retainers on Persona 1B instead of the founder's Karachi ground-truth **Rs. 0/month DIY baseline**; (2) `interview-guide.md` §4 lacked the Step 11.5 rehearsal field rules (split Q1 into 2 spoken breaths, never bundle cash/BC into FBR tax, Q6 probe for Rs. 0/month DIY owners); (3) `outreach.md` Channel 1 asked for 20 minutes on cold walk-ins rather than the realistic 10–15 minutes used in rehearsal, and its bottom tracker note omitted `consent_status`.
- **Safety, tenant isolation & privacy — 9.8 / 10:** Zero real names, shop names, phone numbers, emails, street addresses, or customer data across all files; `discovery-tracker.csv` has 0 PII columns and 0 rows; notes-only default enforced in `consent.md`. *Minor polish:* highlight *"no audio recording / koi recording nahi hogi"* as a bold mandatory spoken cue so it is never dropped during fast walk-ins.
- **Clarity for a reader — 9.3 / 10:** Clean tables, natural Karachi Roman Urdu, crisp separation between hand-written draft (§1), audit table (§2), finalized owner guide (§4), and tax-adviser addendum (§5); minor friction from 20-min vs. 10–15 min walk-in mismatch and missing rehearsal field rules.

### Round 2 (After Polish Fixes)
- **Correctness — 9.7 / 10:** Folded the founder's Karachi **Rs. 0/month DIY baseline** into `target-profile.md` (Personas 1A & 1B) and `interview-guide.md` (Q6 DIY follow-up probe), added the three Step 11.5 rehearsal field delivery rules (2-breath Q1, Rs. 0/month baseline, strict separation of FBR spend from cash/BC privacy), aligned `outreach.md` Channel 1 and `consent.md` to 10–15 min cold walk-ins / 20-min scheduled calls, and synced `outreach.md`'s tracker column reminder with `venture/evidence/discovery-tracker.csv`.
- **Safety, tenant isolation & privacy — 9.9 / 10:** Re-inspected every modified file (`target-profile.md`, `interview-guide.md`, `outreach.md`, `consent.md`, `discovery-tracker.csv`, `decision-log.md`, `NOTES.md`): 0 secrets, 0 personal details, 0 shop names, 0 customer data, explicit mandatory *"no audio recording"* cue in both `outreach.md` and `consent.md`, and private outreach list confirmed outside Git.
- **Clarity for a reader — 9.7 / 10:** Cohesive end-to-end discovery kit ready to carry straight into Step 12 field execution; clear audit trail from hand-written draft → audit table → rehearsal critique → finalized guide.

### Open Items & Things Not Yet Verifiable
- **Real market & buyer validation (unverifiable until Step 12):** Actual Karachi response rates (walk-ins vs. WhatsApp/Instagram vs. warm referrals), true share of Rs. 0/month DIY vs. paid-munshi shops, real recoverable leakage amounts, and owner cash/BC sharing boundaries cannot be verified until we conduct 10+ real interviews in Step 12.
- **Founder-only items remaining before committing `step-11-done`:**
  1. Confirm your fork is synced with the academy repo in **GitHub Desktop**.
  2. Read the full diff in **GitHub Desktop** (verify zero secrets, zero personal details, zero customer data, and zero academy-file edits), tick the final Git checklist boxes if desired, commit as `step-11: plan customer discovery, audited guide, bilingual outreach/consent, and anonymized tracker`, tag `step-11-done` in **History**, and click **Push origin**.

---

## What I Would Do Differently

Next time, I would separate each spoken question into one short past-tense breath from the start—instead of stacking multiple channels or bundling cash/BC privacy into the FBR tax question—and anchor our local baseline on Rs. 0/month DIY shops right away.

---

## Practice Questions (Unassisted)

- **Score:** **8 / 10** (answered all 10 questions on my own before opening the `<details>` answer key: `1.A 2.C 3.B 4.A,D 5.D 6.B 7.B 8.A 9.D 10.C`)
- **Domains of misses:**
  - **Q5** *(answered D, key C):* *Domain 5, Trust: Security, Compliance and Honest Evidence (5.3 Real People, Privacy and Honest Evidence)* — phone numbers are personal data and never belong in the repository tracker.
  - **Q7** *(answered B, key D):* *Domain 2, Idea Validation and Customer Discovery (2.4 Customer Discovery and Prototypes)* — guide audits target leading, future-focused, too-broad, and socially desirable questions rather than adding 1–10 scales.

---

## Reflection

- **What I learned:** Rehearsing an interview out loud reveals how easily stacked questions or bundling cash privacy with FBR tax makes a shopkeeper defensive, whereas asking about one specific recent courier mismatch opens them up.
- **What was hard and how I got past it:** Spotting hidden leading phrasing and separating annual tax filing fees from monthly bookkeeping spend was tricky; I got past it through the question audit table and live Roman Urdu rehearsal debrief.
- **What I will learn next on my own:** How to run 10+ real, non-leading discovery interviews with Karachi shop owners and FBR tax advisers in Step 12 and log sanitized evidence without leaking any personal or shop identifiers.

---

## Submission Checklist

- [ ] Your fork is synced with the academy repo *(verify in GitHub Desktop)*
- [ ] This step's work is committed in `venture/`, with your notes in `step-11-plan-customer-discovery/NOTES.md` *(pending founder commit)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified across all Step 11 files; re-verify full diff in GitHub Desktop before committing)*
- [x] `target-profile.md`, `interview-guide.md`, `outreach.md` and `consent.md` are in `venture/docs/discovery/`
- [x] The guide was written by hand first, and the audit's findings and your changes are recorded
- [x] `discovery-tracker.csv` is anonymized, and your outreach list with real names is kept outside the repo
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-11-done` and pushed *(pending founder tag & push)*
