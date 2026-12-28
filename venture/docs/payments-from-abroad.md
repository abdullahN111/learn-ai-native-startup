# Receiving Payments From Abroad & Locally — Ledger Desk (`venture/docs/payments-from-abroad.md`)

> **Important Notice (Not Legal, Tax, or Banking Advice):** Availability, fees, FX spreads, SBP foreign-exchange rules, and export tax rates change frequently. **Never rely on memory or secondary blogs—verify every processor's current supported-country list, Acceptable Use Policy, and fee schedule on its official documentation and confirm tax/SBP compliance with a qualified Pakistani Chartered Accountant / tax lawyer before collecting real cross-border revenue.**

**Company Registration Assumed Today:** **Pakistan-registered entity** (sole proprietor / AOP / SECP Private Limited Company operating from Karachi, Pakistan), with **future UAE / UK / US foreign-entity optionality** evaluated in **Step 45** when scaling UAE/UK SMEs.  
**Date Verified Against Official Sources:** `2026-12-28`

---

## 1. The Direct Reality for a Pakistan-Registered Entity (Official Availability Check)

| Processor / Rail | Supports Pakistan Entity Directly? | Role for Ledger Desk | Published Fees *(Verify Live Before Launch)* | Typical Payout / Settlement Time | Official Source to Verify |
| --- | :---: | --- | --- | --- | --- |
| **Stripe** | **No** *(Pakistan is NOT listed under supported countries, Preview, or Extended Network)* | **Architecture & Test Mode only today** (`StripeTestModeHttpBillingProvider` ready behind our `BillingProvider` port for a future Step 45 UAE/UK/US entity) | N/A for Pakistan entity *(US/UK/UAE entity rates vary by country)* | N/A for Pakistan entity | [Stripe Global Availability](https://stripe.com/global) · [Stripe Usage-Based Billing](https://docs.stripe.com/billing/subscriptions/usage-based) |
| **Paddle (Merchant of Record)** | **Yes** *(Pakistan supported for software/digital businesses — **must verify bookkeeping/AI-service AUP underwriting**)* | **Primary cross-border MoR candidate** for international card/Apple Pay/PayPal buyers (handles global VAT/sales tax in 200+ markets) | **`5% + $0.50`** per transaction (+ `2%–3%` FX markup if currency conversion applies; `$0` monthly fee) | Monthly cycle (`$100` min threshold; sent **2nd–15th** of month via **Payoneer** or **SWIFT Wire** [`~$15` wire fee + bank charges]) | [Paddle Pricing](https://www.paddle.com/pricing) · [Paddle Supported Countries](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle) · [Paddle Payouts](https://www.paddle.com/help/manage/get-paid/when-and-how-do-i-get-paid) |
| **Lemon Squeezy (MoR)** | **Ruled Out (Winding Down)** | **Do NOT build on Lemon Squeezy** — closed new store sign-ups on **16 Nov 2026** and winds down completely **31 Mar 2027** (migration path is Stripe Managed Payments, which excludes Pakistan) | Historical `5% + $0.50` *(deprecated)* | Stopping `2027-03-31` | [Lemon Squeezy](https://www.lemonsqueezy.com/) *(verify wind-down notices before relying on any legacy docs)* |
| **PayFast Pakistan (SBP-Licensed PSP)** | **Yes (Domestic PKR)** | **Primary local automated gateway** for Karachi/Pakistan shops paying via Raast, local bank accounts, Easypaisa/JazzCash, or Pakistani cards | Setup fee `~PKR 20,000` (quoted per merchant agreement; `$0` monthly fee); Raast QR/RTP MDR `~0.60%–0.95%`; cards/wallets quoted per merchant schedule | **T+1 to T+2 working days** directly into Pakistani business bank account | [PayFast Pakistan](https://gopayfast.com/) *(founder must request current official merchant fee schedule)* |
| **Raast (SBP Instant Rail)** | **Yes (Domestic PKR)** | **Day-1 zero-fee local collection** for Founding Pilot shops (`PILOT-01`, Shop #2–10) via IBAN/Raast ID + `/billing/pay` invoice reference | **PKR 0** for P2P bank transfers; small PSP MDR for automated P2M RTP/QR | **Instant (Real-time, 24/7)** | [State Bank of Pakistan — Raast](https://www.sbp.org.pk/dfs/Raast.html) |
| **Payoneer (Cross-Border B2B Receiving)** | **Yes (Pakistan Supported)** | **Direct B2B cross-border invoice collection** from UAE/UK/US clients & accounting firm partners (USD/GBP/EUR receiving accounts) | **`1%`** receiving fee on USD ACH/bank transfers (`$1` min); **`~3.99% + $0.49`** on client credit-card payment requests; **`1.2%–4%`** FX withdrawal spread to PKR bank | **1–3 business days** withdrawal to Pakistani bank account (HBL, Meezan, UBL, etc.) | [Payoneer Pricing & Fees](https://www.payoneer.com/about/pricing/) *(confirm exact Pakistan account schedule inside live dashboard)* |
| **Direct SWIFT Wire (B2B Bank Transfer)** | **Yes (Pakistan Business Bank)** | **High-ticket B2B / Practice Wholesale & UAE/UK retainers** (`>= $500+` invoices where fixed `$15–$35` wire fee is `< 3%`) | Sender/intermediary SWIFT fee (`~$15–$35`) + local bank interbank FX conversion | **2–5 business days** | Confirm with your Pakistani commercial bank's Foreign Trade / Remittance desk |

---

## 2. Our Recommended Phased Payment Stack (Matching Ledger Desk's Roadmap)

1. **Today — Karachi Founding Pilot (`PILOT-01` & First 2–10 Local Shops, PKR `3,500–5,000`/close):**
   - Collect directly via **Raast / Bank IBFT / Easypaisa** tied to each invoice reference on `/billing/pay` (`0%` fee, instant settlement, zero upfront gateway setup cost while validating willingness to pay).
   - Once `>= 10` paying local shops justify automation, onboard **PayFast Pakistan** (SBP-licensed PSP) for automated Raast RTP / wallet / card settlement (`T+1–T+2`).
2. **First Cross-Border B2B Customers (Early UAE / UK SMEs or Practice Wholesale Partners — Pakistan Entity):**
   - Use **Payoneer B2B Receiving Accounts** (USD/GBP/AED-via-USD ACH or invoice request) or **Direct SWIFT Wire** for higher-ticket monthly retainers, ensuring every inward remittance carries the proper **SBP IT/ITeS export purpose code** and bank **Proceeds Realization Certificate (PRC)**.
   - Evaluate **Paddle (MoR)** strictly if selling standardized self-serve AI Worker plans globally **and** after Paddle underwriting confirms in writing that human-ACCA-reviewed cash-basis close packs are permitted under Paddle's Acceptable Use Policy.
3. **Future Step 45 International Scale (UAE Free Zone / UK Ltd / US LLC Option):**
   - If Step 45 UAE/UK validation proves strong `$300–$800/mo` demand requiring native **Stripe auto-capture cards** (our `StripeTestModeHttpBillingProvider` is already built behind `BillingProvider`!), evaluate incorporating a **UAE Free Zone company, UK Ltd, or US LLC** with a qualified cross-border tax lawyer and accountant—explicitly checking **Pakistan permanent-establishment / CFC / transfer-pricing rules, foreign corporate tax, VAT thresholds, and local bank onboarding** before opening an account.

---

## 3. Mandatory Verification Checklist Before First Real Cross-Border Invoice

The founder **must** verify each item directly with official sources and a qualified Pakistani Chartered Accountant / tax adviser before issuing the first real cross-border invoice:
- [ ] **Company & Bank Readiness:** Confirm Pakistani business bank account (not a personal account) is enabled for inward foreign remittances and issues official **PRCs (Proceeds Realization Certificates)**.
- [ ] **PSEB Registration & FBR Export Tax Rate:** Verify current **PSEB (Pakistan Software Export Board)** registration requirements and current Finance Act withholding/final tax rate on IT/ITeS export proceeds with a qualified Pakistan tax adviser (never rely on prior-year rates).
- [ ] **Customer-Country Sales Tax / VAT:** If invoicing UAE/UK/EU businesses directly (without a Merchant of Record like Paddle), verify B2B reverse-charge VAT invoicing rules and registration thresholds in the buyer's country with a qualified tax adviser.
- [ ] **Paddle Acceptable Use Underwriting:** Before integrating Paddle in production, obtain written confirmation from Paddle onboarding whether Ledger Desk's AI-assisted, ACCA-reviewed Monthly Close Pack falls within Paddle's supported digital/SaaS categories (pure manual accounting services are frequently excluded by MoRs).
- [ ] **Sanctions & Restricted Regions:** Confirm customer and counterparty screening aligns with processor and SBP/UN/OFAC restrictions ([`docs/founding-across-borders.md`](../../docs/founding-across-borders.md)).
