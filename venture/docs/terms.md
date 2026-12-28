# Terms of Service (Plain-Words Draft) — Ledger Desk (`venture/docs/terms.md`)

> **Important Notice (Not Legal Advice):** These Terms of Service are a plain-English founder draft prepared in Step 37. **A qualified lawyer in the relevant jurisdiction(s) must review, adapt to applicable local commercial/tax/data-protection law, and approve these Terms before onboarding paying customers or collecting commercial invoices.**

**Status:** Draft for Legal Review  
**Last Updated:** `2026-12-28`  
**Applies To:** Ledger Desk Standalone AI Worker, Web/WhatsApp Intake, and MCP Connector/Apps

---

## 1. What Ledger Desk Provides

Ledger Desk delivers finished cash-basis monthly bookkeeping work (**Monthly Close Packs**) reviewed and approved by a platform-verified, NDA-bound ACCA/CA accountant (`human:expert`), supported by two conversational tools (`record_expense` and `ask_books`) across web, WhatsApp, and customer-connected AI hosts (Claude / ChatGPT via MCP).

## 2. Explicit Scope Boundaries

Ledger Desk is **not** a statutory auditor, licensed tax filer, or legal adviser. Every Monthly Close Pack is a cash-basis management account prepared from customer-supplied business records. Ledger Desk explicitly excludes:
- FBR or foreign statutory tax filing and tax-payable certification (tax schedules are handover memos for your external tax adviser),
- Statutory audit opinions,
- Accrual SKU/inventory COGS valuation,
- Audited customer credit (*udhaar*) sub-ledgers,
- Payroll processing (paid cash wages and staff advances are recorded only as cash outflows when paid), and
- Hiding, omitting, or silently deleting cash or Suspense items (strictly prohibited under our accounting rules).

## 3. Metered Pricing, Acceptance & Limits

1. **Pure Metered Per-Accepted-Result:** Base monthly platform fee is `PKR 0`. You are billed solely for Monthly Close Packs that receive explicit approval from our assigned ACCA reviewer, at the rate locked in your [`order-form.md`](order-form.md) (`PKR 3,500` Starter Clean-Close time-boxed 3-month Founding Pilot; `PKR 5,000` Growth / Multi-Account; or quoted Custom flat fee).
2. **Rejected Work Is Never Charged:** If our ACCA reviewer rejects a draft close (for example due to unresolved tie-out failures or missing records), the meter fires `0` units and you owe `PKR 0` for that rejected draft.
3. **Plan Limits & Explicit Upgrade Confirmation:** Starter covers `1` entity, `1` bank/wallet account, and `<= 150` monthly transactions; Growth covers `<= 2` accounts and `<= 400` transactions. If a month exceeds Starter limits, Ledger Desk pauses `start_close` before ACCA work begins and asks you to either **Approve Growth (`PKR 5,000` if accepted, `PKR 0` if rejected)** or **Defer / cancel that month's close**. We never silently upgrade your tier and never bill per-minute ACCA overages or per-seat fees.
4. **Fair-Use Interactive Quota:** Accounts without an active monthly close cycle are limited to `200` interactive `record_expense` / `ask_books` calls per rolling 30 days and `1` open unclosed month at a time before writes pause until a complete handover is submitted.

## 4. Payment Outside AI Chat, Release Timing & Late Payment

1. **Payment Always Happens Outside AI Chat:** You pay exclusively via Ledger Desk's payment page (`/billing/pay`), Stripe hosted checkout, or designated bank/Raast/Easypaisa transfer instructions. Ledger Desk will never request card numbers, CVV, OTPs, or bank passwords inside an AI chat screen or WhatsApp chat.
2. **Release Timing:** Card-on-file invoices auto-capture upon ACCA approval and release the signed Close Pack PDF immediately. Manual bank/Raast/Easypaisa invoices send a 3-number readiness notice + `/billing/pay` link on approval and unlock the final Close Pack PDF once payment clears (verified repeat customers with `>= 2` on-time cleared invoices may receive founder-enabled Net-7 PDF release).
3. **Net-7 Grace, `past_due` & `suspended` States:**
   - **Days 0–7 (Net-7):** Reads and mid-month `record_expense` stay active; starting a second monthly close is blocked until the open invoice clears.
   - **Day 8+ (`past_due`):** All mutating operations (`start_close`, `record_expense`, new close Workflows, Cron kick-offs, mutating MCP tools) pause until the open invoice clears. Reading your existing books, prior paid Close Packs, and `/billing/pay` remains open.
   - **Day 30+ (`suspended`):** Writes remain paused; read-only access and data export remain preserved for 90 days. Ledger Desk never deletes your books as leverage for payment.

## 5. Disputes, Credits & Abuse Guardrails

1. **Opening a Dispute (14-Day Window, Max 1 Dispute per Metered Close):** If you believe an accepted Monthly Close Pack contains a material categorization or arithmetic error caused by Ledger Desk, open a written dispute within **14 calendar days** of delivery stating the specific item(s). At most **one (1) formal dispute** may be opened per metered close event (`UNIQUE (org_id, meter_event_id)`).
2. **Single-Use 5-Business-Day Net-7 Clock Pause:** While a first dispute on an open invoice is under review, the Net-7 / Day-8 `past_due` clock pauses automatically — **strictly once per invoice and capped at our 5-business-day review SLA** (never resetting or stacking on follow-up messages).
3. **Upheld Disputes — "Pay Once for One Right Result":** Ledger Desk reviews the underlying audit trail (`dsor_audit_decisions`, `case_records`, handover statements, and Suspense log) within **5 business days**. If the dispute is **upheld** (for example, an error by our worker or an ACCA categorization guess violating KSoR Rule 06):
   - We issue an **append-only full credit note** in `billing_credits` against the disputed meter event and mark it credited (`PKR 0` charged for the bad result), without ever deleting underlying `usage` or audit rows.
   - If you elect to receive a corrected, ACCA-re-signed Close Pack, that corrected pack is billed **once** at your plan rate only upon acceptance (so you pay once for one right result, never twice; `PKR 0` net if you decline/cancel without taking a corrected pack).
4. **Refusal to Hide or Falsify Records & Bad-Faith Escalation:** Ledger Desk **never** deletes, hides, or omits real bank/wallet/cash transactions from a Close Pack (for example, personal withdrawals on a business statement are accurately classified as Owner's Drawings per KSoR Rules 05 & 10, never removed).
   - **Repeat Bad-Faith Disputes:** **`>= 2` denied disputes in any rolling 6-month window** revokes any Net-7 release privilege and moves the organization to **strict prepayment before new close work starts**.
   - **Record-Falsification Requests:** Any explicit request to omit, hide, or falsify real financial records triggers an immediate **written refusal logged in `dsor_audit_decisions` / `billing_disputes`**, halts new closes, and entitles Ledger Desk to **terminate for cause**, while always preserving read-only access and data export under our 90-day post-cancellation retention TTL.

## 6. Customer Responsibilities

You agree to provide complete, uncropped monthly business bank/wallet statements and daily cash records (personal non-business accounts remain private), answer `"Pending N Answer"` Suspense prompts accurately, keep logins and linked WhatsApp numbers secure, and verify tax filings with your external tax adviser.

## 7. Data Ownership, Confidentiality, Cancellation & Retention

- **You own your records and Close Packs.** Your data is isolated per company under Forced Row-Level Security, processed only on Paid-Tier zero-training AI APIs, and handled under [`privacy-notice.md`](privacy-notice.md) and [`security/security-page.md`](security/security-page.md).
- **No Lock-In Cancellation:** Either party may end the service at the end of any close cycle by written notice with zero penalty. Upon cancellation, you may export your working ledger and prior Close Packs for **90 days** before departing-company book/personal data is purged (anonymized append-only audit and statutory accounting/credit logs are retained for 6 years).

## 8. Early-Stage Disclaimer & Liability Cap *(Subject to Legal Review)*

Ledger Desk depends on third-party infrastructure (Cloudflare, Neon, Meta WhatsApp Cloud API, payment processors, and customer-selected AI hosts) and is not responsible for third-party outages. Except for willful misconduct or breach of confidentiality, Ledger Desk's aggregate liability is intended to be capped at the fees actually paid by the customer in the preceding **3 months** (or `PKR 3,500` during a free Month-1 Diagnostic), to the fullest extent permitted by applicable law.
