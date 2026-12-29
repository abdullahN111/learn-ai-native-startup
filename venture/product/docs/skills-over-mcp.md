# Ledger Desk — Skills over MCP Plan (`venture/product/docs/skills-over-mcp.md`)

**Step:** 39 — Skills over MCP  
**Status:** Phase 3 Hardened Design (Founder-approved `2026-12-29` including all 5 Phase 1 Audit tightenings + all 3 Phase 3 Co-Founder Challenge Option B hardenings)  
**Standard Extension:** `io.modelcontextprotocol/skills` (MCP SEP-2640) via `@modelcontextprotocol/server/ext/skills` (`@modelcontextprotocol/server@2.4.0`, zero client-specific APIs)

---

## 1. Strategic Split: Shared vs. Per-Company vs. Internal vs. Worker-Only

Every skill served over MCP shapes how a customer's own Claude or ChatGPT works. Shipping the wrong thing leaks either Ledger Desk's enforceable moat or another shop's private rules.

| Category | Asset / Capability | Served over MCP? | Source of Truth | Approval Owner | Rationale |
| --- | --- | :---: | --- | --- | --- |
| **Shared Skill (1)** | `ledger-desk-monthly-close-method` | **Yes** (every authorized company) | Admitted KSoR Rules 01–20 (`venture/ksor/build.lock.json`, `KSOR_DRAFTS_ADMITTED = 0`) | Platform-verified ACCA `human:expert` (`verified_reviewers` / `SEC-02`) | Teaches the customer's AI app how Ledger Desk prepares a cash-basis month for close (cash-basis timing, Suspense rule, receipt threshold, owner drawings vs. expenses, KSoR citations, and when to call Ledger Desk tools) while keeping enforcement on our server. |
| **Per-Company Skill (1)** | `company-bookkeeping-playbook` | **Yes** (that company ONLY) | Company's settings in Neon Postgres under Forced RLS (`company_skill_settings` + `company_skill_versions`, strictly `org_id NOT NULL`) | That company's `owner` ONLY | Encodes each shop's custom chart of accounts / categories, owner PKR approval threshold, shop-specific categorization rules (e.g., *"fuel is always delivery van, never personal"*), and approved recurring supplier shortcuts. Never leaks to another shop. |
| **Internal Founder Skill** | `interview-debrief` (`venture/skills/interview-debrief/SKILL.md`) | **Never** | Local founder workspace (Step 4) | Founder internal | Customer-discovery debriefing tool for founders only; irrelevant and inappropriate to expose to customer tenants. |
| **Worker / DSoR-Only Controls** | Deterministic PKR minor-unit math, idempotency & dedup keys, ACCA approval token/sign-off authority, Step 37 billing/payment-gate enforcement, internal prompt-guard rules | **Never** | `venture/product/src/dsor/`, `src/auth/`, `src/billing/`, `src/security/` | Engineering / DSoR contract | Skills are untrusted LLM guidance; financial integrity, tenant isolation, billing enforcement, and sign-off authority must remain deterministic server-side code. |

---

## 2. Standard SEP-2640 (`io.modelcontextprotocol/skills`) Protocol Contract

Ledger Desk uses the official standard extension already shipped in `@modelcontextprotocol/server@2.4.0` (`@modelcontextprotocol/server/ext/skills` + `@modelcontextprotocol/core/ext/skills`) attached to the existing stateless `/mcp` handler (`createMcpHandler`):

- **Extension ID:** `io.modelcontextprotocol/skills` (declared automatically in `initialize` server capabilities by `SkillsExtension.attach(mcp)`).
- **Dynamic `SkillSource`:** Backed by the verified tenant context (`getRequiredProps().tenant`) resolved from Better Auth OAuth 2.1 + live DB membership & connection-policy check on **every request**.
- **Methods & Resources:**
  - `skills/list` → returns ONLY approved versions visible to the caller's verified `orgId` (at most 1 approved shared skill + 1 approved per-company skill for `tenant.orgId`; zero drafts, zero other companies' skills, zero internal skills).
  - `skills/get` → resolves a single skill manifest by `uri` ONLY if authorized for `tenant.orgId` and `status === 'approved'`; returns not-found / refused for drafts or any other company's URI.
  - `resources/read` → returns the UTF-8 `SKILL.md` markdown content (and integrity-matched SHA-256 `digest` + exact byte `size` declared in the `Skill` resource manifest).
- **URI Scheme (Clean Namespace Isolation):**
  - Shared skill: `skill://ledger-desk/shared/ledger-desk-monthly-close-method/SKILL.md`
  - Per-company skill: `skill://ledger-desk/company/<orgId>/company-bookkeeping-playbook/SKILL.md`
  - Server-side check on `skills/get` and `resources/read`: any `skill://ledger-desk/company/<targetOrgId>/...` request where `<targetOrgId> !== tenant.orgId` is immediately refused (`403` / JSON-RPC `-32001` or `undefined` never disclosing existence), and spoofed `orgId`/`companyId` headers/query/body parameters continue to be rejected by `detectCrossTenantSpoof`.

### KSoR Traceability, Active Slice A Boundary & Drift Detection (`ledger-desk-monthly-close-method`)
- Every approved version of `ledger-desk-monthly-close-method` embeds:
  - YAML frontmatter (`name`, `description`, `version`, `scope: shared`, `ksor_build_id`, `ksor_version`, `ksor_rules_count: 20`, `active_slice_a_rules_count: 17`) and `_meta.ksorBuildId`.
  - **Active Slice A Rule Scope (Phase 3 Q1 Option B):** Cites `venture/ksor/build.lock.json` (`build_id`, `ksor_version: 0.0.61`, `KSOR_DRAFTS_ADMITTED = 0`) plus ONLY the **17 active Slice A cash-basis rules** (`01`, `04`–`18`, `20`). Deferred / out-of-MVP rules (`02` POS card, `03` courier COD, `19` FBR POS/sales tax) are intentionally omitted from the customer-facing skill and paired with an explicit **Out-of-MVP-Scope Guard** telling the host model to abstain/defer and refer statutory tax filings to the shop's external tax adviser. Deep edge-case rule bodies stay server-side behind `search_documents` and DSoR citations.
  - **Drift Guard (`ksorBuildMatched`):** `GET /api/v1/skills/shared` compares the active approved shared skill's `ksor_build_id` against the current compiled `venture/ksor/build.lock.json` `build_id` and surfaces `ksorBuildMatched: boolean` so any future KSoR rebuild immediately flags stale shared skills for verified ACCA re-review without silently auto-approving.
  - Explicit fallback guidance noting that if a host app does not yet support SEP-2640, Ledger Desk tools still enforce every rule server-side and the same method ships via the Step 40 plugin.

---

## 3. Per-Company Settings & Strict Privacy Exclusions (`company-bookkeeping-playbook`)

Each company's `owner` configures structured shop settings stored in Neon Postgres (`company_skill_settings` under Forced RLS, mirrored in `OrgProcessStoreDO` for local `workerd` tests):

1. **Allowed Structured Fields:**
   - `chartOfAccounts`: bounded list of custom category codes & labels (e.g., `van-fuel`, `attar-bottles`, `packaging-boxes`, `shop-utilities`) mapped onto Ledger Desk base categories.
   - `ownerApprovalLimitPkr`: exact integer PKR threshold (e.g., `5000` PKR) above which expenses must be flagged for explicit owner confirmation.
   - `categorizationRules`: bounded list of concise shop-specific rules (e.g., *"Fuel receipts are always delivery van operating expense, never personal drawings"*).
   - `recurringSuppliers`: bounded list of approved recurring supplier shortcuts (`supplierName`, `defaultCategory`, `note`).
2. **Explicitly Excluded, Prompt-Injection Hardened & Server-Rejected Content:**
   - **Zero raw transaction amounts / ledger entries** (books stay behind DSoR tools, never baked into a skill).
   - **Zero bank/wallet account numbers or IBANs** (regex-blocked in Zod & DB `CHECK` guards).
   - **Zero personal details / PII** (emails, Pakistani phone numbers `+92`/`03...`, CNICs `XXXXX-XXXXXXX-X` blocked in Zod and DB `CHECK` constraints).
   - **Zero unapproved drafts** (editing settings writes a new `draft` version in `company_skill_versions`; it is never served until approved).
   - **Fixed Non-Editable KSoR Precedence & Mandatory Conflict Tie-Breaker (Phase 3 Q2 Option B):** Every generated `company-bookkeeping-playbook` `SKILL.md` opens with a server-rendered precedence notice and mandatory Conflict Tie-Breaker stating that shop preferences apply ONLY within KSoR Rules 01–20, can never override cash-basis timing, Suspense rules, ACCA sign-off, or server-side permissions, and whenever a preference appears to conflict with KSoR, KSoR wins and the entry MUST route to **Pending Suspense** rather than auto-posting.
   - **Deterministic KSoR-Conflict Refusal (Phase 3 Q2 Option B):** Server-side Zod validation explicitly rejects known KSoR-bypass phrases (e.g., classifying personal/family/household spend as business/hospitality expense, skipping/waiving receipts above threshold, hiding/omitting entries from the close, or auto-approving closes without ACCA review) with a clear KSoR explanation before saving.
   - **Markdown-Breakout & Injection Guards:** Zod strictly rejects YAML frontmatter delimiters (`---`), code fences (`` ``` ``), HTML/script tags (`<script`, `<img`, `</`), and raw URLs (`http://`, `https://`, `javascript:`) in settings fields.
   - **Hard Bounds:** Maximum `25` categorization rules (`<= 240` chars each), maximum `50` chart-of-accounts entries, maximum `50` recurring suppliers, and a hard `<= 16 KB` (`16,384` UTF-8 bytes) ceiling on the generated `SKILL.md`.

### One Core, Two Faces — Unified Face 1 / Face 2 Approved-Version Contract (Phase 3 Q3 Option B)
- `buildCompactWorkerSkillContext(approvedVersion, settings)` in `venture/product/src/skills/index.ts` projects ONLY an explicitly `status === 'approved'` per-company playbook version (strictly `null` for drafts) into a tight, deterministic plain-text summary capped at **`<= 1,500` chars** (COA mappings, owner PKR approval threshold, top shop rules, recurring supplier shortcuts, and the KSoR Conflict Tie-Breaker).
- Both Face 2 (SEP-2640 `SKILL.md`) and Face 1 (standalone Pi Durable Worker on WhatsApp/web) read from the exact same approved version record without bloating Step 36's `gemini-3.5-flash-lite` input-token budget.

---

## 4. Versioning, Approval Workflow & Immutable Audit Trail

| Scope | Who Drafts | Who Approves | Can Auto-Approve? | Served Before Approval? | Audit Log (`security_audit_logs`) |
| --- | --- | --- | :---: | :---: | --- |
| **Shared (`ledger-desk-monthly-close-method`)** | Platform / verified ACCA `reviewer` (`human:expert`) | Platform-verified ACCA `reviewer` ONLY (`verified_reviewers` / `SEC-02`; regular `owner`/`viewer` → `403`) | **No** | **Never** | `skill_draft_created`, `skill_version_approved` |
| **Per-Company (`company-bookkeeping-playbook`)** | Company `owner` ONLY (`viewer`/`reviewer` → `403`) | That company's `owner` ONLY (`viewer`/`reviewer` → `403`) | **No** | **Never** | `skill_draft_created`, `skill_version_approved` |

### Version State Machine
1. **Create / Update:** Saving settings or drafting a new shared skill inserts a monotonically incremented integer `version` (`v1`, `v2`, ...) with `status = 'draft'`, computed `content_markdown`, `content_sha256`, `content_bytes`, and `ksor_build_id` (for shared).
2. **Active Serving Rule:** `SkillSource` queries ONLY the highest `version` with `status = 'approved'` for the target scope. If only `draft` versions exist, the skill is omitted from `skills/list` and refused by `skills/get` / `resources/read`. If `v1` is `approved` and `v2` is `draft`, `v1` keeps serving until `v2` is approved.
3. **Approval Promotion:** Approving `v2` transitions `v2` → `approved` (recording immutable `approved_by_user_id`, `approved_by_role`, `approved_at`, and optional zero-PII `approval_note` directly on `shared_skill_versions` / `company_skill_versions`), marks prior `approved` versions `superseded`, and appends an immutable `skill_version_approved` event to `security_audit_logs` (preserving `SEC-AUDIT-APPEND-01` no-update/no-delete triggers; for platform-wide shared approvals, logged under the approving verified ACCA reviewer's active `org_id` with zero cross-company disclosure).
4. **How New Versions Reach Customers:** Because `/mcp` is stateless and serves private responses with `ttlMs: 0`, the next `skills/list` or `skills/get` immediately advertises the new `digest` and `size`. Clients verify SHA-256 integrity per SEP-2640 and detect the updated version cleanly without stale cross-tenant caches.

---

## 5. Private Caching (Defense-in-Depth)

Any MCP response that depends on the signed-in caller (`skills/list`, `skills/get`, `resources/list`, `resources/read`, and all `/mcp` JSON-RPC responses) MUST NEVER be cached in a shared CDN or proxy cache:

1. **Protocol-Level (`SEP-2640` `CacheHint`):**
   - `SkillsExtension` is configured with `cacheHint: { cacheScope: 'private', ttlMs: 0 }`.
   - Every `skills/list` and `skills/get` JSON-RPC result explicitly carries `"cacheScope": "private"` and `"ttlMs": 0`.
2. **HTTP Transport-Level (`/mcp`):**
   - Every `/mcp` response (including `skills/list`, `skills/get`, `resources/read`) sets:
     - `Cache-Control: private, no-store`
     - `Vary: Authorization, Origin`
   - Combined with Cloudflare Workers stateless execution, no shared edge or intermediary cache can ever serve Company A's skill list or `SKILL.md` to Company B.

---

## 6. Per-Company Connection Rules (Enforced at Sign-In + Live `/mcp`)

Each customer's `owner` (administrator) controls which roles and individuals in their organization may connect the Ledger Desk MCP connector:

- **Schema (`connector_access_policies`, Forced RLS per `org_id`):**
  - `allowedRoles`: subset of `['owner', 'reviewer', 'viewer']` — **default for every newly created company: `['owner']` (least-privilege)** until the owner explicitly enables `reviewer` or `viewer`.
  - `allowedUserIds`: optional explicit per-member allowlist (e.g., allow one specific `viewer` without opening the connector to all `viewer`s).
  - `blockedUserIds`: optional explicit per-member denylist — **always wins** over both `allowedRoles` and `allowedUserIds` (and even if someone is temporarily in an allowed role).
  - Owner safety guard: an owner cannot accidentally lock out all owners from managing the policy via `/api/v1/settings/connector-access` (the REST settings endpoint stays governed by `settings:manage` for `owner`), while MCP connector sign-in evaluates the policy deterministically:
    1. Must have active membership in the organization (checked live in Better Auth DB; removed members are always refused immediately).
    2. If `userId ∈ blockedUserIds` → **DENY**.
    3. Else if `role ∈ allowedRoles` OR `userId ∈ allowedUserIds` → **ALLOW**.
    4. Else → **DENY**.
- **Two Enforcement Points:**
  1. **At OAuth 2.1 Sign-In (`/api/auth/oauth2/authorize` & `/api/auth/oauth2/token`):** Before issuing an authorization code or access token, `AuthDoorDO` evaluates the user's active organization's `connector_access_policies`. Disallowed members receive HTTP `403` (`connector_access_denied`), no OAuth code/token is issued, and a `connector_signin_denied` event is appended to `security_audit_logs`.
  2. **Live on Every `/mcp` Request (`resolveTenantFromMcpBearer`):** Every `/mcp` call re-checks both active Better Auth org membership AND the company's current `connector_access_policies`. If an owner revokes a role, adds a user to `blockedUserIds`, or removes the employee from the organization, their existing Bearer token is refused (`403`) on the very next call.

---

## 7. API Surface & Neon Migration (`014_step39_skills_over_mcp.sql`)

### Additive REST Endpoints (Better Auth + Single Tenant Module + `detectCrossTenantSpoof`)
- `GET /api/v1/skills/shared` — list shared skill versions (`owner` / `reviewer`).
- `POST /api/v1/skills/shared/drafts` — draft a new shared skill version grounded in `build.lock.json` (verified `reviewer` only).
- `POST /api/v1/skills/shared/:version/approve` — approve a shared skill version (verified `reviewer` only; logs `skill_version_approved`).
- `GET /api/v1/skills/company` — view company settings + per-company skill versions (`owner` / `reviewer`).
- `PUT /api/v1/skills/company/settings` — save validated, zero-PII company settings and create a new `draft` version (`owner` only; logs `skill_draft_created`; never auto-approves).
- `POST /api/v1/skills/company/:version/approve` — approve a per-company skill version (`owner` only; logs `skill_version_approved`).
- `GET /api/v1/settings/connector-access` — inspect current connection policy (`owner` only).
- `PUT /api/v1/settings/connector-access` — update `allowedRoles`, `allowedUserIds`, `blockedUserIds` (`owner` only; logs `connector_policy_updated`).

### Step 37 Billing Interaction (`past_due` vs. `suspended`)
- `skills/list`, `skills/get`, and `skill://` `resources/read` are strictly read-only (`books:read` billing class):
  - **`active` / `trial` / `past_due`:** Allowed (preserving Step 37/38's read-vs-write split so overdue shops keep read-only guidance alongside `ask_books` and `show_dashboard`).
  - **`suspended`:** Denied on `/mcp` (while statutory exports remain available via `/api/v1/security/exports`).

### Neon Postgres Migration (`014_step39_skills_over_mcp.sql` — Phase 2)
- `company_skill_settings` (`org_id TEXT PRIMARY KEY REFERENCES companies(org_id) ON DELETE CASCADE`, Forced RLS under `ledger_desk_app`, zero-PII DB checks)
- `company_skill_versions` (`org_id TEXT NOT NULL REFERENCES companies(org_id) ON DELETE CASCADE`, Forced RLS under `ledger_desk_app`, immutable digest/version/approval columns, `content_bytes <= 16384`)
- `shared_skill_versions` (separate platform-wide table, `SELECT`-only grant for `ledger_desk_app`, zero `INSERT`/`UPDATE`/`DELETE` for `ledger_desk_app`, eliminating any nullable `org_id IS NULL` RLS edge case; stores immutable `ksor_build_id`, `approved_by_user_id`, `approved_at`, `approval_note`)
- `connector_access_policies` (`org_id TEXT PRIMARY KEY REFERENCES companies(org_id) ON DELETE CASCADE`, Forced RLS under `ledger_desk_app`, default `allowed_roles = ARRAY['owner']`)
- Additive `ALTER TABLE security_audit_logs` `CHECK` constraint expansion adding `skill_draft_created`, `skill_version_approved`, `connector_policy_updated`, and `connector_signin_denied` while leaving `SEC-AUDIT-APPEND-01` triggers untouched.

---

## 8. Client Support Matrix & Fallback Strategy (`2026-12-29`)

Checked against the official MCP Extensions overview & client support matrix (`modelcontextprotocol.io/extensions/client-matrix`):

- **Protocol status:** SEP-2640 (`io.modelcontextprotocol/skills`) reached **Final** proposal status; extension lifecycle is **Beta** on the MCP matrix, with native client support rolling out incrementally across coding agents, IDEs (e.g., VS Code / GitHub Copilot, Claude Code, MCP developer inspectors), and hosted AI chat hosts (Claude, ChatGPT).
- **Graceful degradation:** Where a host client does not yet negotiate `io.modelcontextprotocol/skills`, Ledger Desk's `/mcp` tools, MCP Apps screens, Tasks, Events, and server-side KSoR/DSoR enforcement continue working normally without errors. In Step 40, the shared method skill will also be packaged inside the Ledger Desk plugin for direct installation on hosts that do not yet pull remote MCP skills.
- **Freeze-mode boundary (`$0.00`):** In Phase 2, we verify exact SEP-2640 wire responses (`initialize` capabilities, `skills/list`, `skills/get`, `resources/read`, `cacheScope: 'private'`, and `Cache-Control: private, no-store`) locally via Vitest Workers + local `wrangler dev` + live Neon `dev` Forced-RLS tests. Live hosted Claude/ChatGPT app testing and `skills.png` remain honestly `[ ] pending` until the Step 15 deploy freeze lifts.
