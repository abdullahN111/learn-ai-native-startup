# Internal Operations Workers & Role Contracts — Ledger Desk (`venture/product/docs/internal-workers.md`)

**Step:** Step 46 — The Company Runs on Workers  
**Author / Policy Owner:** Founder (`2026-12-31`, `Who Decided: Me` in [`../../docs/decision-log.md`](../../docs/decision-log.md))  
**Governing References:** [`../../docs/operations/bottleneck-map.md`](../../docs/operations/bottleneck-map.md) · [`../../docs/operations/bug-triage.md`](../../docs/operations/bug-triage.md) · [`../../docs/contract-of-success.md`](../../docs/contract-of-success.md) · [`../../docs/review-contract.md`](../../docs/review-contract.md) · [`platform-policy.md`](platform-policy.md) · [`stores.md`](stores.md)  
**Execution & Privacy Rail:** Local `wrangler dev` + Neon `dev` branch (`$0.00`, zero live LLM calls while deploy freeze is active). Roles and anonymized account slugs only — zero real names, emails, phones, or customer data.

---

## 1. Internal Tenant Registration & Cross-Tenant Isolation Wall

Ledger Desk runs its own operations as an **internal tenant** on its own platform — with **no privileged cross-tenant bypass**:

- **Internal Tenant ID:** **`org_ledger_desk_internal`** (`companies.tenant_kind = 'internal'`, `adapter_kind = 'native-neon'`, added via additive Neon migration `018_step46_internal_workers.sql`).
- **Control-Plane Durable Object:** `company:org_ledger_desk_internal:platform` (`PlatformControlDO`), isolated identically to every customer `company:<orgId>:platform` DO.
- **Database Wall:** Every query runs under `SET LOCAL ROLE ledger_desk_app` (`NOBYPASSRLS`) with `ENABLE` + `FORCE ROW LEVEL SECURITY` bound strictly to `current_setting('app.current_org_id', true) = 'org_ledger_desk_internal'`.
- **Strict Read Boundary (Zero Raw Customer Data):**
  - Internal workers **MAY read ONLY**:
    1. Ledger Desk's own internal tenant tables (`internal_renewal_accounts`, `internal_worker_runs`, `internal_worker_escalations`, and `org_ledger_desk_internal`'s own `PlatformControlDO` state).
    2. Public, `ksor build`-admitted KSoR rules (`knowledge_passages`, `status = 'stable'`, `audience = 'public'`, Rules 01–20) and public product/scope documentation.
    3. Sanitized, zero-PII contract-scoped metadata explicitly recorded in `org_ledger_desk_internal` (anonymized `account_ref` such as `ACCT-SYNTH-01`, SLA metrics, renewal window dates, and close status flags).
  - Internal workers **MAY NEVER read**:
    - Any customer tenant's `ledger_entries`, `close_periods`, `dsor_audit_decisions`, `dsor_intents`, `dsor_personal_content`, `matters`, `case_records`, `case_record_personal_content`, `documents`, `passages`, `experience`, `memory`, `external_adapter_tokens`, or R2 receipt objects (`org:<customerOrgId>:*`).
    - Any foreign `org_id` row (blocked at both application validation and Postgres Forced RLS).
- **Global Autonomous-Worker Hard Veto Preserved:** Neither internal worker may ever hold or invoke `approve_or_reject_close` or `submit_close_approval` (enforced in TypeScript registry **and** Postgres `worker_definitions` `CHECK` constraint).

---

## 2. Named Escalation Roles, Signed Links & Fail-Closed SLAs

Every escalation routes through our existing Web Crypto HMAC-SHA256 approval mechanism ([`../src/approvals/signed-links.ts`](../src/approvals/signed-links.ts)) and persists in Forced-RLS `internal_worker_escalations` (`org_id = 'org_ledger_desk_internal'`).

| Target Role (No PII) | Escalation Scope | Maximum SLA | Token Expiry, Re-Issue & Fail-Closed Behavior |
| --- | --- | :-: | --- |
| **`ops_backup_delegate`** *(or `trusted_helper`; `0` assigned today — prerequisite before real week away)* | Routine support escalations outside docs/KSoR, non-accounting `Sev-1` operational follow-ups, billing/refund requests, pricing concessions, churn/non-renewal risks, and reviewing `pendingSendDrafts` surfaced on `GET /api/v1/admin/internal-ops/escalations`. | **`< 24 hours`** (`1,440` min) | Signed HMAC-SHA256 token bound to `(escalationId, orgId: 'org_ledger_desk_internal', targetRole: 'ops_backup_delegate', expiresAtMs)`. Wrong role or tampered signature → **`403`**. Expired SLA → **`409 ESCALATION_SLA_EXPIRED`**, auto-marked `sla_breached` (alerted in Monday Weekly Brief), reopenable explicitly via `POST /api/v1/admin/internal-ops/escalations/:id/reissue`. Zero unapproved action executes. |
| **`acca_domain_reviewer`** *(`human:expert`)* | **Urgent Tier (`< 4h`):** `Sev-1` KSoR / close-blocking accuracy alerts (Backup ACCA #2 mandatory before Shop #3).<br>**Batched Tier (`48h`):** Non-emergency `accounting_advice` questions and `CONTRACT_OF_SUCCESS_SLA_BREACH` renewal reviews (matching Wednesday batched cadence). | **`< 4 hours`** (`240` min, urgent `Sev-1`) · **`48 hours`** (`2,880` min, batched non-emergency) | Signed HMAC-SHA256 token bound to `targetRole: 'acca_domain_reviewer'`. Fails closed on tampering, role mismatch, or expiry (`sla_breached` → Monday Weekly Brief `INTERNAL_ESCALATION_SLA_BREACHED` alert + explicit `/reissue` path); affected close pack stays held (`Needs Revision`), never released unapproved. |
| **`founder_emergency_only`** | `Sev-0` stop-the-line emergencies ONLY (cross-tenant leak, auth/RLS bypass, secret/PII exposure, unapproved Close Pack release, or emergency security halt on a renewing account). | **`< 30 min` waking PKT (`08:00`–`21:59`) / `< 4 hours` overnight (`22:00`–`07:59`)** *(auto-detected from UTC+5 clock via `isOvernightInPkt()`)* | Signed HMAC-SHA256 token bound to `targetRole: 'founder_emergency_only'`. Automated `< 1 sec` containment rails already hold; fails closed on expiry/mismatch (`sla_breached` → Monday Weekly Brief alert + `/reissue`). |

---

## 3. Worker #1 — Support Triage Worker (`internal-support-triage`)

| Field | Contract Specification (Enforced in Code) |
| --- | --- |
| **Worker Key & Version** | `internal-support-triage` (`v1`, definition ID `wdef_internal_support_triage_v1`) |
| **Tenant & Activity** | `org_ledger_desk_internal` · `defaultActivity: 'internal_support_triage'` |
| **Instructions Ref** | `docs:internal-workers#support-triage@v1` |
| **Job** | Handle routine customer/internal support questions from admitted KSoR rules and product docs, classify incoming bug/issue reports via deterministic `triageBugReport()`, and escalate every out-of-contract, high-severity, billing, or unapproved-accounting case to the named role within SLA. |
| **Allowed Tools (Exact Allowlist)** | `search_admitted_ksor_docs`, `read_internal_status_summary`, `triage_bug_report`, `draft_support_reply`, `create_internal_escalation` |
| **Allowed Workflows** | `[]` *(none)* |
| **Allowed Data Classes** | `['public']` *(strictly rejects `customer-financial` and `personal` in code — `403 DATA_CLASS_DENIED`)* |
| **Token Budget** | `6,000` tokens *(deterministic `$0.00` rule/doc triage locally; Paid-Tier AI Gateway only when live LLM freeze lifts)* |
| **May Do Alone (Autonomous)** | 1. Answer routine product, scope, pricing-tier, and admitted KSoR Rules 01–20 questions with exact doc/rule citations.<br>2. Return anonymized internal service/close-pipeline status summaries for `org_ledger_desk_internal`.<br>3. Run deterministic `triageBugReport()` on `Sev-2` and `Sev-3` bug reports and log them to the weekly sprint backlog.<br>4. Replay safely by `idempotencyKey` (`duplicate: true`, zero duplicate tickets or escalations). |
| **Must Escalate (Never Handle Alone)** | 1. **`Sev-0` reports** (cross-tenant leak, auth/RLS bypass, secret/PII exposure, unapproved Close Pack release) → **`founder_emergency_only`** (`< 30 min` waking PKT / `< 4 hr` overnight, auto-detected via `isOvernightInPkt()`) + recommend global stop switch.<br>2. **`Sev-1` reports with KSoR/accounting accuracy impact** → **`acca_domain_reviewer`** (`< 4 hr`, urgent tier); **unapproved accounting/tax/FBR/SKU-COGS advice requests** → **`acca_domain_reviewer`** (`48 hr`, batched cadence tier).<br>3. **`Sev-1` non-accounting operational issues**, **billing disputes, refunds, fee waivers**, or **ambiguous/out-of-docs questions** → **`ops_backup_delegate`** (`< 24 hr`). |
| **Hard Refusals (Always Blocked `403` in Code)** | Invoking `approve_or_reject_close`, `submit_close_approval`, `read_customer_ledger`, `issue_refund`, `modify_customer_books`, `send_unapproved_external_message`, requesting `customer-financial` or `personal` data class, reading any foreign `org_id`, or accepting PII (email/phone/CNIC) in ticket payloads (`400`). |

---

## 4. Worker #2 — Renewal & Contract-of-Success Tracking Worker (`internal-renewal-tracker`)

| Field | Contract Specification (Enforced in Code) |
| --- | --- |
| **Worker Key & Version** | `internal-renewal-tracker` (`v1`, definition ID `wdef_internal_renewal_tracker_v1`) |
| **Tenant & Activity** | `org_ledger_desk_internal` · `defaultActivity: 'internal_renewal_tracking'` |
| **Instructions Ref** | `docs:internal-workers#renewal-tracker@v1` |
| **Job** | Monitor `org_ledger_desk_internal`'s sanitized renewal registry for upcoming 30-day renewals and pilot Month-1 → Month-2 transitions, evaluate each account against [`contract-of-success.md`](../../docs/contract-of-success.md) thresholds, draft replay-safe renewal reminders and Contract-of-Success review packs, and escalate pricing concessions, SLA breaches, or churn risks. |
| **Allowed Tools (Exact Allowlist)** | `list_internal_renewal_accounts`, `evaluate_contract_of_success`, `draft_renewal_reminder`, `draft_contract_review_pack`, `create_internal_escalation` |
| **Allowed Workflows** | `[]` *(none)* |
| **Allowed Data Classes** | `['public']` *(strictly rejects `customer-financial` and `personal` in code — `403 DATA_CLASS_DENIED`)* |
| **Token Budget** | `6,000` tokens *(deterministic `$0.00` evaluation locally)* |
| **May Do Alone (Autonomous)** | 1. Scan `org_ledger_desk_internal`'s sanitized renewal accounts due within **`<= 30` days** or inside the **7-day Month-1 → Month-2 pilot decision window**.<br>2. Evaluate Contract-of-Success criteria deterministically: on-time close delivered, `< 10` clarifying questions, ACCA review `<= 35 min`, founder prep `<= 45 min`.<br>3. Generate replay-safe **draft-only** renewal reminders (`deliveryMode: 'draft_only'`, never auto-sent) and structured Contract-of-Success review packs.<br>4. Deduplicate repeated runs per `(org_id, worker_key, idempotency_key)` (`duplicate: true`). |
| **Must Escalate (Never Handle Alone)** | 1. **Pricing concessions, discounts below `PKR 3,500` / `PKR 5,000+` floors, or custom contract terms** → **`ops_backup_delegate`** (`< 24 hr`).<br>2. **Churn risk, cancellation notice, payment non-clearance past 7-day window** → **`ops_backup_delegate`** (`< 24 hr`); compliant `draft_only` reminders surface in **`pendingSendDrafts`** on `GET /api/v1/admin/internal-ops/escalations` (`< 24 hr` review queue).<br>3. **Contract-of-Success accounting/quality SLA breach** (missed close SLA, `>= 10` owner questions, ACCA review `> 35 min`, or pack accuracy dispute) → **`acca_domain_reviewer`** (`48 hr` batched review window; pack held fail-closed until signed).<br>4. **Emergency security/isolation halt affecting a renewing account** → **`founder_emergency_only`** (`< 30 min` waking PKT / `< 4 hr` overnight, auto-detected). |
| **Hard Refusals (Always Blocked `403` in Code)** | Invoking `approve_or_reject_close`, `submit_close_approval`, `read_customer_ledger`, `change_pricing_tier`, `issue_refund`, `send_external_renewal_message`, requesting `customer-financial` or `personal` data class, reading any foreign `org_id`, or accepting PII in renewal payloads (`400`). |

---

## 5. Planned Control-Plane API, Storage & Migration `018` Surface (Phase 2)

1. **Additive Neon Migration (`018_step46_internal_workers.sql`, Phase 2 — NOT yet created/run in Phase 1):**
   - Extends `companies` with `tenant_kind TEXT NOT NULL DEFAULT 'customer' CHECK (tenant_kind IN ('customer', 'internal'))` and idempotently registers `org_ledger_desk_internal` (`tenant_kind = 'internal'`).
   - Extends `worker_definitions.default_activity`, `platform_assignments.activity`, and `routing_events.activity` CHECK constraints to allow `'internal_support_triage'` and `'internal_renewal_tracking'`, and seeds `wdef_internal_support_triage_v1` and `wdef_internal_renewal_tracker_v1` (preserving the DB `approve_or_reject_close` veto).
   - Creates Forced-RLS tables under `ledger_desk_app` (`NOBYPASSRLS`) with zero-PII `CHECK` constraints: `internal_renewal_accounts`, `internal_worker_runs` (`UNIQUE (org_id, worker_key, idempotency_key)`), and `internal_worker_escalations`.
   - Wired into [`stores.md`](stores.md), `scripts/delete-company.ts`, and `PlatformControlDO /internal/purge-org`.
2. **Worker Endpoints (Admin-Authenticated via constant-time `x-platform-admin-secret`, strictly targeting `org_ledger_desk_internal`):**
   - `POST /api/v1/admin/internal-ops/bootstrap` — registers `org_ledger_desk_internal` and seeds both internal worker definitions idempotently.
   - `GET /api/v1/admin/internal-ops/workers` — lists internal worker definitions and role-contract metadata for `org_ledger_desk_internal`.
   - `POST /api/v1/admin/internal-ops/support-triage` — runs `internal-support-triage` (enforces role contract, idempotency, zero-PII check, signed-link escalation).
   - `POST /api/v1/admin/internal-ops/renewal-tracker` — runs `internal-renewal-tracker` (sanitized account tracking, Contract-of-Success evaluation, draft reminder/review pack, signed-link escalation).
   - `GET /api/v1/admin/internal-ops/escalations` — lists `org_ledger_desk_internal` escalations, live SLA status, AND **`pendingSendDrafts`** (compliant `draft_only` renewal reminders awaiting `ops_backup_delegate` review within `< 24h`).
   - `POST /api/v1/admin/internal-ops/escalations/:escalationId/resolve` — verifies signed HMAC-SHA256 approval token (`targetRole`, `org_ledger_desk_internal`, unexpired SLA), failing closed (`403` / `409`).
   - `POST /api/v1/admin/internal-ops/escalations/:escalationId/reissue` — reopens a legitimately expired `sla_breached` escalation with a fresh signed token + TTL (refusing `pending`, `approved`, or `rejected` escalations `409`).
   - `POST /api/v1/admin/internal-ops/week-away-rehearsal` — executes the deterministic `$0.00` 5-working-day synthetic week-away rehearsal (`Day 1`–`Day 5`) through both workers and returns the anonymized event/stall/escalation log for [`../../docs/operations/week-away.md`](../../docs/operations/week-away.md).
3. **Testing Targets (Failing-First in Phase 1, Green in Phase 2):**
   - Contract & Neon Forced-RLS suite: `venture/product/test/contract/step46-internal-workers.contract.test.ts` (`INTW-CONTRACT-01..07`).
   - Cloudflare Workers runtime suite: `venture/product/test/operations/internal-workers.workers.test.ts` (`INTW-WORKER-01..06`).
