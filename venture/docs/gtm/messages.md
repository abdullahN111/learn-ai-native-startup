# Audience Messages & Claim-Proof Matrix — Ledger Desk (`venture/docs/gtm/messages.md`)

**Date:** `2026-12-31`  
**Owner:** Founder (`Who Decided: Me`)  
**Voice Standard:** Every message below follows [`brand-voice.md`](brand-voice.md) and [`venture/skills/brand-voice/SKILL.md`](../../skills/brand-voice/SKILL.md) — plain-spoken, evidence-first, zero hype, honest about limits and exclusions.  
**Claim-Proof Tagging Rule (Step 48 Testing Target #1):** Every factual claim in this document carries an explicit tag:
- `[PROVEN: <evidence-id>]` — backed directly by committed repo evidence, CI tests, or measured local runs.
- `[FLAGGED — UNPROVEN]` — hypothesis, roadmap target, or unmeasured assumption; **never** state as a proven customer result in live outreach until real evidence clears.

---

## 1. Segment A (`seg_pk_ind_retail`) — Independent Cash + Mobile-Wallet Specialty Retail Shops (`2–10` Staff)

*(Status: Warm / Proof-Wedge Only — no cold 1:1 outbound; quotes from [`synthesis-1.md`](../../evidence/interviews/synthesis-1.md), [`prototype-sessions.md`](../../evidence/prototype-sessions.md), [`pilot-commitments.md`](../../evidence/pilot-commitments.md).)*

### 1.1 Buyers (Shop Owner-Operator)
- **Problem in their words:**
  - *"Manual record comparison is frequently a headache"* (`INT-01`, 5–6 staff retailer), while owners stay *"strongly focused on cutting and minimizing expenses as much as possible"* (`INT-01`) and warn that *"Rs. 3,500/month is too much for me right now"* (`PROP-01`) without seeing proof in their own numbers.
  - *"Calculating exact profit is difficult"* across cash sales, bank/Easypaisa slips, expenses, and supplier outlays (`INT-02`), yet owners *"do not want to set up free apps themselves"* (`PROP-03`).
- **Result we deliver:** One clean, accountant-verified 1-page Monthly Close Pack (Money In, Money Out, Net Cash Operating Profit, Owner Drawings separated cleanly, and duplicate bank/notebook entries stripped out) delivered within **3 business days** of complete handover `[PROVEN: CI-CODE]` (`5–7` business days for Month-1 Diagnostic `[PROVEN: PILOT-01]`) — with **`PKR 0` base fee and `PKR 0` charged if the accountant rejects the draft** `[PROVEN: CI-CODE]`. Excludes FBR tax filing, SKU accrual COGS, and audited *udhaar*.
- **Proof:**
  - On our first real Karachi 6-staff specialty retailer diagnostic (`PILOT-01`, Nov 2026), Ledger Desk reconciled **`42` active ledger rows**, caught and removed **`28` duplicate JazzCash/notebook overlaps**, separated owner drawings and own-account RAAST transfers cleanly, and closed at **`Pending: 0`** in 2 days `[PROVEN: PILOT-01]`.
  - **Honest flags:** `PILOT-01`'s Month-2 `PKR 3,500` payment is agreed in writing but **`PKR 0` cash has cleared yet** `[FLAGGED — UNPROVEN]`; exact owner hours saved (`~6 hrs/mo`) and average rupee cash-leak recovered per shop are **`[FLAGGED — UNPROVEN]`** (rupee totals kept outside Git).
- **Next step:** Send 20 anonymized sample lines for a free 5-minute automated tie-out preview, OR start a **`PKR 1,500` Paid Diagnostic Close** (from shop #3+, `100%` credited to Month 2 if you continue; zero lock-in).

### 1.2 Users (Shop Owner & Counter Staff / `viewer`)
- **Problem in their words:** Owners hesitate over unlabelled Easypaisa/bank transfers at month-end (`PROP-01`, `PROP-02`) and feel alarmed by red `"BLOCKED"` warnings or external `"Domain Reviewer"` labels (`PROP-01..03`). Counter staff dislike complicated software setup (`PROP-03`).
- **Result we deliver:** Snap receipt photos or log expenses on WhatsApp, web, Claude, or ChatGPT; answer only plain-language `"Pending Answer"` questions with sender/slip context (unresolved items are parked cleanly, never hidden or deleted off-record `[PROVEN: KSOR-RULES-06-10]`). Counter staff get strictly read-only `viewer` access with **staff wages, advances, and owner drawings automatically hidden** `[PROVEN: CI-CODE]`.
- **Proof:** Verified in Cloudflare Workers + Forced-RLS cross-tenant tests (`ROLE-09`, `MCP` wage/drawing redaction) and deterministic KSoR Rules 01–20 build lock (`20/20` admitted, `0` drafts) `[PROVEN: CI-CODE]`. Live WhatsApp Business production delivery awaits deploy-freeze lift `[FLAGGED — UNPROVEN]`.
- **Next step:** Try the 10-minute synthetic walkthrough in our isolated demo shop (`org_ledger_desk_sandbox`, zero real data) via web or Claude/ChatGPT.

### 1.3 Partners (Shop's External FBR Tax Adviser / Referring Peer)
- **Problem in their words:** Shop owners arrive at tax season with unlabelled bank/wallet statements and paper notebooks instead of a reconciled annual cash summary *(observed structurally in `INT-02` & `PILOT-01`; direct tax-adviser interview quotes `[FLAGGED — UNPROVEN]` — `n = 0` tax-adviser calls yet)*.
- **Result we deliver:** Ledger Desk **never competes on FBR tax filing** `[PROVEN: REVIEW-CONTRACT]`. We hand your client a clean, ACCA-signed monthly cash-basis pack and year-end summary so your filing work starts from reconciled books instead of shoeboxes of slips.
- **Proof:** `PILOT-01` Nov 2026 clean separation of operating expenses vs. non-operating owner drawings and own-account RAAST transfers (`Pending: 0`) `[PROVEN: PILOT-01]`. Live multi-month tax-season time savings for external tax advisers is `[FLAGGED — UNPROVEN]`.
- **Next step:** Inspect our synthetic 1-page Monthly Close Pack and tell us in 15 minutes what else you need on the tax-adviser handover memo.

### 1.4 Investors (Evaluating Segment A's Role)
- **Problem in their words:** Micro-PKR `PKR 3,500/mo` solo-shop selling has broken 1:1 acquisition payback (`9.70` months full-loaded at `14h` founder time) and `PKR 0/mo` DIY competition `[PROVEN: UNIT-ECON-S36]`.
- **Result we deliver:** Segment A is disciplined as a **proof wedge and workflow testbed** (not a cold 1:1 sales engine): it proves deterministic cash/wallet extraction, KSoR rules, and `Pending: 0` delivery while gating local spend behind our Month-3 Proof-Wedge Exit Gate `[PROVEN: DECISION-LOG]`.
- **Proof:** Measured synthetic cohort unit economics (`+PKR 2,290.71` Starter / `+PKR 3,790.71` Growth Contrib I at conservative `32.5m` baseline; `4`-shop Paid-Pilot Contrib II break-even) `[PROVEN: UNIT-ECON-S36]`. Real stopwatch ACCA review minutes (Trigger 4) and cleared multi-month retention remain `[FLAGGED — UNPROVEN]`.
- **Next step:** Review `venture/docs/unit-economics.md` alongside Segment B's one-to-many partner channel math.

---

## 2. Segment B (`seg_pk_acca_practices`) — Multi-Client ACCA & Small-Practice Tax-Adviser Firms (`10–50` SMEs)

*(Status: ACTIVE FIRST Post-Freeze — Step 41 `acca_partner_referrals`, Motion C `EXP-01..03`. All partner pain quotes below are `[FLAGGED — UNPROVEN]` until `EXP-01` runs live; `n = 0` partner interviews to date.)*

### 2.1 Buyers (Managing Partner — Sponsor)
- **Problem in their words:** `[FLAGGED — UNPROVEN — n = 0 partner interviews yet]` Hypothesis to test in `EXP-01`: small Karachi ACCA/tax practices spend expensive partner and senior-staff hours cleaning up unlabelled retail cash, JazzCash/Easypaisa, and notebook records before year-end filing, making monthly SME retainers unprofitable at low local fees.
- **Result we deliver:** Two clean commercial paths (no 25% margin-destroying rev-share):
  - **Motion A (`Practice Wholesale`, `PKR 1,750` per accepted close, `PKR 0` base):** White-label / co-branded AI-assisted close prep where **your own platform-verified ACCA holds final sign-off authority** (`SEC-02`) and receives `close.ready_to_sign` webhooks + machine-readable pack exports `[PROVEN: CI-CODE]`.
  - **Motion B (Warm Referral Partner, `PKR 0` firm setup):** Introduce messy retail clients to Ledger Desk's `PKR 3,500–5,000` monthly close (our NDA-bound ACCA signs) so your firm gets clean, FBR-ready cash summaries at year-end.
  - **Low-risk start:** Month-to-month, post-paid **2–3 client pilot** with 12-month price lock, 90-day renewal notice, 2-consecutive-missed-month penalty-free exit, and 48-hour `$0`-exit-fee data export `[PROVEN: STEP47-SLA]`.
- **Proof:**
  - Technical & security rails verified in CI at `$0.00`: Forced RLS tenant isolation (`ledger_desk_app`, `NOBYPASSRLS`), `@better-auth/sso` OIDC/SAML with DNS TXT domain verification & production unsigned-callback block, `SEC-02` `verified_reviewers` lock, `close.ready_to_sign` HMAC webhooks, `20-shop` Neon `dev` burst completed in `12.5 s` (`>= 99.0%` close SLO / `>= 99.5%` approval SLO target) `[PROVEN: CI-CODE]` `[PROVEN: STEP35-LOAD]`.
  - **Honest flags:** **`0` live practice pilots signed** `[FLAGGED — UNPROVEN]`; **not SOC 2 certified**; live production contracts gated on closing `REM-01` (vendor DPAs + lawyer MSA), `REM-03` (ALL-CAPS bank-name redaction + Container deploy), `REM-04` (MFA), decoupled `/status`, and staffing `ops_backup_delegate` + Backup ACCA #2 before scaling beyond 2–3 clients `[PROVEN: GAP-ANALYSIS]`.
- **Next step:** Default cold Touch 0 strictly to a **no-pitch 10-minute `EXP-01` discovery call** (missing bank pages, duplicate mobile-wallet entries, Suspense chasing); introduce `EXP-02` (`Practice Wholesale`) or `EXP-03` (Warm Referral) only after pain is validated or a warm intro is logged, starting with `org_ledger_desk_sandbox` (hard stop for unredacted files until `REM-01`/`REM-03`/`REM-04` close; founder-approved redacted-placeholder previews only).

### 2.2 Users (Practice ACCA Reviewers `reviewer` & Junior Staff `viewer`)
- **Problem in their words:** `[FLAGGED — UNPROVEN — n = 0 partner calls yet]` Hypothesis: reviewers waste time hunting duplicate transfers, chasing shop owners for missing context, and reconciling raw PDFs manually instead of reviewing cleanly surfaced exceptions.
- **Result we deliver:** Deterministic TypeScript code handles statement parsing (`modelCalls === 0`), duplicate detection, and exact-PKR tie-out arithmetic `[PROVEN: CI-CODE]`; owners answer flagged Suspense items first; your verified ACCA opens a 1-page Close Pack via an expiring snapshot-bound signed link (`48h` TTL) with full KSoR rule citations (`Rules 01–20`) and emergency stop-switch authority (`coordinator:stop`) `[PROVEN: CI-CODE]`.
- **Proof:** `22/22` non-circular raw-text edge cases passing in Step 45 CI suite (`vs.` naive baseline); zero-model bank/Easypaisa statement parser verified in Step 44 CI; `PILOT-01` caught `28` duplicate overlaps cleanly `[PROVEN: CI-CODE]` `[PROVEN: PILOT-01]`. Actual practice ACCA review time reduction (`<= 35 min/close` target) is `[FLAGGED — UNPROVEN]`.
- **Next step:** Inspect one synthetic review screen and signed approval flow in `org_ledger_desk_sandbox`.

### 2.3 Partners (Accounting Networks, Practice Admins & Software Resellers)
- **Problem in their words:** `[FLAGGED — UNPROVEN — n = 0 partner calls yet]` Hypothesis: firms want standardized monthly workflows across 20–50 SME clients without risking one client's books leaking into another client's workspace or locking client data into a proprietary black box.
- **Result we deliver:** Strict per-client database isolation (Neon Forced RLS + per-company Durable Objects + R2 prefixes), OIDC/SAML SSO with default read-only `viewer` provisioning, append-only audit trails (`dsor_audit_decisions` + `security_audit_logs`), and 48-hour `$0`-exit-fee portability `[PROVEN: CI-CODE]` `[PROVEN: STEP47-SLA]`.
- **Proof:** Blocking cross-tenant CI suite (`ENT-WORKER-01..07`, `ENT-CONTRACT-01..07`, `STEP30/33` deletion & audit tests) passing `100%` at `$0.00` `[PROVEN: CI-CODE]`. Live Entra ID / Okta JWKS & SAML X.509 end-to-end verification and self-serve R2 receipt zip export remain `[FLAGGED — UNPROVEN]` (pending freeze lift).
- **Next step:** Review [`venture/docs/security/security-page.md`](../security/security-page.md) and [`venture/docs/enterprise/gap-analysis.md`](../enterprise/gap-analysis.md) together on a 15-minute technical walkthrough.

### 2.4 Investors (Evaluating Segment B as Primary Acquisition Engine)
- **Problem in their words:** Solo founder time cannot scale 1:1 outreach to `PKR 3,500` shops; investors ask how CAC stays below `1/3` of 12-month LTV while protecting gross margin.
- **Result we deliver:** One-to-many `Practice Wholesale` flips our unit economics: eliminating Ledger Desk's ACCA cost lifts Contribution I to **`92.8%` (`+PKR 1,624.04/close`)** `[PROVEN: PRICING-S37]`, and activating `>= 4–5` paying shops per onboarded partner brings full-loaded two-tier CAC down to **`PKR 4,950–6,187.50/shop` (`3.15×–3.94×` 12m LTV:CAC, `3.05–3.81 mo` payback)** `[PROVEN: FUNNEL-S41-SYNTH]`.
- **Proof:** Deterministic two-tier CAC model verified in CI (`src/channel/funnel.ts`, `CHAN-CONTRACT-05`, `CHAN-WORKER-05`) `[PROVEN: CI-CODE]`. **Honest flag:** Live partner conversion rates, actual onboarding hours (`~10h` assumed), and shops activated per partner are **`[FLAGGED — UNPROVEN]`** until `EXP-01..03` execute post-freeze.
- **Next step:** Track weekly `EXP-01..03` cohort conversion (`warm_from_exp01` vs. `cold_fresh`) in `venture/docs/gtm/pipeline-report.md`.

---

## 3. Segment C (`seg_uae_uk_qbo_smes`) — UAE / UK QuickBooks Online-Backed SMEs (`25–100` Staff)

*(Status: HELD AT `$0` SPEND — Post-Freeze PPP Expansion. Zero UAE/UK customer interviews conducted to date; every customer pain and ARPU claim below is explicitly `[FLAGGED — UNPROVEN]` until post-freeze validation.)*

### 3.1 Buyers (Finance Controller / Managing Director)
- **Problem in their words:** `[FLAGGED — UNPROVEN — 0 UAE/UK interviews]` Hypothesis grounded in public QBO reviews ([`market.md`](../market.md) §2.3) & Step 47 Account 3 ([`gap-analysis.md`](../enterprise/gap-analysis.md)): growing 25–100 staff SMEs already pay `$300–$800/mo` for external bookkeepers yet still chase missing receipts, reconcile multi-channel exceptions manually, and wait weeks for clean month-end management commentary inside QuickBooks Online.
- **Result we deliver:** An AI-native monthly close and exception-triage worker that sits directly on top of your existing QuickBooks Online books (`qbo` adapter behind our governed DSoR port — **no accounting system migration required**) and works both as a standalone worker and inside Claude / ChatGPT via MCP Apps `[PROVEN: CI-CODE]`.
- **Proof:**
  - `src/dsor/adapters/qbo.ts` passes all `LedgerPort` contract, idempotency (`requestid`), `OUTCOME_UNKNOWN` reconciliation, `1h` active-close / `24h` off-close mirror staleness, and cross-tenant CI tests at `$0.00` `[PROVEN: CI-CODE]`.
  - **Honest flags:** **`0` UAE/UK customer closes** `[FLAGGED — UNPROVEN]`; live Intuit OAuth & Intuit App Store approval pending freeze lift `[FLAGGED — UNPROVEN]`; UAE 5% VAT / 9% Corporate Tax and UK HMRC KSoR rules not yet authored/signed by a local qualified accountant `[FLAGGED — UNPROVEN]`; `REM-01` DPAs, `REM-03` ALL-CAPS redaction, and `REM-04` MFA required pre-contract.
- **Next step:** **Held at `$0` outbound spend today.** Post-freeze: invite 5 UAE/UK finance controllers to test `org_ledger_desk_sandbox` and validate QBO exception triage pain before building VAT/HMRC KSoR packs.

### 3.2 Users (Finance Ops Staff & External Accountant)
- **Problem in their words:** `[FLAGGED — UNPROVEN — 0 UAE/UK interviews]` Hypothesis: finance staff toggle endlessly between QBO, email/WhatsApp receipt threads, and spreadsheets to answer basic *"what changed this month?"* questions without breaking books.
- **Result we deliver:** Ask cited, exact-decimal questions (`ask_books`), capture receipts, and triage month-end exceptions right inside Claude, ChatGPT, or web — with every write governed by DSoR Section 21 (fresh state check, idempotency, decision audit before writing, `1h` active-close mirror freshness) `[PROVEN: CI-CODE]`.
- **Proof:** Step 21/34/38 MCP Connector & Generative UI eval gates (`>= 90%` connector gate, `100%` hard-fail safety, `>= 17/20` intent gate) passing in deterministic CI `[PROVEN: CI-CODE]`. Live Claude/ChatGPT production directory listings & live QBO sandbox round-trips remain `[FLAGGED — UNPROVEN]` (under freeze).
- **Next step:** Post-freeze: run a 10-minute QBO sandbox MCP walkthrough inside Claude or ChatGPT.

### 3.3 Partners (UAE / UK Cloud Bookkeeping & QBO ProAdvisor Firms)
- **Problem in their words:** `[FLAGGED — UNPROVEN — 0 UAE/UK interviews]` Hypothesis: cloud practices want AI close automation that respects QuickBooks Online as the client's system of record without training third-party AI models on client data or creating unapproved ledger edits.
- **Result we deliver:** Governed QBO adapter (`LedgerPort`) with per-company encrypted OAuth tokens, `realmId` enforcement on every call, zero-training Paid-Tier model policy, measured self-hosted OpenAI Privacy Filter (`90.7% P / 85.0% R`, `0/18` shop-name FPs `[PROVEN: STEP31-EVAL]`), and mandatory human accountant sign-off before close release `[PROVEN: CI-CODE]`.
- **Proof:** Step 31 privacy evaluation (`privacy-filter-eval.md`), Step 45 QBO contract & cross-tenant CI suites `[PROVEN: CI-CODE]` `[PROVEN: STEP31-EVAL]`. Live Intuit App Store listing & UK/UAE GDPR/PDPL counsel addenda remain `[FLAGGED — UNPROVEN]`.
- **Next step:** Post-freeze: share `security-page.md`, `gap-analysis.md`, and QBO sandbox demo once Step 41 baseline clears.

### 3.4 Investors (Evaluating Segment C as the Venture-Scale ARPU Engine)
- **Problem in their words:** Investors challenge how a Karachi micro-SMB bookkeeping startup reaches `$2.5M+ ARR` (`$10M` at `4×` assumed) without hiring 160 accountants during close week `[PROVEN: MARKET-S10]`.
- **Result we deliver:** The exact same Cloudflare Worker + DSoR port + MCP Apps + KSoR/SSoR core proven in Pakistan plugs directly into QuickBooks Online (`src/dsor/adapters/qbo.ts`) for `7.5×–10×` higher ARPU in UAE/UK (`~1,080` blended shops for `$2.5M ARR` vs. `7,667` micro-PKR shops, cutting close-week review load `7.1×`) — gated strictly on PPP evidence triggers in [`moat.md`](../moat.md) `[PROVEN: MARKET-S10]` `[PROVEN: MOAT-S45]`.
- **Proof:** Working `qbo` adapter passing the exact same `LedgerPort` contract tests as `native-neon` (`MOAT-CONTRACT-03/04`, `MOAT-WORKER-03/04`) `[PROVEN: CI-CODE]`. Real UAE/UK willingness to pay, CAC, and churn remain `[FLAGGED — UNPROVEN]`.
- **Next step:** Review PPP pivot triggers in `venture/docs/moat.md` and weekly CAC-vs-baseline gating in `venture/docs/gtm/pipeline-report.md`.

---

## 4. Master Claim-to-Proof Audit Table (Testing Target #1)

| Claim ID | Claim Statement | Segments Using Claim | Status | Proof Source / Reason Flagged | Allowed in External Outreach Today? |
| :---: | --- | :---: | :---: | --- | :---: |
| `CLM-01` | Reconciled `42` rows, caught `28` duplicate JazzCash/notebook overlaps, `Pending: 0` in 2 days on a 6-staff Karachi retailer diagnostic | A, B | `[PROVEN: PILOT-01]` | [`venture/evidence/pilot-commitments.md`](../../evidence/pilot-commitments.md) | **Yes (anonymized — never name shop)** |
| `CLM-02` | Pure metered `PKR 0` base fee; rejected ACCA draft closes are mechanically billed `PKR 0` | A, B | `[PROVEN: CI-CODE]` | `src/billing/`, `test/billing/step37-get-paid.workers.test.ts` | **Yes** |
| `CLM-03` | Neon Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`), per-company DO/R2 isolation, `viewer` wage/drawing redaction, `SEC-02` verified ACCA lock | A, B, C | `[PROVEN: CI-CODE]` | `test/cross-tenant/`, `test/security/`, `test/tenant/` in CI | **Yes** |
| `CLM-04` | Self-hosted OpenAI Privacy Filter measured `90.7% P / 85.0% R` (`0/18` shop-name FPs; misses `11/18` ALL-CAPS & `9/12` Urdu/Arabic names — not anonymization) | B, C | `[PROVEN: STEP31-EVAL]` | `venture/product/docs/privacy-filter-eval.md`, `security-page.md` | **Yes (only WITH stated limits)** |
| `CLM-05` | 20-shop synthetic Neon `dev` burst completed in `12.5 s` backing `>= 99.0%` close / `>= 99.5%` approval SLO targets | B, C | `[PROVEN: STEP35-LOAD]` | `venture/product/docs/load-report.md`, `service-levels.md` | **Yes (label as Neon `dev` load test, not live prod uptime)** |
| `CLM-06` | `qbo` external DSoR adapter passes `LedgerPort` contract, idempotency, `1h`/`24h` mirror staleness & cross-tenant tests in local CI | C | `[PROVEN: CI-CODE]` | `src/dsor/adapters/qbo.ts`, `test/moat/` | **Yes (label as local sandbox CI, not live Intuit App Store)** |
| `CLM-07` | Paying customers cleared / live recurring monthly revenue | A, B, C | `[FLAGGED — UNPROVEN]` | `PKR 0` cleared cash to date (`PILOT-01` pending clearance) | **NO — NEVER CLAIM** |
| `CLM-08` | Owner saves `6+` hours/month or recovers `>= PKR 15,000/month` in cash leaks | A | `[FLAGGED — UNPROVEN]` | `unit-economics.md` §6 (`assumed`, not stopwatch-logged) | **NO — HOLD UNTIL MEASURED** |
| `CLM-09` | ACCA practices cut year-end retail cleanup hours by `X%` or review in `<= 35 min/close` | B | `[FLAGGED — UNPROVEN]` | `n = 0` partner calls; Trigger 4 stopwatch logs still open | **NO — TEST IN `EXP-01..03` FIRST** |
| `CLM-10` | UAE/UK QBO SMEs save `$300–$800/mo` or achieve `80–90%` margin | C | `[FLAGGED — UNPROVEN]` | `0` UAE/UK customer interviews; VAT/HMRC KSoR rules unbuilt | **NO — HOLD AT `$0` SPEND** |
| `CLM-11` | SOC 2 certified, live Okta/Entra SSO verified, or executed vendor DPAs (`REM-01`) / MFA (`REM-04`) live in production | B, C | `[FLAGGED — UNPROVEN]` | `gap-analysis.md` §2 (`GAP` / `PARTIAL`) | **NO — EXPLICITLY REFUSE TO CLAIM** |
