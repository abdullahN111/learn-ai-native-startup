# Getting Started With Ledger Desk (`venture/docs/product/getting-started.md`)

**Applies to:** Shop Owners, Finance Controllers, Accounting Practices, and IT Administrators  
**Verified Against Code:** `venture/product/src/` (`2026-12-31`)

Ledger Desk is a **Universal AI Application** for cash-basis Monthly Close Packs: **one core you can trust** (governed DSoR ledger door, append-only SSoR case files, expert-approved KSoR rules, Forced Row-Level Security in Neon Postgres) accessed through **two faces**:
1. **Face 1 — Standalone AI Worker & Web/API/WhatsApp:** Record expenses, import monthly bank/wallet statements, answer Suspense questions via signed web links, and receive an ACCA-signed 1-page Monthly Close Pack.
2. **Face 2 — MCP Connector & Interactive Apps inside Claude and ChatGPT (`/mcp`):** Ask exact PKR questions, open interactive Suspense review screens and dashboards, and start closes directly inside your AI app using the exact same rules and security checks.

---

## Documentation Index

| Guide | What Your Team Will Find |
| --- | --- |
| [**Getting Started**](getting-started.md) *(this page)* | First-day setup, sandbox trial, and monthly close workflow |
| [**Roles, Permissions & Single Sign-On**](roles-and-permissions.md) | `owner`, verified ACCA `reviewer`, read-only `viewer`, OIDC/SAML SSO, and instant revocation |
| [**Review Screens & Dashboards**](review-screens.md) | Interactive Suspense review screens, signed approval links, 14-day drafts, and plain-text fallback |
| [**MCP Connector & Claude Plugin**](connector-and-plugin.md) | Connecting Claude & ChatGPT, admin approval (`connector_access_policies`), and zero-reinstall updates |
| [**Public API & Integrations**](api-and-integrations.md) | `/api/v1/*`, scoped API keys, `close.ready_to_sign` webhooks, and QuickBooks Online DSoR adapter |
| [**Data, Retention & Verified Deletion**](data-and-deletion.md) | Multi-tenant isolation, retention windows, verified deletion proof, and honest external boundaries |
| [**Data Protection & Privacy Filter**](data-protection.md) | Buyer overview of our self-hosted Step 31 privacy filter, measured precision/recall, and honest limits |
| [**Frequently Asked Questions (FAQ)**](faq.md) | Common accounting, security, AI, billing, and IT procurement questions |

---

## Step 1: Try the Self-Serve Sandbox First (Zero Setup, Made-Up Data)

Before connecting real books, your team can test Ledger Desk inside our isolated sandbox tenant (`org_ledger_desk_sandbox` — *Synthetic Demo Fragrance House*, reset nightly at `04:00 UTC`):
- Inspect sandbox status via `GET /api/v1/sandbox/info` and start a scoped demo session via `POST /api/v1/sandbox/session` (see [`venture/docs/enterprise/demo.md`](../enterprise/demo.md) for the 10-minute scripted walkthrough).
- Everything in the sandbox is 100% synthetic and strictly isolated from real customer accounts.

---

## Step 2: Set Up Your Company Organization & Users

1. **Create your company workspace** via Better Auth (`organization()` plugin), receiving an isolated `orgId`.
2. **Assign roles strictly by separation of duties** ([`roles-and-permissions.md`](roles-and-permissions.md)):
   - **`owner`:** Shop owner / finance controller (records expenses, imports statements, answers Suspense items, manages staff & API keys, views audit logs, confirms monthly access reviews). Cannot self-approve closes.
   - **`reviewer`:** Platform-verified, NDA-bound ACCA/CA accountant (inspects books, pulls stop switch, approves/rejects closes via signed links).
   - **`viewer`:** Branch manager or staff (strictly read-only; staff wages, advances, and owner personal drawings are hidden).
3. **Optional — Connect Enterprise SSO (OIDC / SAML):** Your IT administrator links your identity provider to your organization (`@better-auth/sso`); SSO users join strictly inside your company as read-only `viewer` by default.
4. **Optional — Link WhatsApp for Daily Expense Intake:** Signed-in members request a 10-minute one-time code (`POST /api/v1/channels/whatsapp/link-code`) and confirm (`POST /api/v1/channels/whatsapp/link`) to bind 1 phone number to 1 verified member. Close approvals are never accepted over WhatsApp chat.

---

## Step 3: Bring In Your Monthly Statements & Run Your First Close

1. **Import continuous monthly statements** through the governed DSoR door (`POST /api/v1/imports/records`, `owner` only, idempotency-key protected). Malformed files or broken balance tie-outs are refused atomically so partial rows never corrupt your ledger.
2. **Record daily expenses & receipts** (`POST /api/v1/expenses`, WhatsApp, or MCP `record_expense`, supporting `jpeg`/`png`/`webp`/`pdf` up to `5 MB` stored under your company's R2 prefix).
3. **Start the Monthly Close** (`POST /api/v1/closes/start` or MCP `start_close`):
   - Deterministic code deduplicates statements, classifies lines against our 20 expert-approved KSoR rules, and flags unclear items transparently in **Suspense (`Pending N Answer`)** — never silently deleting or hiding items.
   - The `owner` answers Suspense questions via signed web link (7-day TTL) or MCP App review screen.
   - The assigned ACCA `reviewer` inspects the tie-out and signs off via signed approval link (48-hour TTL, bound to `ledgerSnapshotHash`) or MCP App screen.
4. **Receive your Monthly Close Pack:** Once signed off by `human:expert`, your reconciled 1-page management Cash-Basis Close Pack and working ledger are ready for your leadership and external tax adviser.
