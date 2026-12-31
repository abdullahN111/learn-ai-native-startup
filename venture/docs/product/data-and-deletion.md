# Data Storage, Retention & Verified Deletion (`venture/docs/product/data-and-deletion.md`)

**Verified Against Code:** [`src/security/compliance.ts`](../../product/src/security/compliance.ts) · [`scripts/delete-company.ts`](../../product/scripts/delete-company.ts) · [`scripts/delete-conversation.ts`](../../product/scripts/delete-conversation.ts) · [`venture/product/docs/deletion.md`](../../product/docs/deletion.md) · [`venture/product/docs/stores.md`](../../product/docs/stores.md)

You own your company's financial records and documents. Ledger Desk isolates every company across four independent walls, enforces code-level data retention windows, and provides verifiable deletion with immutable proof — while stating honestly where external platform boundaries begin.

---

## 1. Four-Wall Multi-Tenant Isolation

1. **Database Wall (Neon Postgres Forced RLS):** Every tenant table carries `org_id` and enforces `ENABLE` + `FORCE ROW LEVEL SECURITY` under restricted non-superuser role `ledger_desk_app` (`NOBYPASSRLS`) bound to transaction-local `app.current_org_id`.
2. **Compute & State Wall (Cloudflare Durable Objects & Workflows):** Conversation state (`PiLedgerWorker`), close state (`OrgProcessStoreDO`), locks/budgets (`CompanyCoordinatorDO`), platform settings (`PlatformControlDO`), and Workflows (`company:<orgId>:close:<yyyy-mm>`) are partitioned strictly by company.
3. **File Storage Wall (Cloudflare R2):** Receipt photos and Close Pack PDFs live strictly under `org:<orgId>:` prefixes with path-traversal and cross-tenant key validation (`assertR2KeyBelongsToOrg`).
4. **AI & Search Wall:** Uploaded company policies & search embeddings (`documents`/`passages`) and learned company memory (`experience`/`memory`) stay strictly inside your company's Forced-RLS wall. Shared `knowledge_passages` is strictly read-only (`SELECT` only) and holds **zero** customer data — only expert-approved general accounting rules (`20 / 20` admitted, `0` drafts).

---

## 2. Code-Enforced Data Retention Schedule

Retention windows are enforced in [`src/security/compliance.ts`](../../product/src/security/compliance.ts) and executed automatically by Ledger Desk's scheduled retention job (appending immutable `retention_runs` proofs):

| Data Class | Retention Window | Removal Behavior |
| --- | :---: | --- |
| **AI Gateway prompt/completion payload logs** | **`0 days` (disabled)** | Payload logging disabled; `cf-aig-skip-cache: true` on all non-public traffic |
| **Expired WhatsApp one-time link codes** | **`1 day`** past expiry | Purged automatically by scheduled retention job |
| **Privacy placeholder restore mappings** (`privacy_placeholder_mappings`) | **`14 days`** TTL | Auto-purged on expiry & deleted immediately on deletion request |
| **Unfinished Suspense review drafts** (`ReviewDraftDO`) | **`14 days`** TTL | Cleared on submit or auto-purged on TTL expiry |
| **WhatsApp webhook dedup IDs** (`whatsapp_processed_messages`) | **`30 days`** | Purged automatically by scheduled retention job |
| **Metadata-only operational, usage, routing & MCP logs** | **`90 days`** | Zero PII / zero amounts; purged automatically after 90 days |
| **Departing/cancelled company active data** (receipts in R2, uploaded docs/embeddings, learning memory, drafts) | **`90-day`** post-cancellation grace *(or within **7 business days** on written `owner` request)* | Hard-deleted across Neon, R2, and Durable Objects (`afterCount: 0`) |
| **Anonymized append-only statutory & audit records** (`dsor_audit_decisions`, `case_records`, `security_audit_logs`, `erasure_records`, `retention_runs`) | **`6 years`** *(draft Pakistan ITO 2001 s.174 baseline pending ACCA/lawyer sign-off)* | Personal content wiped separately (`dsor_personal_content` / `case_record_personal_content`) without rewriting append-only history *(under `REM-01` counsel review, we will also confirm whether the accounting practice — as data controller — holds the statutory retention copy so Ledger Desk can delete anonymized metadata on written controller instruction if counsel prefers)* |

---

## 3. How to Request Deletion & What Proof You Receive

1. **Request:** A verified company `owner` sends a written deletion request (full company offboarding or single conversation) from their verified email or linked WhatsApp number.
2. **Immediate Revocation:** WhatsApp links, API keys, outbound webhooks, per-company connectors, SSO providers, and active sessions are revoked immediately.
3. **Verified Execution (Within `7` Business Days):** Ledger Desk executes `delete:company` (or `delete:conversation`), erasing personal content tables, deleting all active tenant rows across Neon, R2 prefixes, and Durable Objects, verifying `afterCount: 0`, and appending immutable **`erasure_records`** and **`deletion_lineage_records`**.
4. **Written Confirmation:** You receive your `erasureId`, `lineageId`, per-store verification counts, and the honest list of external boundaries below.

---

## 4. Honest Boundaries (Copies Outside Ledger Desk's Control)

Ledger Desk **never** claims it can delete copies stored outside our infrastructure:
- **WhatsApp / Meta Cloud API:** Message/media copies on WhatsApp servers and user handsets remain governed by Meta's platform terms after we unlink your number.
- **Claude / ChatGPT Chat History:** Conversations inside your own Anthropic or OpenAI account belong to your direct account with that host; we revoke OAuth access and purge our server-side `mcp_audit_logs` and drafts.
- **Cloudflare Platform Logs & Completed Workflow Metadata:** Platform stdout logs and completed Workflow metadata expire on Cloudflare's schedule (mitigated because our logs are strictly metadata-only with zero PII or PKR amounts).
- **Model-Provider Short-Term Safety Logs & Neon PITR Snapshots:** Paid-Tier model providers do not train on your data but may retain short-term abuse logs under their terms; Neon point-in-time recovery backups age out naturally on Neon's retention window.
