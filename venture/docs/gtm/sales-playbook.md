# Sales Playbook — Ledger Desk (`venture/docs/gtm/sales-playbook.md`)

**Date:** `2026-12-31`  
**Owner:** Founder (`Who Decided: Me`)  
**Audience:** Founder and first salesperson on Day 1.  
**Standing Privacy & Compliance Rail:** Keep prospect names, phones, emails, and signed originals strictly **outside Git** in the encrypted private folder ([`docs/privacy-and-evidence.md`](../../../docs/privacy-and-evidence.md)). Every outbound message to a real person requires explicit human approval, respects Pakistan PECA 2016 s.25 / PTA / WhatsApp Business opt-in rules, caps follow-ups at **2 max**, and honors `"stop"` permanently in code.

---

## 1. Selling Philosophy & Active Sequencing

1. **One Core, Honest Boundaries:** We sell **finished monthly close work** (not DIY software, not FBR tax filing, not SKU accrual accounting). Math runs in deterministic code; a platform-verified, NDA-bound ACCA signs every pack.
2. **Active Outbound Priority:**
   - **Primary Active Outbound (Post-Freeze):** **Segment B** — Multi-client Karachi/Pakistan ACCA & small-practice tax-adviser firms (`acca_partner_referrals`, Step 41 `EXP-01..03`).
   - **Warm / Proof-Wedge Only:** **Segment A** — Independent `2–10` staff specialty retail/fragrance shops (warm introductions only; zero cold 1:1 outbound).
   - **Held at `$0` Spend:** **Segment C** — UAE / UK QBO-backed SMEs (sandbox demos only if inbound; zero outbound spend until Step 41 clears baseline, `REM-01`/`REM-03`/`REM-04` close, and QBO production review completes).
3. **What Counts as a Won Deal:** Only a **signed [`order-form.md`](../order-form.md) (redacted copy archived) + cleared first paid close invoice** counts as `Closed-Won`. Verbal enthusiasm, WhatsApp `"Agreed"`, or unpaid free diagnostics **never** count as paying customers or revenue.

---

## 2. Five-Stage Deal Progression (First Contact to Signed Order Form)

| Stage | Goal | Owner Actions | Exit Criteria (Must ALL Pass to Advance) | Materials Used |
| :---: | --- | --- | --- | --- |
| **Stage 1: First Contact** | Earn a 10–15 minute discovery reply with zero pressure | Build the initial 30-practice Karachi list strictly from compliant sources (§1.1 below — zero scraped mobile numbers). Default Segment B Touch 0 strictly to **no-pitch `EXP-01` discovery**; assign `EXP-02` (`Practice Wholesale`) or `EXP-03` (Warm Referral) **only** after `EXP-01` validates pain or a warm intro is logged. Review & approve scheduled draft batches in `/api/v1/gtm/` (max `10`/day, max `2` follow-ups at Day +3 & Day +10, plain `"stop"` opt-out). Track strictly anonymized `GTM-*` / `CH-*` ID in Git; keep contact info in encrypted private folder. | Prospect replies affirmatively (not `"stop"` / not opt-out) and agrees to a 10–15 minute discovery call. | [`messages.md`](messages.md) · [`brand-voice.md`](brand-voice.md) · [`channel.md`](../channel.md) |
| **Stage 2: Discovery & Qualification** | Confirm real pain, payment-rail fit, and zero hard disqualifiers | Run a 15-minute structured call: (1) Current month-end process & channels (cash, bank, JazzCash/Easypaisa, or QBO), (2) Current monthly spend & pain, (3) Check every **Hard Disqualifier** in Section 3, (4) Confirm buyer authority & timeline. Log anonymized notes only. | (a) Pain confirmed in buyer's own words, (b) **0** hard disqualifiers tripped, (c) Buyer agrees to a 10-minute sandbox demo or 20-line anonymized sample preview. | [`discovery/interview-guide.md`](../discovery/interview-guide.md) · [`discovery/consent.md`](../discovery/consent.md) · [`segments.md`](segments.md) |
| **Stage 3: Sandbox Demo / 20-Line Sample Preview** | Prove how Ledger Desk works without touching real customer data yet | **Segment B / C:** Run the scripted 10-minute walkthrough in **`org_ledger_desk_sandbox`** ([`demo.md`](../enterprise/demo.md)) showing WhatsApp/web intake, `"Pending Answer"` Suspense flow, MCP Q&A in Claude/ChatGPT, `viewer` wage redaction, and verified ACCA sign-off.<br>**Segment A (skeptic):** Run a zero-ACCA 5-minute automated tie-out preview on 20 anonymized lines. Share [`security-page.md`](../security/security-page.md) & [`gap-analysis.md`](../enterprise/gap-analysis.md) proactively (state non-SOC-2 & `REM-01`/`REM-03`/`REM-04` limits openly). | Buyer confirms the 1-page Close Pack output, exclusions, and pricing tier match their need, and agrees to start Stage 4 Diagnostic / Controlled Pilot. | [`enterprise/demo.md`](../enterprise/demo.md) · [`security/security-page.md`](../security/security-page.md) · [`enterprise/gap-analysis.md`](../enterprise/gap-analysis.md) · [`product/getting-started.md`](../product/getting-started.md) |
| **Stage 4: Diagnostic Close / Controlled Pilot** | Prove real accuracy, handover completeness, and willingness to pay on bounded scope | **Two-Track Real-Client Boundary (Zero Improvisation):** (1) **Unredacted real client files:** **Hard stop at `org_ledger_desk_sandbox`** until `REM-01` (executed vendor DPAs + lawyer-reviewed MSA/Order Form), `REM-03` (ALL-CAPS bank-name normalization), and `REM-04` (MFA) close — no exceptions. (2) **Redacted-placeholder preview (like `PILOT-01`):** Allowed *only* as a pre-production diagnostic with **explicit founder sign-off**, where the practice/owner strips real names, account numbers, CNICs, and phone numbers *before* upload (never called a live production pilot).<br>**Segment A (Shop #3+):** Collect **`PKR 1,500` Paid Diagnostic Credit** upfront (`100%` credited to Month 2 if continuing; free Month-1 Diagnostic capped at **2 founding shops total**).<br>**Segment B (`Practice Wholesale`, post-REM gates):** Start strictly with the **Practice Wholesale (2–3 Client Post-Paid Pilot)** annex (§2.1 below & [`order-form.md`](../order-form.md) §2A); verify partner ACCA credentials in `SEC-02` `verified_reviewers` + schedule/receive 1 test pack within 21 days.<br>**Segment B (Motion B Warm Referral):** Partner sends actual 3-way warm intro messages to `>= 2` retail clients.<br>**Segment C:** Hold at sandbox evaluation until freeze lifts + `REM-01`/`REM-03`/`REM-04` + QBO production review clear. | Complete 1-month record set delivered, reconciled (`Pending: 0`), reviewed within `<= 35 min` ACCA cap (when our ACCA signs), and buyer confirms satisfaction with the signed 1-page pack. | [`pilot-terms.md`](../pilot-terms.md) · [`contract-of-success.md`](../contract-of-success.md) · [`pricing.md`](../pricing.md) · [`order-form.md`](../order-form.md) · [`customer-setup.md`](../customer-setup.md) |
| **Stage 5: Signed Order Form & Cleared First Paid Close (`Closed-Won`)** | Convert pilot into recurring pure-metered revenue with clear legal & exit terms | Issue plain-words [`order-form.md`](../order-form.md) (after lawyer review post-freeze) with pure metered pricing (`PKR 0` base, `PKR 0` if ACCA rejects draft), Step 47 commercial terms (12-month price lock + 90-day renewal notice, 2-consecutive-missed-month exit right, `25%`–`100%` pro-rata SLA credit, 48-hour `$0`-exit-fee portability), and payment strictly outside AI chat (`/billing/pay` or bank/Raast/Stripe). | (1) Signed Order Form archived in encrypted private folder (redacted copy in `venture/evidence/payments/`), AND (2) **First paid close invoice clears in cash** (not silence or verbal `"Agreed"`). | [`order-form.md`](../order-form.md) · [`terms.md`](../terms.md) · [`privacy-notice.md`](../privacy-notice.md) · [`enterprise/service-levels.md`](../enterprise/service-levels.md) · [`enterprise/support-playbook.md`](../enterprise/support-playbook.md) |

---

### 1.1 Compliant Prospect Sourcing & `EXP-01` Discovery Default (Segment B Day-1 Rule)

Never scrape personal mobile numbers or send cold WhatsApp blasts. Build the first 30-practice Karachi Segment B list strictly from three compliant sources (stored privately in the founder's encrypted folder outside Git):

1. **Public Firm Directories:** ACCA's public Approved Employer / Member-in-Practice firm directory and ICAP / tax-practitioner public office listings (business email or office landline only).
2. **LinkedIn Public Firm Pages & Role Filters:** Small-practice partners, managers, or tax advisers in Karachi at `2–20` person firms (connect/message inside LinkedIn; zero bulk email scraping).
3. **Warm Network & Alumni Introductions:** Direct introductions from our advisory ACCA reviewer, commerce/BBIT university alumni, and founding-shop networks — the **only** source cleared for `warm_intro_whatsapp` (`hasWarmIntroOrOptIn: true`).

**Touch 0 Sequencing Rule (Mechanically Enforced in `src/gtm/index.ts`):**
- **Default (`EXP-01`):** Pure, no-pitch 10-minute discovery message asking how the practice handles missing bank-statement pages, duplicate mobile-wallet entries, and client Suspense chasing before month-end close.
- **Explicit Assignment Only (`EXP-02` / `EXP-03`):** `EXP-02` (`Practice Wholesale`, `PKR 1,750/accepted close`, 2–3 client post-paid pilot) and `EXP-03` (zero-setup Warm Referral) fire **only** when a deal is explicitly tagged with `experimentId: 'EXP-02'` or `'EXP-03'` after `EXP-01` validates pain or a warm intro is logged.

---

### 2.1 Practice Wholesale (2–3 Client Post-Paid Pilot) Annex (`order-form.md` §2A)

Never improvise Segment B terms on a call. Every `Practice Wholesale` pilot uses the standard terms mirrored in [`venture/docs/order-form.md`](../order-form.md) §2A:
1. **Pricing & Billing Trigger:** **`PKR 1,750` per accepted monthly close** (`PKR 0` base fee, `PKR 0` on rejected drafts), **post-paid only after delivery/acceptance** (zero upfront annual prepayment, zero multi-year lock-in), with a **2-consecutive-missed-month penalty-free exit**.
2. **`SEC-02` Verification Lock:** The practice's own ACCA reviewer must be platform-verified in `verified_reviewers` before signing any close pack — **SSO alone defaults to `viewer` and never grants `reviewer`**.
3. **Data Controller, Consent & Pre-Upload Redaction:** The practice remains the data controller responsible for client engagement-letter consent and pre-upload redaction during any founder-approved redacted preview. Ledger Desk enforces Neon Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) and never claims the Step 31 privacy filter is anonymization.

---

## 3. Hard Disqualifiers (Walk Away Politely at Stage 2)

Never waste founder or ACCA time pushing a deal past Stage 2 if **any** of the following hold:

1. **Refuses complete records or asks to hide / delete cash entries:** Permanently prohibited by KSoR Rules 06 & 10 (*"no exclude/hide toggle"* is a hard rail). Walk away politely.
2. **Requires FBR tax filing, statutory audit certification, SKU-level accrual COGS, audited *udhaar*, or payroll runs on Day 1:** Outside [`review-contract.md`](../review-contract.md) scope. Refer them to a full-service accounting firm or offer Segment B partnership instead.
3. **Demands one-off on-premises / self-hosted installation or CMEK (BYOK):** Explicitly refused in [`gap-analysis.md`](../enterprise/gap-analysis.md) §3; breaks our Cloudflare Workers/Neon architecture without deepening our shared moat.
4. **Demands a `25%` cash referral rev-share on `PKR 3,500` shops:** Explicitly banned in [`pricing.md`](../pricing.md) §2 (collapses Contribution I to `PKR 1,415.71` and breaks payback). Offer Motion A (`Practice Wholesale` `PKR 1,750/close`, partner signs) or Motion B (zero-rev-share clean year-end summaries) instead.
5. **Demands binding commercial SLAs, 35-client immediate rollout, or live multi-year enterprise contracts before our pre-contract gates close:** Never oversell. Offer `org_ledger_desk_sandbox` evaluation until `REM-01` (vendor DPAs + lawyer MSA), `REM-03` (ALL-CAPS redaction + Container deploy), `REM-04` (MFA), decoupled `/status`, and backup staffing (`ops_backup_delegate` + Backup ACCA #2) are live.

---

## 4. Objection-Handling Playbook (Real Objections + Honest Answers)

| # | Objection Heard (Source) | Honest, Brand-Voice Answer | Proof / Doc to Share |
| :---: | --- | --- | --- |
| **1** | **"Rs. 3,500/month is too much — DigiKhata / my notebook is free."** (`INT-01`, `PROP-01`, `PROP-03`) | *"DigiKhata is great if you want to type every entry yourself. Ledger Desk isn't an app to maintain — it's finished monthly books checked by an NDA-bound ACCA. Base fee is PKR 0, and if our accountant rejects a draft you pay PKR 0. Don't take my word for it: send 20 anonymized lines for a free 5-minute preview, or start with a PKR 1,500 Diagnostic Close credited 100% toward Month 2 if it catches real gaps for you."* | `pricing.md` · `PILOT-01` (`28` duplicates caught) |
| **2** | **"What if we just remove/hide this unresolved Rs. 14,500 entry so the report looks clean?"** (`PROP-01`, `PROP-03`) | *"Deleting a real bank or cash-till entry breaks your tie-out — your book cash won't match your real bank balance anymore. Instead of hiding it, we park it in 'Pending Answer' until you confirm what it was. No exceptions, because fake clean books hurt you most when you need to know real cash profit."* | `brand-voice.md` · KSoR Rules 06 & 10 |
| **3** | **"Why is an outside 'Domain Reviewer' looking at my private shop accounts?"** (`PROP-02`) | *"Fair question. Your books are never shared with FBR, competitors, or other shops — they are isolated in their own database wall. One assigned, NDA-bound, platform-verified ACCA reviews your close solely so you aren't relying on unverified AI math. For Month-1 diagnostics, you can also send consistent redacted placeholders first."* | `security-page.md` §1 & §4 · `privacy-notice.md` |
| **4** | **"Can you file my FBR tax return and track bottle-by-bottle SKU inventory too?"** (`INT-02`, `market.md`) | *"No — we deliberately stay out of FBR filing and accrual SKU stock so we can deliver accurate cash-basis books in 3 business days at PKR 3,500–5,000. We hand you a clean cash-basis pack your existing tax adviser can plug straight into FBR filing."* | `order-form.md` §3 · `review-contract.md` |
| **5** | **"Are you SOC 2 certified, and does AI train on our client data?"** (`Step 47 Security Lead`) | *"We are NOT SOC 2 certified yet — our full readiness map and open items live openly in `gap-analysis.md`. On AI: real customer data only runs on Paid-Tier commercial APIs with zero model training (`Used to improve our products: No`), zero AI Gateway payload logging, and our self-hosted OpenAI Privacy Filter in front. Executing vendor DPAs (`REM-01`) and MFA (`REM-04`) are mandatory gates before we sign any commercial production contract."* | `security-page.md` §3 · `framework-review.md` · `gap-analysis.md` |
| **6** | **"Does your Privacy Filter catch 100% of Pakistani names in bank statements?"** (`Step 47 Security Lead`) | *"No — and we never call it anonymization. On our 120-text synthetic evaluation it scored `90.7%` precision and `85.0%` recall (`0/18` shop-name false positives), but it missed `11/18` ALL-CAPS bank-line names and `9/12` Urdu/Arabic names. Until ALL-CAPS normalization (`REM-03`) and Paid-Tier zero-training DPAs (`REM-01`) close, live enterprise rollouts stay on `org_ledger_desk_sandbox` evaluation only."* | `privacy-filter-eval.md` · `product/data-protection.md` |
| **7** | **"Can we deploy Ledger Desk on-premises or bring our own KMS keys (CMEK)?"** (`Step 47 Procurement`) | *"No — we decline one-off on-prem installs and CMEK so our engineering stays focused on accuracy and isolation for every customer. Instead, we give you Neon Forced RLS (`NOBYPASSRLS`), per-company Durable Objects, append-only owner-inspectable audit logs, OIDC/SAML SSO with DNS TXT domain verification, and verified deletion proof."* | `gap-analysis.md` §2–3 · `product/data-and-deletion.md` |
| **8** | **"Give our firm a 25% referral commission on every shop we send you."** (`Step 41 / pricing.md`) | *"A 25% cut off PKR 3,500 while we still pay our own ACCA breaks our margin and would force us to cut quality. Instead, we offer two clean options: (1) `Practice Wholesale` at PKR 1,750/accepted close where your own ACCA signs and you set your own client retainer, or (2) zero-setup warm referrals where your clients pay us directly and you receive clean year-end cash summaries for free."* | `pricing.md` §2 · `channel.md` §2 |
| **9** | **"What happens if you miss our 3-day close SLA — will you manually close our books for free? And what if we leave?"** (`Step 47 Lawyer & Finance Lead`) | *"We won't promise manual close recovery we aren't staffed to guarantee. If we miss an agreed SLA post-freeze, you get priority `Sev-1` resolution, immediate CSV/JSON ledger export, a `25%`–`100%` pro-rata service credit (capped at 1 month), and penalty-free termination after 2 consecutive missed months. If you leave, we lock a 30-day wind-down and 48-hour `$0`-exit-fee export (self-serve JSON close packs/audit logs today; 48-hour operator R2 receipt-archive bundle until self-serve zip ships post-freeze), and we never hold books hostage."* | `enterprise/service-levels.md` · `enterprise/support-playbook.md` |
| **10** | **"Great — let's onboard all 35 of our practice's retail clients next Monday!"** (`Step 47 Finance Lead`) | *"We'd love to earn all 35, but we won't risk your clients' month-end by overcommitting before backup ops and backup ACCA capacity are live. Let's start with a month-to-month, post-paid 2–3 client pilot first; once those closes hit `<= 35 min` and our backup staffing gates are live, we expand in structured batches with a 12-month price lock."* | `enterprise/gap-analysis.md` §3 · `enterprise/service-levels.md` |

---

## 5. Salesperson Day-1 Decision Authority, Weekly Cadence & Offline Pause Rules

### 5.1 Day-1 Decision Authority Matrix (Zero Ambiguity)

| Decision Area | First Salesperson Authority | Escalation & Audit Rule |
| --- | --- | --- |
| **Discounts & `PKR 1,500` Diagnostic Waivers** | **Strictly `0%` discount authority** | Any price concession (e.g., `PKR 1,400` vs. `PKR 1,750`) or waiver of the `PKR 1,500` Diagnostic Credit escalates to the founder — zero exceptions on a call. |
| **Disqualifying Deals** | **Authorized independently** for the 5 hard disqualifiers in §3 | Must record the stage transition via `PATCH /api/v1/gtm/deals/:dealId/stage` with a mandatory `disqualificationReason` (fails closed `400` without a reason) so it appears on Monday's report. |
| **Outreach & Content Approvals When Founder Is Offline (`> 48h`)** | **Paused cleanly (no self-approval / no auto-send)** | Queued outreach and weekly content batches stay in `pending_approval` and surface a **`> 48h` stale-approval alert** on Monday's report. Pre-templated Touch 1/2 follow-ups also pause until the founder approves OR a named, real `ops_backup_delegate` is formally assigned (`0` humans assigned today). |

### 5.2 Weekly Cadence & Automated Rollups

- **Monday `08:00 PKT` (`0 3 * * 1` UTC Cron):** Automated `/gtm/cron/weekly-run` rolls up actual stored `_gtm_deals` (`spendPkr`, `closed_won`, stage counts, and `disqualificationReasons`), flags any unapproved outreach or content batch older than **`48h`** (`stalePendingApprovals`), updates `venture/docs/gtm/pipeline-report.md`, and queues weekly brand-voice content drafts (`pending_approval` only).
- **Daily `09:00 PKT` (`0 4 * * *` UTC Cron):** Review any queued multi-segment outreach draft batch (`pending_approval`, `<= 10` drafts/day, defaulting Segment B Touch 0 to no-pitch `EXP-01` discovery); inspect every line against `brand-voice.md` and PECA/PTA/WhatsApp compliance before approving; never auto-send.
- **Monthly Expansion Review:** Compare every active channel and segment's measured CAC against Step 41's baseline (`acca_partner_referrals`). **Never allocate budget or time to a new segment/channel until it beats the Step 41 baseline.**
