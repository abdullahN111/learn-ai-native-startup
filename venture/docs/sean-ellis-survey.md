# Sean Ellis Product-Market Fit Survey — Ledger Desk (`venture/docs/sean-ellis-survey.md`)

**Date Written:** `2026-12-24`  
**Status:** Ready for Step 26 Pilots (Anonymous Storage Design; Not Yet Sent to Any Real User)  
**Reference:** [The Sean Ellis Test](https://pmfsurvey.com/) · [`metrics.md`](metrics.md) · [`privacy-notice.md`](privacy-notice.md)

---

## 1. When the Survey Is Sent

- **Trigger:** Sent automatically or via a clean one-link message **after a shop's 2nd completed job** — specifically, once the shop has experienced real delivered value twice (e.g., two completed, ACCA-decided monthly close cycles, or a completed Monthly Close Pack plus a second completed billable/close-cycle job), **never** right after signup or after a single read-only query.
- **Why after the 2nd completed job:** A shop that has only signed up or seen one free diagnostic close cannot tell you whether Ledger Desk fits their monthly habit. Waiting until the 2nd completed job filters out curiosity sign-ups while capturing honest feedback before habits harden.
- **Cadence cap:** Sent **at most once per 90 days** per shop, strictly optional, and never gating delivery of a Monthly Close Pack.

---

## 2. The Survey Questions (Plain English / Urdu-Friendly)

Send as a short 3-question form (under 2 minutes to complete, mobile-friendly for WhatsApp link delivery):

### Question 1 — Main PMF Question *(Required, single choice)*
> **How would you feel if you could no longer use Ledger Desk?**
> - [ ] Very disappointed
> - [ ] Somewhat disappointed
> - [ ] Not disappointed
> - [ ] N/A — I no longer use Ledger Desk

### Question 2 — Core Value Follow-Up *(Open text)*
> **What is the main benefit you receive from Ledger Desk?**

### Question 3 — Real Alternative Follow-Up *(Open text)*
> **What would you use instead if Ledger Desk were no longer available?** *(For example: paper notebooks, doing it yourself in Excel/WhatsApp, a free khata app, a part-time munshi/bookkeeper, or another service.)*

---

## 3. Anonymous Storage Design (Zero Personal Details)

To comply with Ledger Desk's privacy rail (`docs/privacy-and-evidence.md` and [`privacy-notice.md`](privacy-notice.md)), survey answers are **never** linked to a person's name, email address, phone number, WhatsApp number, or shop name.

*(Step 25 Scope Decision: Documented as our operational storage design here; no `pmf_survey_responses` table is added to Neon migration `006` in Step 25.)*

### Stored Fields (Strictly De-Identified)

| Field | Format / Example | Purpose |
| --- | --- | --- |
| `response_id` | Opaque random UUID (`pmf_9f3c...`) | Deduplication and reference without identifying the person |
| `cohort_week` | ISO week of shop activation (e.g., `2027-W02`) | Cohort-level analysis matching the weekly report |
| `completed_jobs_count` | Integer (e.g., `2`, `3`) | Confirms the trigger bar (≥ 2 completed jobs) was met |
| `disappointment_level` | Enum: `very_disappointed` \| `somewhat_disappointed` \| `not_disappointed` \| `no_longer_use` | Computes the Sean Ellis signal |
| `main_benefit_text` | Redacted free text (stripped of any accidental names, phone numbers, or shop names before saving) | Identifies the core value proposition in users' own words |
| `alternative_text` | Redacted free text (same scrubbing rule) | Identifies real competitors and DIY workarounds |
| `submitted_date` | `YYYY-MM-DD` (date only, no exact second timestamp needed) | Tracks trends across pilot waves |

### Explicit Prohibitions (What Is NEVER Stored or Committed)
- **Never store** respondent name, email, phone/WhatsApp number, IP address, user ID, shop name, or bank/supplier names in the survey store.
- **Submission deduplication without PII:** Generate a single-use opaque invite token (`survey_tok_<random>`) when a shop crosses 2 completed jobs; mark the token `redeemed` on submission and discard the mapping between the token and `response_id` so the saved response row cannot be traced back to an individual.
- **Git boundary:** Raw survey spreadsheets/forms stay outside Git. Only aggregated counts (e.g., `k of n` per option) and fully redacted, de-identified thematic quotes may appear in `venture/evidence/` or Step 27's PMF verdict.

---

## 4. How We Interpret and Report Results

- **Benchmark bar:** **40% or more** answering **"Very disappointed"** is the standard Sean Ellis PMF signal — **only** when paired with cohort retention and real settled revenue in [`metrics.md`](metrics.md).
- **Small-sample rule (Mandatory for Founding Pilots):** Never report a misleading standalone percentage from a small sample (e.g., never write *"63% very disappointed — PMF achieved!"* from 8 replies). Always report exact **`k of n`** counts (e.g., *"1 of 2 very disappointed, n = 2 Founding Pilots — directional only, not statistically meaningful PMF"*), alongside the verbatim redacted `main_benefit_text` and `alternative_text` themes.
