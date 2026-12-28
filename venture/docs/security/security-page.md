# Security at Ledger Desk (`venture/docs/security/security-page.md`)

**Last Updated:** `2026-12-28`  
**Audience:** Shop owners, accounting practices, and partner security teams evaluating Ledger Desk.

> **Honest Status Statement:** Ledger Desk builds security controls directly into its product and tests them automatically on every code change. **Ledger Desk is NOT currently SOC 2 certified** (nor ISO 27001 / HIPAA certified). Our internal SOC 2 Trust Services Criteria readiness mapping, verified controls, and open remediation plan live openly in [`framework-review.md`](framework-review.md), and every control will undergo independent qualified review before we claim any formal certification.

---

## 1. How Your Company's Data Is Kept Apart (Tenant Isolation)

Every shop or client company on Ledger Desk is strictly isolated at every layer of our architecture:

- **Database isolation (Neon Postgres Forced Row-Level Security):** Every tenant table carries a mandatory `org_id` column and enforces Postgres `ENABLE` + `FORCE ROW LEVEL SECURITY` under a restricted, non-superuser application role (`ledger_desk_app`, `NOBYPASSRLS`). Every database transaction sets a transaction-local company context (`app.current_org_id`), so one company's query cannot read or modify another company's ledger entries, receipts, search passages, access reviews, or audit logs—even if application code had a bug.
- **Compute & state isolation (Cloudflare Durable Objects & Workflows):** Conversation state (`PiLedgerWorker`), monthly close state (`OrgProcessStoreDO`), workflow locks/budgets (`CompanyCoordinatorDO`), and platform connectors (`PlatformControlDO`) are partitioned per company (`company:<orgId>:*`).
- **File storage isolation (Cloudflare R2):** Receipt photos and Monthly Close Pack PDFs are stored strictly under company-scoped prefixes (`org:<orgId>:...`) and validated on every read against path traversal or cross-company keys.
- **No cross-customer AI or knowledge sharing:** Your raw ledger, receipts, and uploaded shop policies are never shared with other companies and never enter our shared rulebook. Only de-identified, general accounting rules reviewed and explicitly signed off by a qualified accountant (`human:expert`) reach Ledger Desk's shared Knowledge System of Record (`knowledge_passages`, strictly read-only at runtime).
- **Automated cross-tenant verification:** Every code change runs blocking cross-tenant isolation tests in CI ([`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml)) covering APIs, MCP tools, search passages, privacy placeholders, connectors, audit logs, and monthly access reviews.

---

## 2. Encryption in Transit and at Rest

- **In transit:** All traffic between customers, WhatsApp, MCP hosts (Claude / ChatGPT), Cloudflare Workers, Cloudflare Hyperdrive, Neon Postgres (`ssl: true` strict CA verification in `src/dsor/pg-ssl.ts`), and customer webhooks (`https://` required) is encrypted via TLS.
- **At rest:** Customer database records (Neon Postgres), receipt/PDF files (Cloudflare R2), and Durable Object SQLite state are encrypted at rest by Neon and Cloudflare.
- **Credentials & secrets:** Passwords are hashed with 100,000-iteration Web Crypto PBKDF2-SHA256; company API keys and connector webhook secrets are stored strictly as SHA-256 digests (shown once at creation); runtime signing secrets fail closed (`HTTP 500`) if missing or short (`src/security/secrets.ts`).

---

## 3. How AI & Our Measured Privacy Filter Handle Your Data

- **Deterministic accounting math:** All cash totals, statement deduplication, role checks, and month-end tie-out arithmetic execute in deterministic TypeScript code—never by asking a language model to do math or authorize actions.
- **Zero-training model policy:** Real customer financial records are processed strictly under **Paid-Tier / Commercial API terms where providers do NOT train on inputs or outputs** (`Used to improve our products: No`). Free-tier AI keys are forbidden on customer data. Cloudflare AI Gateway enforces `cf-aig-skip-cache: true` and disables prompt/completion payload logging (`0` days retention) on non-public data.
- **Measured Privacy Filter Control (Step 31 — Defense-in-Depth, Never Anonymization):**
  - Before customer text leaves our infrastructure for model calls, logs, AI Gateway, MCP responses, search embeddings (`FLOW-13`), or worker memory (`FLOW-14`), Ledger Desk runs a local **OpenAI Privacy Filter** (`openai/privacy-filter` `q4` ONNX, Apache 2.0) combined with deterministic Pakistani/regional format rules (CNICs, Pakistani mobile numbers, IBANs, bank accounts, emails).
  - **Self-hosted on our own infrastructure:** The filter runs inside our own container runtime (local Node 24/Docker in dev; Cloudflare Container `standard-1` in production), so checking text creates **zero copies at OpenAI**—OpenAI is **not** a subprocessor for this filter, while **Cloudflare** (as the Container host) is listed on our [subprocessor list](subprocessors.md).
  - **Published measured performance & honest limits** ([`privacy-filter-eval.md`](../../product/docs/privacy-filter-eval.md), measured on 120 synthetic Ledger Desk texts / 173 gold personal spans):
    - **Hybrid `precise` (`FLOW-01`, `FLOW-03`, `FLOW-11`):** **`90.7%` precision · `85.0%` recall (`F1 87.8%`)**, with **`0 / 18`** false marks on fragrance/attar business names, **`100.0%` recall** on CNICs (`secret`), IBAN/account numbers, emails, URLs, and addresses, **`94.3%`** on phone numbers, and **`70.7%`** on person names (`private_person`).
    - **Hybrid `broad` (`FLOW-05`, `FLOW-06`, `FLOW-07`, `FLOW-12`, `FLOW-13`, `FLOW-14`):** **`84.0%` precision · `85.0%` recall (`F1 84.5%`)**, lifting `private_person` recall to **`72.0%`** for irreversible egress (such as search embeddings), failing closed (`refuse_indexing` / hold in Suspense) if the filter service is unavailable.
    - **Stated limits (never claimed as anonymization):** The filter is a **measured defense-in-depth pseudonymization/redaction control**, never anonymization and never a 100% guarantee. On our evaluation set it missed **11 / 18 ALL-CAPS Pakistani bank-line names** and **9 / 12 Urdu/Arabic script names**; those scripts therefore stay strictly on Paid-Tier zero-training models and are never sent to open-weight endpoints. Temporary restore mappings (`privacy_placeholder_mappings`) are isolated under Forced RLS, expire automatically after **14 days**, and are erased immediately on deletion requests.

---

## 4. Who Can Access Your Data — and How You Know If Someone Looked

- **Strict least-access roles** ([`src/auth/roles.ts`](../../product/src/auth/roles.ts), re-checked live in the database on every request):
  - **`owner` (Shop Owner):** Full visibility into shop books, expenses, Suspense answers, exports, member/WhatsApp management, security audit log, and monthly access reviews. Cannot self-approve the independent accountant close gate.
  - **`reviewer` (Platform-Verified, NDA-Bound ACCA / CA):** Can inspect books/exceptions, pull the company emergency stop switch, and approve/reject Monthly Close Packs via expiring signed links bound to the exact ledger snapshot hash. Shop owners cannot assign unverified accounts as `reviewer` (`SEC-02`).
  - **`viewer` (Shop Staff):** Strictly read-only access to permitted operating summaries; **`cash_wages`, `staff_advances`, and `owner_drawing_personal` are hidden/redacted across all REST and MCP tools**.
  - **Instant revocation:** Removing a member or unlinking a lost/SIM-swapped WhatsApp phone revokes web sessions, OAuth access, and WhatsApp access immediately.
- **Two complementary, append-only audit trails (owner-visible, zero duplication):**
  1. **Customer-record actions (DSoR governed door):** Every action on your company's books (`dsor_audit_decisions` + `dsor_intents`) is recorded append-only before any answer or write occurs (including refusals and KSoR rule citations).
  2. **Access, identity & admin actions (`security_audit_logs`):** Every sign-in, member invite/removal, role change, signed approval decision, data export, deletion execution, admin action, access-review confirmation, and scheduled retention purge is recorded append-only (protected by database immutability triggers and zero-PII checks) for **6 years**.
  - A company's `owner` (and **only** that company's `owner`—never `reviewer`, `viewer`, or another company) inspects both records side by side via `GET /api/v1/security/audit-log`.
- **Monthly Access Reviews:** Each month, Ledger Desk generates a per-company access review listing every organization member and role, masked linked WhatsApp numbers (`***1234`), active scoped API key prefixes, and active per-company connectors for the shop `owner` to review and confirm (`GET`/`POST /api/v1/security/access-reviews`). Unconfirmed reviews older than **14 days** are flagged `overdue`.

---

## 5. Data Retention and Verified Deletion

Our code-enforced retention schedule ([`src/security/compliance.ts`](../../product/src/security/compliance.ts), [`deletion.md`](../../product/docs/deletion.md)) deletes expired data automatically via a scheduled job while preserving required accounting/audit proof:

| Data Class | Retention Window | How It Is Removed |
| --- | --- | --- |
| **Privacy placeholder restore mappings** | **14 days** | Scheduled retention job & immediate deletion on request |
| **Unfinished Suspense review drafts (`ReviewDraftDO`)** | **14 days** (or cleared on submit) | Automatic TTL purge & scheduled sweep |
| **Expired WhatsApp one-time link codes** | **1 day** past expiry | Scheduled retention job |
| **WhatsApp webhook dedup IDs (`wamid`)** | **30 days** | Scheduled retention job |
| **Metadata-only operational, routing, MCP & usage logs** | **90 days** | Scheduled retention job (contains zero PII or amounts) |
| **AI Gateway prompt/completion payload logs** | **0 days (disabled)** | Payload logging disabled; `cf-aig-skip-cache: true` |
| **Departing/cancelled shop active data** (receipts in R2, uploaded policy docs/embeddings, personal notes) | **90-day** post-cancellation grace *(or immediate within 7 business days on written owner request)* | Verified deletion script (`delete:company`) & scheduled post-grace purge |
| **Anonymized append-only statutory & audit records** (`dsor_audit_decisions`, `case_records`, `erasure_records`, `security_audit_logs`) | **6 years** *(draft Pakistan ITO 2001 s.174 baseline, pending qualified ACCA/lawyer sign-off)* | Personal content wiped separately without rewriting history; immutable `erasure_records` + `deletion_lineage_records` issued as proof |

**Honest boundaries:** Copies outside Ledger Desk's infrastructure—such as messages on WhatsApp/Meta servers, conversations inside the customer's own Claude or ChatGPT account, Cloudflare platform stdout logs, and short-term model-provider abuse logs—cannot be deleted via Ledger Desk's API and are stated plainly in every deletion confirmation ([`deletion.md`](../../product/docs/deletion.md) §4).

---

## 6. How to Report a Security Problem

If you discover a security vulnerability, suspect unauthorized access, or lose a linked WhatsApp device:

1. **Immediate self-service controls:** Unlink a lost/SIM-swapped WhatsApp phone immediately via `POST /api/v1/channels/whatsapp/unlink`, revoke compromised API keys via `/api/v1/api-keys`, or trigger your company's emergency stop switch via `POST /api/v1/coordinator/stop`.
2. **Report a security issue to Ledger Desk:** Contact the **Ledger Desk Founder / Security Contact** through the direct pilot support channel provided during onboarding *(role-based contact listed here; no personal email or phone number is committed in our public repository)*.
3. **What we commit to:** We acknowledge security reports promptly, investigate using correlation IDs and append-only audit logs, avoid retaliatory action against good-faith researchers, and communicate honestly if customer data is ever affected. *(Formal breach-notification SLAs and a dedicated `security@` inbox are scheduled under Remediation `REM-05` before broad commercial launch.)*

---

## 7. Live Service Status & Operational Reliability

- **Public Status Page (Zero-PII):** Customers and accounting partners can check live component health (`Worker & Public API`, `MCP Connector & Apps`, `Monthly Close Workflows`, `Approvals & Stop Switches`, and `Privacy Filter Control`) on our built-in public status page at **`GET /status`** (machine-readable JSON feed: **`GET /api/v1/status.json`**). Engaging Ledger Desk's startup-wide emergency stop switch (`GlobalCoordinatorDO`) updates `/status` to `HALTED` automatically.
- **Honest Fate-Sharing Boundary & Out-of-Band Fallback:** Today, `/status` runs inside the main Worker (`ledger-desk-prod`) and therefore shares fate with the app during a bad deploy or Cloudflare Workers outage. Once the Step 15 deploy freeze lifts, `status.ledgerdesk.pk` will move to a decoupled static host (standalone Cloudflare Pages / external status page). For active pilot shops, our incident runbook enforces a **15-minute out-of-band fallback broadcast** via our separate WhatsApp Business ops line and external email (strictly zero PII or amounts) if `/status` is unreachable.
- **Published Service Levels & Incident Runbook:** Our customer-facing service levels, symptom-only alert rules, and incident response procedures are documented in [`venture/product/docs/service-levels.md`](../../product/docs/service-levels.md) and [`venture/product/docs/runbook.md`](../../product/docs/runbook.md).
