# Sandbox Tenant & Scripted Demo Walkthrough — Ledger Desk (`venture/docs/enterprise/demo.md`)

**Date:** `2026-12-31`  
**Sandbox Tenant ID:** `org_ledger_desk_sandbox` (`tenant_kind = 'sandbox'`)  
**Synthetic Demo Company:** **Synthetic Demo Fragrance House** *(100% made-up specialty fragrance & cosmetics shop; zero real people, zero real shop names, zero customer data)*  
**Cost & Freeze Mode:** Runs at **`$0.00`** locally (`wrangler dev` + Neon `dev` branch) with recorded model answers and zero live LLM calls; deploys cleanly to staging/prod once the Step 15 freeze lifts.

---

## 1. How the Sandbox Tenant Works (Safety & Nightly Reset)

| Property | Configuration & Guarantee |
| --- | --- |
| **Tenant ID & Kind** | `org_ledger_desk_sandbox` registered in `companies` with `tenant_kind = 'sandbox'` (migration `019_step47_enterprise_sso_and_sandbox.sql`). |
| **Tenant Isolation Wall** | Runs under the **exact same** Neon Forced RLS (`ledger_desk_app`, `NOBYPASSRLS`), per-company Durable Objects (`company:org_ledger_desk_sandbox:*`), R2 prefix (`org:org_ledger_desk_sandbox:*`), and Better Auth org membership checks as every real customer. **Cannot read, query, or modify any real customer's data** (proven in `ENT-CONTRACT-03` and `ENT-WORKER-05`). |
| **Nightly Automatic Reset** | Scheduled via existing daily Cron Trigger **`0 4 * * *`** (`09:00 PKT` / `04:00 UTC` in [`wrangler.jsonc`](../../product/wrangler.jsonc)), wiping any prospect-created expenses, answers, drafts, or mutations inside `org_ledger_desk_sandbox` and deterministically restoring the exact baseline seed below — never touching any `customer` or `internal` tenant. |
| **Zero Real Data / Zero Live Spend** | Uses strictly synthetic `@sandbox.ledgerdesk.test` demo accounts, synthetic receipts (`SBX-EXP-*`), and recorded deterministic worker responses (`$0.00`). Outbound WhatsApp/Stripe/QBO live side effects are disabled inside the sandbox. |
| **Self-Serve Prospect Entry Points** | `GET /api/v1/sandbox/info` (public, zero-PII overview & walkthrough guide) · `POST /api/v1/sandbox/session` (issues a scoped synthetic sandbox demo session for `owner` or `viewer` without touching any customer org) · `POST /api/v1/admin/sandbox/reset` (`PLATFORM_ADMIN_SECRET`-gated deterministic reset used by ops & CI tests). |

---

## 2. Deterministic Seed Dataset (Restored Every Night at `04:00 UTC`)

Every nightly reset leaves `org_ledger_desk_sandbox` in this exact clean state for **`2026-12`**:

| Seed Item | Details (100% Synthetic) | Why It Exists in the Demo |
| --- | --- | --- |
| **Demo Organization** | `org_ledger_desk_sandbox` — *Synthetic Demo Fragrance House* (2–10 staff cash + Easypaisa/bank retail profile) | Matches Ledger Desk's beachhead without risking any real business data. |
| **Demo Accounts** | Scoped synthetic **`owner`** and **`viewer`** demo accounts (under the `sandbox.ledgerdesk.test` synthetic domain, issued automatically by `POST /api/v1/sandbox/session`) | Lets prospects test both full owner workflow and strict `viewer` redaction (`cash_wages`, `staff_advances`, `owner_drawing_personal` hidden). |
| **Active Close Period** | `2026-12` (`status: 'open'`, `closePackReleased: false`) | Ready for live interactive expense recording, Suspense resolution, and close-summary inspection. |
| **Seeded Ledger Entries (`5` synthetic items)** | 1. `SBX-01`: Counter cash & bank inflows (`PKR 485,000.00`, `online_transfer`)<br>2. `SBX-02`: Packaging & glass bottles (`PKR 112,500.00`, `supplier_stock_packaging`, synthetic supplier `Synthetic Bottle Supply Co`)<br>3. `SBX-03`: Staff cash wages (`PKR 48,000.00`, `cash_wages` — **redacted from `viewer`**)<br>4. `SBX-04`: Unmatched Easypaisa transfer (`PKR 14,500.00`, `suspense`, flag `unclassified_suspense` — **Open Suspense Question #1**)<br>5. `SBX-05`: Cash outflow missing receipt (`PKR 3,200.00`, `suspense`, flag `receipt_missing` — **Open Suspense Question #2**) | Demonstrates exact minor-unit PKR math, `viewer` payroll redaction, and KSoR Rules 06 & 10 transparent Suspense handling (zero delete/hide buttons). |
| **Demo SSO Preview** | Synthetic OIDC provider metadata example (disabled for cross-org joins; live SSO tests run in isolated synthetic orgs) | Shows IT/security leads how per-company OIDC/SAML links to Better Auth `organization()`. |

---

## 3. Scripted 10-Minute Enterprise Demo Walkthrough

Use this script for live prospect calls or self-serve trial emails. Every step works identically on local `wrangler dev` (`http://127.0.0.1:8787`) and (post-freeze) `https://ledger-desk-staging.workers.dev`.

### Act 1 — Instant Self-Serve Entry & Tenant Isolation Framing (Minutes 0–2)
1. Call **`GET /api/v1/sandbox/info`** (or open the demo landing overview): confirm `orgId: "org_ledger_desk_sandbox"`, `resetSchedule: "0 4 * * *"`, `syntheticOnly: true`, and `activePeriod: "2026-12"`.
2. Call **`POST /api/v1/sandbox/session`** with `{ "role": "owner" }` to receive an authenticated sandbox session cookie for the synthetic sandbox `owner` account (scoped strictly to `org_ledger_desk_sandbox`).
3. **Talk track for procurement/IT:** *"Everything you are about to click lives inside `org_ledger_desk_sandbox` behind the exact same Postgres Forced Row-Level Security and per-company Durable Objects as paying accounts — and resets cleanly every night at 04:00 UTC."*

### Act 2 — Face 1: Record an Expense & Inspect Exact PKR Books (Minutes 2–5)
1. **Check current books:** Call `POST /api/v1/books/ask` (`{ "month": "2026-12", "question": "Give me the December 2026 operating summary" }`) — show exact server-computed PKR totals (`Money In: PKR 485,000.00`, `Pending Suspense: 2 items`), `asOfDate: "2026-12-31"`, and admitted KSoR citations.
2. **Record a new sample expense:** Call `POST /api/v1/expenses` with a synthetic bottle-label expense (`requestId: "sbx-demo-exp-01"`, `month: "2026-12"`, `date: "2026-12-20"`, `amountPkr: "4250.00"`, `currency: "PKR"`, `category: "supplier_stock_packaging"`, `supplier: "Synthetic Label Print"`, `note: "Demo label roll batch"`).
   - Point out idempotency (`requestId`), exact decimal parsing, and that DSoR records the audit decision **before** answering.
3. **Verify role separation (`viewer` redaction):** Call `POST /api/v1/sandbox/session` with `{ "role": "viewer" }` and query `cash_wages` — show deterministic `403` / category redaction protecting staff wages and owner drawings from branch managers.

### Act 3 — Face 2: MCP Connector, Interactive Review Screen & Governance (Minutes 5–8)
1. **Same core, second face (`/mcp`):** Demonstrate the MCP server (`query_monthly_close_summary`, `review_open_questions`, `show_dashboard`) returning the **exact same** `2026-12` figures and `2` open Suspense items (`SBX-04` and `SBX-05`) with interactive MCP App review UI + complete plain-text fallback.
2. **Show KSoR Rules 06 & 10 in action:** Attempt to ask for an off-record deletion or try to self-approve the close as `owner` — show the **fail-closed refusal** (`owner` cannot approve closes; only a platform-verified `SEC-02` ACCA `reviewer` can sign off, and Suspense items can never be deleted or hidden).
3. **Answer one Suspense item (`SBX-04`):** Submit an owner clarification (`record_owner_answer`) explaining `SBX-04` was a supplier packaging deposit, and watch Pending Suspense drop from `2` to `1`.

### Act 4 — Enterprise Trust Proof: Audit Trail, SSO & Nightly Reset (Minutes 8–10)
1. **Owner-only dual audit trail:** Call `GET /api/v1/security/audit-log` as `owner` — show `dsorDecisions` and `securityEvents` side by side with zero PII and correlation IDs (`corr_<16 hex>`).
2. **Enterprise SSO & instant revocation:** Walk the buyer's IT lead through [`venture/docs/product/roles-and-permissions.md`](../product/roles-and-permissions.md) (`@better-auth/sso` OIDC/SAML bound strictly to their company org, default `viewer` role, `SEC-02` ACCA protection, and `connector_access_policies` instant cutoff).
3. **Show nightly reset cleanliness:** Explain (or demonstrate locally via `POST /api/v1/admin/sandbox/reset`) that at `04:00 UTC` every night, the label expense and Suspense answer vanish and `org_ledger_desk_sandbox` returns cleanly to its `5`-entry / `2`-Suspense baseline for the next prospect.
