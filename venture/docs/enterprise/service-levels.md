# Enterprise Service Levels & SLA Policy — Ledger Desk (`venture/docs/enterprise/service-levels.md`)

**Date:** `2026-12-31`  
**Owner:** Founder (`Who Decided: Me`, logged in [`venture/docs/decision-log.md`](../decision-log.md))  
**Measurement Sources (Every Target Below Is Backed Strictly by These Two Files):**
- [`venture/product/docs/service-levels.md`](../../product/docs/service-levels.md) *(Step 35 SLO definitions, symptom-only alert rules, OTel tracing)*
- [`venture/product/docs/load-report.md`](../../product/docs/load-report.md) *(Step 35 10× load benchmark: 20 concurrent synthetic shops on live Neon `dev`)*

> **Honest Activation Gate & Legal Notice (Not Legal Advice):** Every target below is anchored strictly to our Step 35 engineering measurements — we **never** copy unmeasured `99.99%` promises from competitors. Because Ledger Desk is currently operating under its Step 15 `$0.00` deploy freeze with **`0` months of live multi-tenant production telemetry** and **`0` humans currently staffed in `ops_backup_delegate` or Backup ACCA #2**, **binding commercial SLA service credits activate ONLY after (1) the Step 15 deploy freeze lifts and live production telemetry is running, AND (2) both `ops_backup_delegate` and Backup ACCA #2 are staffed and active.** A qualified lawyer must review the final commercial SLA schedule before signature.

---

## 1. Customer-Facing Service Levels (Backed by Step 35 Measurements)

| SLA # | Service Level | Target Promised | How It Is Measured (Code & Database Source) | Step 35 Backing Evidence |
| :---: | --- | :---: | --- | --- |
| **SLA-1** | **Monthly Close Delivery Turnaround** | **`>= 99.0%`** of complete monthly handovers delivered within **3 business days** (Month 2+; **5–7 business days** for Month-1 Diagnostic pilots) | `case_records` (`kind = 'decision'`, `recorded_at - effective_at <= 72h` excluding customer Suspense wait time) + `slo_monthly_close_delivery` in [`src/observability/slos.ts`](../../product/src/observability/slos.ts) | Step 35 `slo_monthly_close_delivery` verified in CI (`PROD-SLO-01`); 20-shop 1st-working-day month-end burst completed in **`12.5 s`** wall-clock (`start_close_tieout` p95 **`3.19 s`**, `0` errors) on live Neon `dev` ([`load-report.md`](../../product/docs/load-report.md) §3). |
| **SLA-2** | **Approval & Emergency Stop-Switch Availability** | **`>= 99.5%`** monthly availability for valid owner Suspense answers, ACCA signed close approvals, and `CompanyCoordinatorDO` / `GlobalCoordinatorDO` stop-switch actions | `dsor_audit_decisions` (`operation IN ('approve_close', 'record_owner_answer', 'close_period')`, measuring valid non-`5xx`/non-timeout responses; legitimate `403`/`409`/`410` security blocks excluded) + `slo_approval_and_stop_availability` | Step 35 `slo_approval_and_stop_availability` verified in CI (`PROD-SLO-01`, `LOAD-BURST-20X-03`); 20 concurrent shops executed 80 governed DSoR operations / 100 Forced-RLS transactions with **`0` `5xx` errors** and **`0 / 40` cross-tenant leaks** ([`load-report.md`](../../product/docs/load-report.md) §3). |
| **Internal Guardrail** *(Non-SLA Operational Health)* | **Interactive Latency & Unit-Cost Stability** | `ask_books` target p95 `< 3 s`; rolling job cost `<= 2×` baseline (`PKR 1.054/job`, close AI+runtime `<= PKR 380.60`) | `usage` table (`slo_unit_cost_guardrail`) + W3C OTel traces (`corr_<16 hex>`) | Measured `ask_books` p95 **`1.69 s`** after pool tuning (`-84.2%` vs. `10.65 s` baseline); `ALERT_UNIT_COST_SPIKE` fires automatically before runaway loops impact service. *(Tracked internally; not a credit-bearing SLA.)* |

---

## 2. What Happens If We Miss a Service Level (Service Credit Remedy)

When binding commercial SLAs are active (post-freeze + post-staffing gate), if Ledger Desk misses **SLA-1** or **SLA-2** in a billing month for a qualifying company, that company receives a **pro-rata service credit of `25%` to `100%` of that month's close fee**, strictly **capped at `100%` (1 month's close fee)** for the affected company in that calendar month:

| Missed Target Band | SLA-1 (Monthly Close Delivery Delay Beyond 3 Business Days) | SLA-2 (Monthly Approval & Stop-Switch Availability) | Service Credit on That Month's Close Fee |
| :---: | --- | --- | :---: |
| **Tier 1 Miss** | Delivered **1 business day late** (business day 4) | **`99.0%` – `99.49%`** | **`25%`** pro-rata credit |
| **Tier 2 Miss** | Delivered **2 business days late** (business day 5) | **`98.0%` – `98.99%`** | **`50%`** pro-rata credit |
| **Tier 3 Miss** | Delivered **`>= 3` business days late** (business day 6+) OR not delivered due to Ledger Desk fault | **`< 98.0%`** | **`100%`** credit *(full fee waived for that close)* |

### Credit Claim & Cap Rules
1. **Hard Monthly Cap:** Total credits across SLA-1 and SLA-2 for a single company in any calendar month never exceed **`100%` of that month's close fee** (applied automatically to the next monthly invoice or issued as a credit note under Step 37 billing).
2. **How to Claim:** Company `owner` submits the affected `month` and `correlationId` (if applicable) via the enterprise support channel within **30 calendar days** of month-end. Ledger Desk verifies directly against immutable `case_records` and `dsor_audit_decisions`.
3. **Accuracy Always Overrides Speed (KSoR Rule 10):** Ledger Desk will **never** bypass ACCA `human:expert` sign-off or silently delete Suspense items to hit a deadline. If an internal Ledger Desk bug delays ACCA sign-off past 3 business days, we hold the pack for accuracy AND honor the service credit above, paired with **priority `Sev-1` engineering remediation + immediate machine-readable JSON/CSV ledger export** so your practice is never locked out *(we deliberately do NOT promise unstaffed "free manual close recovery" labor)*.
4. **Chronic SLA Miss Termination Right:** If Ledger Desk misses **SLA-1** or **SLA-2** for **2 consecutive calendar months** due to Ledger Desk fault, the customer may terminate penalty-free with immediate full data export.
5. **Liability Cap & Confidentiality Super-Cap Framework *(Subject to Counsel Review — `REM-01`)***: Ledger Desk does **not** accept uncapped consequential damages or downstream statutory tax-penalty indemnity. Our intended commercial MSA framework pairs standard fee-capped direct liability with a **bounded `3×–6×` annual-fees-paid super-cap** strictly for proven direct breaches of confidentiality or tenant isolation caused by our software *(final wording gated on qualified legal counsel before signature)*.

---

## 2.5 Commercial Continuity, Price Lock & 48-Hour Exit Guarantee (Procurement-Hardened)

To eliminate vendor bus-factor and lock-in risk before multi-year expansion:
- **Gated Pilot-to-Enterprise Ramp:** Accounting practices start on a **month-to-month, post-paid 2–3 client pilot** (billed only after accepted close delivery, zero upfront annual prepayment). Expanding from 2–3 pilot clients to 20–50 clients is explicitly gated on Ledger Desk closing its staffing gates (`ops_backup_delegate` staffed + Backup ACCA #2 onboarded) and `REM-01`/`REM-03`/`REM-04`.
- **12-Month Price Lock & Renewal Notice:** Initial 12-month contract rates carry **zero mid-term price increases** and **zero mid-month close throttling** (supported by our `PKR 380.60/close` AI+runtime guardrail and zero-model deterministic tools), with **90 calendar days' advance written notice** required before any renewal adjustment.
- **30-Day Wind-Down & 48-Hour Zero-Exit-Fee Portability:** On termination or cessation of business (minimum **30 days' wind-down notice** where planned), Ledger Desk guarantees **`$0` exit-fee delivery within 48 hours** of every client's reconciled ledgers, audit trail, and receipts:
  - **Self-serve today:** Reconciled Close Pack JSON exports (`GET /api/v1/integrations/accountant/close-packs/:month`) and security/DSoR audit exports (`POST /api/v1/security/exports`) are directly downloadable by authorized company roles today.
  - **48-hour operator bundle today (self-serve zip queued post-freeze):** Bulk R2 receipt-archive bundles are delivered within 48 hours via our operator export workflow until self-serve bulk R2 zip export ships post-freeze.

---

## 3. Explicit Exclusions (What Does Not Count as a Ledger Desk Miss)

- **Incomplete or Late Customer Handover:** The 3-business-day SLA clock starts only when a complete continuous month of statements + cash/receipt records passes governed intake (`POST /api/v1/imports/records` or WhatsApp handover).
- **Customer-Side Wait Time:** Time waiting for the shop `owner` to answer `"Pending N Answer"` Suspense questions (`wait_for_owner_review`) pauses the SLA clock.
- **Legitimate Security Refusals:** `401`/`403`/`409`/`410` blocks (spoofed `orgId`, unverified `reviewer` blocked by `SEC-02`, expired signed link, stale `ledgerSnapshotHash`, unauthorized SSO domain) prove security controls worked and never count as downtime.
- **External Platform Outages Outside Ledger Desk's Control:** Outages at Meta WhatsApp Cloud API, customer AI host apps (Claude / ChatGPT), QuickBooks Online (Intuit), or the customer's own OIDC/SAML Identity Provider.
- **Scheduled Maintenance:** Announced at least 48 hours in advance outside 1st–5th-of-month close peak windows.

---

## 4. Flagged Promises NOT Supported by Measurements Yet (Honest Pre-Deploy Boundaries)

Per Step 47's zero-overpromising rail, we explicitly **flag and refuse to promise** the following until real measurements exist:

| Unbacked Enterprise Ask | Why We Flag / Refuse It Today | What Must Be Measured First |
| --- | --- | --- |
| **`99.9%` or `99.99%` General Platform Uptime SLA** | **`0` months of live production uptime history** exist today under the Step 15 `$0.00` deploy freeze; Step 35 load tests ran locally on Workers runtime + Neon `dev`, not multi-month production. | Deploy `ledger-desk-staging` & `ledger-desk-prod`, execute live 10× staging load test, and observe `>= 90` consecutive days of real production uptime telemetry. |
| **Independent `99.95%` Status Page Availability** | Standalone zero-fate-sharing static status page is now **live** on GitHub Pages at [`https://abdullahN111.github.io/ledger-desk-status/`](https://abdullahN111.github.io/ledger-desk-status/) (source [`venture/status-page/index.html`](../../status-page/index.html), completely outside the main Worker); multi-month measured uptime SLA history remains `[ ] pending` post-freeze live prod launch. | Observe `>= 90` consecutive days of live availability telemetry alongside production launch before quoting a numeric uptime SLA. |
| **Guaranteed `24/7` Human On-Call (`< 15 min` SLA)** | Solo founder (`12–16 hr/wk`) + `0` humans assigned to `ops_backup_delegate` + `0` Backup ACCA #2 ([`founders.md`](../founders.md) §3). | Onboard and train `ops_backup_delegate` and Backup ACCA #2 before activating binding commercial SLAs. |
| **Measured Production RTO / RPO Guarantee** | Step 35 restore verification (`npm run restore:verify`) passed on ephemeral Postgres/Neon `dev`, not on a timed live production Neon branch restore (`REM-05`). | Execute and log a timed live Neon production branch PITR restore drill once production branch is provisioned. |
| **Live External OIDC / SAML IdP Latency SLA** | Step 47 verifies `@better-auth/sso` OIDC & SAML flows against local deterministic IdP harnesses (`$0.00`), not live Okta/Entra/Google Workspace round-trips. | Verify against live sandbox IdPs post-freeze. |
