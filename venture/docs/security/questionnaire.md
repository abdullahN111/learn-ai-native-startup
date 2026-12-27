# Standard B2B Security Questionnaire Answers — Ledger Desk (`venture/docs/security/questionnaire.md`)

**Baseline:** 28-question SIG-Lite / CAIQ-Lite-style B2B security questionnaire (covering Governance, Access Control, Tenant Isolation, Encryption, AI & Privacy Filter, Audit Logging, Data Retention & Deletion, Change Management, Availability & Incident Response, and Subprocessors).  
**Last Updated:** `2026-12-27`  
**Release Rule:** Updated before every production release per [`venture/product/docs/deploy.md`](../../product/docs/deploy.md).

> **Honesty Rule:** Every **"Yes"** answer below points to verifiable code, automated tests, or policy documents in this repository. Every control we cannot yet support (or that remains deferred under our `$0.00` pre-launch deploy freeze) is explicitly marked **`GAP`** or **`PARTIAL (GAP)`**—never as done.

---

## Domain 1: Governance, Certifications & Legal Readiness

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q1** | Are you currently SOC 2 Type I/II, ISO 27001, or HIPAA certified? | **`GAP`** | **No.** Ledger Desk is not certified under SOC 2, ISO 27001, or HIPAA. We have completed an internal preparation mapping against AICPA SOC 2 Trust Services Criteria (Security, Confidentiality, Availability) with an explicit gap remediation plan in [`venture/docs/security/framework-review.md`](framework-review.md), and will not claim certification until an independent CPA firm completes a formal audit. |
| **Q2** | Have you conducted a threat model and adversarial security review? | **`PARTIAL (GAP)`** | **Partly.** We completed an internal 8-door threat model, 5-area code audit (17 fixes implemented & tested), independent second-AI security review, and `14/14` local Promptfoo red-team suite in [`venture/docs/security-review.md`](../security-review.md). **Gap:** External human security review (`security-review.md` §4 / Gate G2) and live-LLM staging red-team rerun remain pending before real customer onboarding. |
| **Q3** | Do you have a published security page, privacy notice, and Data Processing Agreements (DPAs)? | **`PARTIAL (GAP)`** | **Partly.** Customer security page ([`security-page.md`](security-page.md)), subprocessor list ([`subprocessors.md`](subprocessors.md)), and plain-English draft Privacy Notice ([`privacy-notice.md`](../privacy-notice.md)) are maintained in Git. **Gap:** Lawyer review of `privacy-notice.md`/`pilot-terms.md` (Gate G3) and execution of vendor/customer DPAs (`REM-01`) remain pending before accepting paid/real customer data. |

---

## Domain 2: Identity, Access Control & Monthly Access Reviews

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q4** | How do users authenticate, and how are passwords stored? | **Yes** | Users authenticate via Better Auth + `organization()` (`src/auth/index.ts`, `src/auth/auth-door-do.ts`) with OAuth 2.1 + PKCE for MCP clients (`src/mcp/server.ts`). Passwords are hashed using 100,000-iteration Web Crypto PBKDF2-SHA256 (`src/auth/index.ts:102-158`). |
| **Q5** | Do you enforce Multi-Factor Authentication (MFA) for customer accounts? | **`GAP`** | **No (Gap — `REM-04`, promoted to hard pre-Client-#1 gate).** TOTP/passkey MFA is not yet enabled in Better Auth for shop `owner` or `reviewer` accounts. Promoted during Step 33 procurement rehearsal to a **mandatory pre-Client-#1 gate** (before any real client books enter production). |
| **Q6** | Do you enforce Role-Based Access Control (RBAC) and segregation of duties? | **Yes** | Yes. A single code-enforced role table ([`src/auth/roles.ts:36-62`](../../product/src/auth/roles.ts)) enforces `owner`, `reviewer`, and strictly read-only `viewer` across REST, WhatsApp, Workflows, and MCP (deny-by-default). `owner` cannot approve closes or assign unverified accounts as `reviewer` (`SEC-02` platform-verified ACCA allowlist in `005_step24_security_hardening.sql` & `src/auth/auth-door-do.ts`). `viewer` cannot read `cash_wages`, `staff_advances`, or `owner_drawing_personal` (`SEC-08`/`SEC-09`). Verified by `test/security/security-review.workers.test.ts`. |
| **Q7** | How quickly does access revocation take effect when an employee leaves or loses a phone? | **Yes** | Immediately. Every HTTP, MCP, and WhatsApp request re-checks live organization membership in the database (`src/auth/tenant.ts`, `src/auth/auth-door-do.ts`, `src/workflows/monthly-close.ts`). Lost or SIM-swapped WhatsApp phones can be unlinked immediately via `POST /api/v1/channels/whatsapp/unlink` (`SEC-07`), and scoped API keys revoke immediately (`src/api/api-keys.ts`). |
| **Q8** | Do you conduct regular access reviews per customer company? | **`PARTIAL (GAP)`** | **Implemented and tested locally; live multi-tenant Cron enumeration and email/WhatsApp dispatch are mandatory pre-Client-#1 gates.** Migration `012_step33_security_compliance.sql` (`access_reviews`) and `GET`/`POST /api/v1/security/access-reviews` generate a monthly per-company snapshot of organization members & roles, masked WhatsApp links (`***1234`), active API key prefixes, and active per-company connectors for the `owner` to confirm, flagging unconfirmed reviews older than **14 days** as `overdue` (verified by `COMP-REVIEW-02`, `COMP-NEON-02`, `XTEN-COMP-02`). **Gaps (`REM-02` & `REM-06`, mandatory pre-Client-#1):** Cron `scheduled()` still iterates synthetic org IDs (`SEC-15`) and notifications queue to `EVENTS_QUEUE` only—live DB-backed active-org enumeration and live outbound email/WhatsApp delivery must close before Client #1 enters production. |
| **Q9** | How are API keys and webhook/connector secrets generated and stored? | **Yes** | Company API keys (`src/api/api-keys.ts`) and per-company connector credentials (`009_step30_tenant_walls_and_deletion.sql`, `src/connectors/index.ts`) are generated with Web Crypto randomness, shown once at creation, and stored in Neon strictly as SHA-256 hex digests (DB `CHECK` rejects plaintext prefixes). API keys cannot mint `close:approve`. |

---

## Domain 3: Multi-Tenant Isolation & Data Segregation

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q10** | How do you guarantee one company cannot access another company's books or files? | **Yes** | Four independent tenant walls: (1) Postgres `ENABLE` + `FORCE ROW LEVEL SECURITY` (`NOBYPASSRLS` role `ledger_desk_app`) bound to transaction-local `app.current_org_id` across all tenant tables (`001`–`012`); (2) per-company Cloudflare Durable Objects (`company:<orgId>:*`); (3) R2 prefix validation (`assertR2KeyBelongsToOrg` in `src/connectors/index.ts`); (4) Zod `.strict()` schemas rejecting any client-supplied `orgId` plus `detectCrossTenantSpoof()` across all inputs. |
| **Q11** | Do you run automated cross-tenant isolation tests on every release? | **Yes** | Yes. Blocking CI suites in [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml) run `test/tenant/cross-tenant.workers.test.ts`, `test/cross-tenant/` (`step30`, `step31`, `step32`, `step33`), and `--project contract` against live Postgres 16 + `pgvector` on every PR and push to `main`. |
| **Q12** | Are search embeddings and knowledge retrieval isolated per tenant? | **Yes** | Yes. Shop policies & embeddings live in tenant-scoped `documents` and `passages` (`011_step32_search_by_meaning.sql`, Forced RLS). Shared accounting rules live in strictly read-only `knowledge_passages` (`GRANT SELECT` only for `ledger_desk_app`; drafts rejected via `venture/ksor/build.lock.json`). Verified with `0` cross-tenant leaks in `SRCH-NEON-01..03`, `XTEN-SRCH-01`, and `SRCH-EVAL-CI` (`23/23`). |

---

## Domain 4: Encryption & Secret Management

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q13** | Is customer data encrypted in transit and at rest? | **Yes** *(CMEK gap)* | Yes for standard TLS & provider-managed encryption at rest: strict TLS (`ssl: true`, `src/dsor/pg-ssl.ts`) to Neon, HTTPS/TLS on Cloudflare Workers/R2/Hyperdrive and customer webhooks (`008` `CHECK (url ~ '^https://')`), and AES-256 encryption at rest via Neon and Cloudflare. **Gap:** Customer-managed encryption keys (CMEK) are not offered. |
| **Q14** | How are application signing keys and secrets managed? | **Yes** | Fail-closed secret loading (`src/security/secrets.ts:68-100`) enforces minimum lengths (32 chars signing/auth/admin, 16 chars WhatsApp verify) and rejects missing/whitespace secrets with safe `HTTP 500`. Local secrets live only in git-ignored `.dev.vars`; deployed secrets use `wrangler secret put` (`deploy.md` §4). Zero test-only bypass flags are permitted in `wrangler.jsonc`. Verified by `SEC-14`. |

---

## Domain 5: AI Models, Prompt Injection & Measured Privacy Filter

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q15** | Are customer books or prompts used to train third-party AI models? | **Yes (Protected)** *(pre-launch billing gate)* | **No — never.** Our policy and router (`src/router/index.ts`, `venture/docs/privacy-notice.md` §3) strictly forbid Free-Tier AI keys on real customer data and restrict real customer traffic to Paid-Tier Commercial APIs (`Used to improve our products: No`), with open-weight Workers AI LLMs locked to `public` data only (`FLOW-02: refuse`). **Pending gate (`REM-01`):** Paid-Tier billing activation is held under the `$0.00` freeze until pilot launch. |
| **Q16** | Do you filter or redact personal data before sending text to AI models or search indexes? | **Yes (Measured Control)** | Yes, via a **measured defense-in-depth control** (never claimed as anonymization). Our self-hosted `openai/privacy-filter` (`q4` ONNX, Apache 2.0) + deterministic Pakistani/regional rules runs on our own infrastructure (`src/privacy/`, [`privacy-filter-eval.md`](../../product/docs/privacy-filter-eval.md)): Hybrid `precise` achieves **`90.7%` precision / `85.0%` recall (`F1 87.8%`)** with `0/18` business-name FPs and `100%` recall on CNICs/IBANs/emails; Hybrid `broad` (`FLOW-13` search index) fails closed (`refuse_indexing`) if the filter is down. **Honest measured gaps:** missed `11/18` ALL-CAPS bank-line names and `9/12` Urdu/Arabic script names (tracked in `REM-03`; staging Cloudflare Container `standard-1` deploy pending freeze lift). |
| **Q17** | How do you defend against prompt injection hidden in supplier invoices, receipts, or WhatsApp messages? | **Yes** | Every document-reading door validates MIME/5 MB/magic bytes/active content (blocking HTML/SVG/scripts), scans for prompt injection (`src/security/input-guards.ts`), wraps customer text in untrusted data envelopes (`createUntrustedEnvelope`), and strips client-supplied `orgId` / cross-tenant instructions (`detectCrossTenantSpoof`, `XTEN-02`). All ledger writes pass through deterministic DSoR authority & KSoR rules—the model can never self-approve a close or move money. Verified by `SEC-12`, `XTEN-02`, and `RT-01..RT-04`. |
| **Q18** | Can AI Gateway or caches store or leak one customer's model responses to another? | **Yes (Protected)** | No. All non-public AI Gateway requests (`src/router/index.ts`) attach tenant-scoped `cf-aig-metadata` (`orgId`, `correlationId`) and `cf-aig-skip-cache: true` (`XTEN-04`), and AI Gateway prompt/completion payload logging is disabled (`0` days retention in `RETENTION_POLICY_BY_CLASS`). |

---

## Domain 6: Audit Logging & Security Monitoring

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q19** | Do you maintain an immutable audit log of both financial actions and security/access events? | **Yes** | Yes, with **zero duplication**: (1) actions on customer books are audited append-only by the DSoR governed door (`dsor_audit_decisions`, `DSOR-AUDIT-08`); (2) sign-ins, member invites/removals, role changes, approval decisions, data exports, deletions, admin actions, access-review confirmations, and retention purges are recorded append-only in `security_audit_logs` (`012_step33_security_compliance.sql`, `SEC-AUDIT-APPEND-01` `BEFORE UPDATE/DELETE` triggers, zero-PII DB `CHECK`, 6-year retention). |
| **Q20** | Can a customer company's owner inspect their own audit logs without seeing other companies' logs? | **Yes** | Yes. `GET /api/v1/security/audit-log` is strictly `owner`-only (`403` for `reviewer` and `viewer`), returns `securityEvents` side by side with `dsorDecisions` from `dsor_audit_decisions` strictly for the verified company under Forced RLS, and rejects spoofed `orgId` params (`403`). Verified by `COMP-AUDIT-01`, `COMP-NEON-02`, and `XTEN-COMP-01`. |
| **Q21** | Do operational logs contain customer PII or financial amounts? | **Yes (Protected)** | No. Structured logs (`src/usage/correlation.ts`), `EVENTS_QUEUE` messages, `mcp_audit_logs`, `usage`, `routing_events`, and `security_audit_logs.summary` are strictly metadata-only (correlation IDs, roles, actions, outcomes, durations — zero emails, phones, CNICs, receipt notes, or PKR amounts), enforced by DB `CHECK` constraints and canary tests (`test/privacy/`). |
| **Q22** | Do you run continuous SIEM alerting and real-time intrusion detection? | **`GAP`** | **No (Gap — `REM-05`).** Live SIEM/alerting and external uptime monitoring are not yet deployed; scheduled for Step 35 (Production Ready). |

---

## Domain 7: Data Retention & Verified Deletion

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q23** | Do you have a documented and code-enforced data retention policy per data class? | **Yes** | Yes. Enforced in code (`RETENTION_POLICY_BY_CLASS` in `src/security/compliance.ts`) and documented in [`deletion.md`](../../product/docs/deletion.md): `14d` privacy placeholders & review drafts; `1d` expired WhatsApp link codes; `30d` WhatsApp dedup IDs; `90d` operational/MCP/routing/usage logs & cancelled-company grace period; `0d` AI Gateway prompt logs (disabled); `6 years` anonymized append-only statutory/audit records (draft Pakistan ITO 2001 s.174 baseline pending ACCA/lawyer sign-off). |
| **Q24** | Is expired data deleted automatically by a scheduled job, with tests? | **`PARTIAL (GAP)`** | **Implemented and tested locally; live multi-tenant Cron enumeration is a mandatory pre-Client-#1 gate.** `NeonComplianceStore.runScheduledRetentionForOrg`, `POST /internal/admin/retention/run`, and Worker Cron `scheduled()` purge expired rows per data class while preserving unexpired data and 6-year statutory append-only records, appending immutable `retention_runs` + `retention_purge` audit proofs (verified by `COMP-RETENTION-03` and `COMP-NEON-03`). **Gap (`REM-02`, mandatory pre-Client-#1):** `scheduled()` in `src/index.ts` still loops hardcoded synthetic org IDs (`SEC-15`) and must query active Neon companies before Client #1 enters production. |
| **Q25** | Can a departing customer obtain verified deletion across all stores? | **Yes** | Yes. `scripts/delete-company.ts` and `scripts/delete-conversation.ts` delete active company data across Neon (27+ tables), R2 prefixes, and Durable Objects, erase personal content from `case_record_personal_content` & `dsor_personal_content` without rewriting append-only history, verify `afterCount: 0`, and emit immutable `erasure_records` + `deletion_lineage_records` stating honest external boundaries (WhatsApp/Meta, customer's Claude/ChatGPT chat, Cloudflare stdout logs, provider safety logs). Verified by `delete:company -- --synthetic-dry-run` and `XTEN-06`. |

---

## Domain 8: Change Management, Availability, Incident Response & Subprocessors

| # | Question | Status | Answer & Repo Evidence |
| :---: | --- | :---: | --- |
| **Q26** | How are code changes, dependencies, and security docs reviewed before release? | **Yes** | Protected `main` enforces GitHub Ruleset `Protect main — Ledger Desk CI` (`Active`), requiring green CI ([`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml): strict `typecheck`, migrations `001`–`012`, contract RLS, Workers, cross-tenant, privacy, search, security, MCP eval, and `npm audit --omit=dev` with `0` prod vulnerabilities). [`deploy.md`](../../product/docs/deploy.md) requires staging-first deploys and checking `security-page.md`, `subprocessors.md`, and `questionnaire.md` before every release. |
| **Q27** | Do you have a tested Incident Response Plan and tested database backup-restore procedure? | **`GAP`** | **No (Gap — `REM-05`).** While emergency stop switches (`POST /api/v1/coordinator/stop`, `GlobalCoordinatorDO`), instant Worker rollback (`npx wrangler rollback`), and Neon point-in-time recovery exist in design, a formal written Incident Response Plan (with breach-notification SLA) and a timed Neon backup-restore drill have not yet been executed. Scheduled for Step 35 (Production Ready). |
| **Q28** | Do you maintain an up-to-date list of all subprocessors including AI model providers? | **Yes** | Yes. [`venture/docs/security/subprocessors.md`](subprocessors.md) lists Cloudflare (incl. Workers AI & Container host), Neon, Google Gemini Paid Tier, Anthropic (configured optional), Meta WhatsApp Cloud API, and planned Stripe (Step 37), with data seen, terms, and official trust links—and explicitly distinguishes Claude/ChatGPT as customer-chosen AI hosts and OpenAI Privacy Filter as self-hosted Apache 2.0 weights. |
