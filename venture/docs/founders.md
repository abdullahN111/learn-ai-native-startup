# Founders & Domain Reviewer Agreement — Ledger Desk

**Status:** Active (Version 1.0 — Founder-confirmed after Step 8.5 co-founder review; advisory alignment with Domain Reviewer, with Step 8.5 capacity and Step 26 paid-pilot gate updates to be shared before any paid pilot; roles only — no personal details)  
**Structure:** Solo Founder paired with a Committed Domain Reviewer (ACCA/CA Finalist), rather than a full-time co-founder. During the **Idea stage (Steps 8–15)**, the Domain Reviewer serves strictly as an **unpaid advisory reviewer** with no enforceable SLA obligations.

> **Legal note:** Equity, compensation, intellectual property assignment, and any formal agreement between the Founder and the Domain Reviewer require a qualified lawyer and are not drafted in this document.

---

## 1. Who Owns What

- **Founder (Technical, Product & Operations):**
  - Owns all software and AI Worker development, technical stack, specs, and automated tests.
  - Owns customer discovery interviews, shop onboarding (subject to reviewer capacity checks), pricing/sales, customer relationships, and day-to-day operations.
- **Committed Domain Reviewer (ACCA/CA Finalist):**
  - Owns the accounting judgment, reviewing and approving the cash-basis chart of accounts and categorization rules in `venture/ksor/knowledge/rules/` (`human:expert` approval authority).
  - Owns auditing AI-flagged edge cases, maintaining `venture/docs/review-contract.md`, and signing off on sample and client Monthly Close Pack quality standards.
- **Shared ownership:**
  - Both own honest evidence discipline (no fabricated interviews, rules, approvals, or customer metrics) and transparent decision tracking in `venture/docs/decision-log.md`.

---

## 2. How We Decide & Settle Disagreements

### Decisions the Founder Makes Alone
- Product roadmap, AI Worker/tool architecture, target beachhead selection, pricing tiers, customer outreach, and day-to-day operations.
- **Deliverable or vertical pivots** (such as pivoting from a Monthly Close Pack to a COD-to-bank reconciliation pack based on Step 12 discovery evidence), subject to the Domain Reviewer's right below to decline reviewing any out-of-scope deliverable until new KSoR rules are drafted and approved.

### Decisions the Domain Reviewer Makes Alone
- Whether a categorization rule, edge-case accounting treatment, or Monthly Close Pack meets cash-basis accounting standards and is safe to sign off for client delivery.
- **Strict quality veto on accounting accuracy:** Nothing flagged as inaccurate or misleading ships to a customer.
- **Right to decline unruled scope:** If the Founder pivots the deliverable or expands beyond cash-basis management accounts, the Domain Reviewer may decline to review or sign off on the new scope until new KSoR rules and an updated review contract are drafted and approved by `human:expert`.

### Decisions Requiring Both to Agree
- **Turnaround SLA & review-workflow changes:** Changing client delivery deadlines (such as the 3-business-day month-end close SLA once paid pilots begin), updating `venture/docs/review-contract.md`, or changing how flagged exceptions are escalated for sign-off.
- **Adding a backup reviewer:** Vetting and adding any backup ACCA/CA finalist reviewer to `.ksor/governance.yaml` (`human:expert` approval authority) requires agreement from both the Founder and the primary Domain Reviewer.
- **Review-arrangement changes:** Updating the Domain Reviewer's weekly time commitment, review boundaries, or paid per-close compensation terms *(with any binding compensation or formal agreement drafted through a lawyer)*.

### How We Settle Disagreements
- **Accounting & compliance accuracy:** The Domain Reviewer's call governs — Ledger Desk never ships a Monthly Close Pack or admits an accounting rule into `venture/ksor/` that the Domain Reviewer flags as inaccurate or misleading.
- **Product, business model & commercial direction (including deliverable pivots):** The Founder makes the final call after logging the Domain Reviewer's objection and the evidence that would revisit the decision in `venture/docs/decision-log.md`. The Domain Reviewer keeps the right to decline reviewing any pivoted scope until approved KSoR rules exist.
- **Joint SLA or review-workflow deadlocks:** If a proposed turnaround or review-workflow change cannot be reconciled with the Domain Reviewer's quality standards, the existing approved SLA and workflow stay in place until both agree (the quality veto still prevents unverified delivery).
- **Recorded differing views:** *(None recorded yet — if the Founder and Domain Reviewer disagree on any boundary during review, both views will be recorded here side by side without either overriding the other's record.)*

---

## 3. Time, Commitment & Pilot-Capacity Gates

- **Founder (Technical, Product & Operations):** ~12–16 hours/week alongside university studies and day-job commitments, including ~5–6 daytime business hours/week dedicated to shop walk-ins, owner interviews, and client onboarding.
- **Committed Domain Reviewer (ACCA/CA Finalist):** ~1–2 hours/week — planned as 1–2 short review sessions to review and approve the initial 20 rules and templates in `venture/ksor/`, plus ~15–20 minutes per close cycle once pilots begin to review flagged anomalies and sign off on Monthly Close Packs.

### Honesty About Stage, Capacity & Backups
- **Advisory vs. Paid-Pilot Gate (Step 26):** During the Idea stage (**Steps 8–15**), the Domain Reviewer participates strictly as an **unpaid advisory reviewer** with no enforceable turnaround SLA. **Zero paying shops** will be onboarded in Step 26+ until a paid per-close reviewer arrangement (reviewed by a qualified lawyer) is in place.
- **Active-shop intake cap & Stage A → Stage B `Backup ACCA #2` Commercial Split (Step 49 Phase 3, `2027-01-01`):** **No backup reviewer exists today.** Active direct pilot shops stay capped at **1–2 shops maximum**, and the Founder must confirm Domain Reviewer capacity *before* onboarding any new shop. Once a vetted Backup ACCA #2 (agreed by both Founder and primary Domain Reviewer) is briefed on `venture/ksor/` and added to `.ksor/governance.yaml` + `SEC-02` `verified_reviewers`, compensation follows two explicit tiers aligned with `venture/product/reports/financial-model.ts`:
  - **Stage A (Shops #3–#5, Pre-Enterprise SLA):** **`PKR 0/mo` fixed retainer** — strictly **per-close piece-rate (`<= PKR 1,200/close`**, already absorbed inside our `PKR 1,209.29` direct cost). Satisfies Shop-#3 continuity and `SEC-02` without burning fixed monthly cash, and carries **no binding enterprise turnaround SLA**.
  - **Stage B (Guaranteed-SLA Retainer — `PKR 25,000/mo`):** Upgrades to a monthly guaranteed-SLA standby retainer **only** when **both** (a) the Month-4 `EXP-01` gate has passed (`>= 1` signed ACCA practice) AND (b) volume reaches **`totalActiveCloses >= 10/mo` OR `ledgerDeskSignedDirectCloses >= 6/mo` OR `2` consecutive months of `>= 8` total closes** — never by calendar month alone.
- **Operations backup delegate (`ops_backup_delegate`, Step 46):** **Currently `0` humans are assigned to `ops_backup_delegate`.** It is a defined escalation role slot in Ledger Desk's internal worker control plane (`< 24h` SLA for routine support, billing, pricing-concession, churn, and renewal-draft approvals) that **must be filled by a real trusted helper or junior ops delegate before any real unreachable 5-working-day week away** is taken with live customers.

### What Happens If Availability Drops or Changes
- **Domain Reviewer exam weeks or short absences:** Where possible, the Domain Reviewer gives notice before exam windows so reviews are scheduled earlier (or pilot owners are told upfront when close windows widen). Once a vetted backup reviewer exists, reviews can shift to that backup; until then, accuracy overrides speed and no pack ships unreviewed.
- **If the Domain Reviewer can no longer continue:** Ledger Desk immediately **pauses onboarding any new shops** until a replacement ACCA/CA finalist (or practicing accountant) reviews and signs off on `venture/ksor/` and `venture/docs/review-contract.md`, keeping the human-sign-off rail intact.
- **If Founder hours drop temporarily (e.g., university exams):** Active pilot shops are capped to what fits within available hours, and existing monthly close deadlines take priority over new outreach.
