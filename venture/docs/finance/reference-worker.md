# First Reference Worker — Ledger Desk (`venture/docs/finance/reference-worker.md`)

**Date:** `2027-01-01`  
**Owner:** Founder (`Who Decided: Me`)  
**Anchored To:** Part IV Lesson **37.9 (*The First Reference Worker*)** · [`venture/product/docs/architecture.md`](../../product/docs/architecture.md) · [`venture/docs/enterprise/gap-analysis.md`](../enterprise/gap-analysis.md) · [`venture/docs/moat.md`](../moat.md)

> **What This Document Is:** A plain, honest specification of Ledger Desk's **First Reference Worker** — the standard worker assembled from our own Universal AI Application platform (`venture/product/`) — stating exactly **what it can do today** (verified by automated Vitest + CI tests at `$0.00`) and **what it cannot do yet** (every technical, operational, security, and live-traction limit stated without gloss).

---

## 1. Identity & Architecture (One Core, Two Faces, Three Governed Records)

- **Reference Worker Name:** **Ledger Desk Cash-Basis Monthly Close Worker (`v0.1` — Reference Build)**
- **Job Sold (Finished Work):** Turn a small multi-channel business's monthly cash, bank, mobile-wallet (Easypaisa/JazzCash), and receipt handovers into a deterministically deduplicated, KSoR-classified, owner-clarified, NDA-bound ACCA-signed **1-page v2 Monthly Close Pack** within 3 business days of month-end — plus cited `ask_books` Q&A and instant `record_expense` capture.
- **Platform Assembled From (`venture/product/`):**
  - **One Core You Own:** Cloudflare Workers (TypeScript strict mode, Node 24, Zod 4) · **Pi Durable (`@earendil-works/pi-durable@1.8.x`)** in per-conversation Durable Objects (`$0` idle hibernation, crash-resumable SQLite) · **Cloudflare Workflows** (`MonthlyClose` multi-day `waitForEvent` two-level approval) · **Queues + Transactional Outbox** · **Neon Postgres via Hyperdrive + `pg`** with `NOBYPASSRLS` + Forced Row-Level Security · **Better Auth + `organization()` + `@better-auth/sso`** (`owner` / `reviewer` / `viewer` + `SEC-02` `verified_reviewers`).
  - **Two Faces on the Same Core:**
    1. **Face 1 — Standalone AI Worker:** WhatsApp Business Cloud intake (`POST /channels/whatsapp`), web review/approval portal, sandbox (`org_ledger_desk_sandbox`), accountant webhook (`close.ready_to_sign`), and internal ops/GTM control plane.
    2. **Face 2 — MCP Connector & MCP Apps (`createMcpHandler`):** Interactive screens inside Claude and ChatGPT (`@modelcontextprotocol/ext-apps`, URL-mode billing elicitation, Skills over MCP, Step 40 plugin bundle).
  - **Three Governed Records:**
    - **KSoR (`venture/ksor/` — knows):** `20 / 20` `human:expert`-approved `stable` + `public` cash-basis accounting rules (`0` drafts admitted, compile-time `build.lock.json` verification, KSoR-traceable skills).
    - **SSoR (`matters` + `case_records` in Neon — tracks):** Append-only per-close case file with server-assigned claim origins (`observed` / `confirmed` / `reported` / `inferred`), decisions logged before acting, and tenant-isolated learning (`experience` + `decision_reason`, zero cross-shop leakage).
    - **DSoR (`src/dsor/` — acts):** Section 21 governed door with swappable adapters (`fake`, `native-neon`, and `qbo` QuickBooks Online), exact minor-unit PKR/currency arithmetic, idempotency claims, `OUTCOME_UNKNOWN` reconciliation (never blind retries), and split `1h` active-close / `24h` off-close mirror staleness checks.

---

## 2. What the First Reference Worker CAN Do Today (Verified in `$0.00` CI)

| Capability | Verification Proof in Repo | Honest Scope of Proof |
| --- | --- | --- |
| **Crash-safe durable turns & multi-day close approvals** | Step 16/19 Pi Durable `ctx.abort()` resume (`toolCalls: 1`) + Cloudflare Workflow `waitForEvent` two-level approval (`ledgerSnapshotHash`-bound ACCA tokens) | Proven in Vitest Workers runtime (`$0.00`, synthetic fixtures) |
| **Strict multi-tenant, role isolation & owner MFA (`REM-04`)** | Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`) across Neon migrations `001`–`020`; `SEC-02` `verified_reviewers` lock; `@better-auth/sso` DNS TXT domain verification + production unsigned-callback block; Better Auth `twoFactor()` TOTP MFA enforced on password-based `owner` accounts without blocking SSO (`MFA-WORKER-01/02`) | Proven across `28` contract & `35` Workers test files in CI |
| **Deterministic deduplication & KSoR Rules 01–20 enforcement** | `ksor:check` (`20/20` admitted, `0` drafts); `22/22` raw Roman Urdu/English edge-case suite (`npm run eval:edge-cases`); permanent refusal of "Exclude/Hide Cash" (Rule 10) and unreviewed pack release (Rule 06) | Proven in deterministic CI; `PILOT-01` offline diagnostic caught `28` JazzCash/notebook overlaps (`42` reconciled rows) |
| **Hybrid personal-data filter (`REM-03` normalized) & verified deletion with lineage** | Step 31 Hybrid `precise` filter post-`REM-03` (**`92.9% P / 91.3% R / 92.1% F1`**, `0/18` shop-name FPs; ALL-CAPS bank-name misses reduced `11/18 → 1/18`) + `scripts/delete-company.ts` + `/internal/purge-org` | Proven in local ONNX eval (`$0.00`) & privacy tests; Container `standard-1` deploy pending freeze lift |
| **Metered per-accepted-result billing & server-side paid check** | `src/billing/` + `013_step37_billing.sql`: rejected close = `PKR 0` mechanically, replay-safe idempotency, Day-8 write lock while reads & `/billing/pay` stay open | Proven in Vitest & Stripe Test Mode adapter; live checkout pending freeze lift |
| **Two-face MCP Connector, Generative UI & Skills over MCP** | `npm run eval:mcp-tools` (`>= 18/20`), `npm run eval:intents` (`>= 17/20`), `npm run eval:connector` (`>= 90%`, `100%` hard-fail safety), Step 40 plugin bundle | Proven in deterministic CI (`$0.00`); live Claude/ChatGPT directory submission pending freeze lift |
| **Self-improving loop, safe canary releases & internal ops/GTM** | Step 43 isolated Dream & Gate (`eval:learning`), Step 44 10% canary + `< 1s` rollback (`eval:releases`), Step 46 `org_ledger_desk_internal` 5-day synthetic week-away rehearsal, Step 48 claim-proof draft-only GTM pipeline (`report:gtm-pipeline`) | Proven in `$0.00` CI with zero unapproved external sends or publishes |
| **Isolated self-serve sandbox demo** | `org_ledger_desk_sandbox` (100% made-up data, nightly `0 4 * * *` reset) | Proven in Step 47 Workers & cross-tenant tests |

---

## 3. What the First Reference Worker CANNOT Do Yet (Stated Plainly)

### A. Live Production & Commercial Limits (`SUBMITTING.md` §4 — Active `$0.00` Freeze)
1. **Early live traction only (`1` cleared shop, `0` live cloud URLs):** Ledger Desk has **`1` cleared paying shop (`PKR 3,500` on `PILOT-01` Starter close, `2027-01-01`; redacted proof privately outside Git)**, **`0` live production URLs**, **`0` live ACCA partner calls (`EXP-01..03`)**, and **`0` months of live production uptime/SLA history**.
2. **Unmeasured real-world ACCA review time (Trigger 4 open):** Our `25 min` baseline (`32.5 min` conservative) and `PKR 2,000/hr` ACCA rate remain **`guessed`** until a written per-close quote (`<= PKR 1,200/close`) and stopwatch-measured review logs exist across real closes.
3. **Zero live external integrations verified end-to-end:** Intuit QBO production OAuth/App Store review, live Entra ID / Okta JWKS & SAML X.509 IdP callbacks, live Cloudflare Containers `standard-1` deploy, live Paid-Tier Gemini/Anthropic billing reconciliation, and live WhatsApp Cloud API delivery all await lifting the Step 15 deploy freeze.

### B. Security, Legal & Privacy Gaps Blocking Unredacted Real-Client Rollout ([`gap-analysis.md`](../enterprise/gap-analysis.md))
4. **`REM-01` (Vendor DPAs & Lawyer-Reviewed MSA/DPA):** Paid-Tier zero-training vendor DPAs (Cloudflare, Neon, Google Paid Tier, Meta, Stripe) and qualified counsel review of our customer MSA/Order Form/Privacy Notice are **not yet executed**.
5. **`REM-03` (Container Deploy & Remaining `1/18` ALL-CAPS / Urdu-Arabic Limits):** Code normalization (`normalizeAllCapsForDetection()`) cut ALL-CAPS bank-line misses from `11/18` → **`1/18`** (`92.9% P / 91.3% R / 92.1% F1`), while staging `standard-1` container deployment still awaits freeze lift and Urdu/Arabic script names remain `9/12` missed (never claim "100% anonymization").
6. **External Hosting for Decoupled Status Page (`REM-04` Owner MFA Now Closed):** Better Auth `twoFactor()` TOTP MFA for password `owner` accounts (`REM-04`, migration `020`) is now implemented and verified in CI (`MFA-WORKER-01/02`), and the standalone static status page is built in [`venture/status-page/index.html`](../../status-page/index.html); publishing it to an independent static host (GitHub Pages / dedicated Cloudflare Pages project) remains pending founder publish.
7. **No SOC 2 report or external pen-test (`REM-02` / `REM-07`):** Independent human security review (`REM-02`) is required before Client #1; formal CPA SOC 2 Type I/II awaits Stage 2 ARR/pipeline.

### C. Human Staffing & Continuity Limits ([`founders.md`](../founders.md), [`week-away.md`](../operations/week-away.md))
8. **Single-human bottlenecks (`0` delegates staffed today):** **`ops_backup_delegate` has `0` humans assigned** and **Backup ACCA #2 has `0` humans assigned**. Until both roles are filled by real vetted people, active direct shops are capped at `1–2` shops, practice pilots stay capped at `2–3` clients post-paid, and a real unreachable 5-working-day founder week away cannot be taken.

### D. Permanent / Intentional Domain Exclusions (Not Just "Not Yet" — Out of Scope by Design)
9. **No FBR tax filing, accrual/SKU COGS, payroll processing, or audited *udhaar*:** Strictly cash-basis management accounts for an external tax adviser; no automated tax filing or legal/tax advice.
10. **No UAE VAT / UK HMRC accrual rules yet:** Requires qualified UAE/UK `human:expert` KSoR rule authoring before selling to Segment C.
11. **No on-premises installations or Customer-Managed Encryption Keys (CMEK):** Explicitly refused as single-buyer one-offs ([`gap-analysis.md`](../enterprise/gap-analysis.md)).
12. **No autonomous accounting sign-off or off-record cash hiding:** KSoR Rules 06 & 10 permanently block releasing an unreviewed Close Pack or excluding/hiding real cash records.

---

## 4. Reference Worker Unit Cost & Release Bar

- **Measured/Synthetic Core Variable Cost (AI + Runtime + Privacy Container):** **`PKR 125.96 / shop-month`** (`$0.46/mo` at `276 PKR/USD`; `PKR 1,209.29` when including Ledger Desk's conservative `32.5m` ACCA review).
- **Release Gate Before Calling It "Production Reference Ready":** Lift Step 15 freeze → close `REM-01`, `REM-02`, `REM-03`, `REM-04`, and decoupled `/status` → staff `ops_backup_delegate` + Backup ACCA #2 → complete `>= 10` real paid closes with stopwatch-measured ACCA review `<= 35 min` and `>= 90%` live Promptfoo frontier-model edge-case pass rate.
