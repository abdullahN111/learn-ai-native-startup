# Roles, Permissions & Single Sign-On (`venture/docs/product/roles-and-permissions.md`)

**Verified Against Code:** [`src/auth/roles.ts`](../../product/src/auth/roles.ts) · [`src/auth/index.ts`](../../product/src/auth/index.ts) · [`src/auth/tenant.ts`](../../product/src/auth/tenant.ts) · [`src/auth/auth-door-do.ts`](../../product/src/auth/auth-door-do.ts)

Every API request, MCP tool call, Workflow step, signed approval link, and WhatsApp message verifies the caller's identity, live database organization membership, and role **in TypeScript code** against one authoritative table — never by trusting client headers or asking an AI model. Unknown roles and unknown actions are **denied by default**.

---

## 1. Organization Roles & Exact Permission Matrix

| Capability / Action (`src/auth/roles.ts`) | `owner` *(Shop Owner / Controller)* | `reviewer` *(Verified ACCA `human:expert`)* | `viewer` *(Branch Manager / Staff)* |
| --- | :---: | :---: | :---: |
| **Read books & close summaries** (`books:read`: `ask_books`, `query_monthly_close_summary`, `list_open_questions`, `list_exceptions`, `review_open_questions`, `show_dashboard`, `search_documents`, `get_job_status`) | Yes *(full)* | Yes *(full)* | Yes *(read-only; wages/advances/drawings redacted)* |
| **Upload company policy docs** (`documents:ingest`) | Yes | Yes | No (`403`) |
| **Record expenses & receipts** (`expense:record`: `record_expense`, `POST /api/v1/expenses`) | Yes | No (`403`) | No (`403`) |
| **Import bank/wallet statements** (`records:import`: `POST /api/v1/imports/records`, `parse_bank_easypaisa_statement`) | Yes | No (`403`) | No (`403`) |
| **Start monthly close** (`close:start`: `start_close`, `POST /api/v1/closes/start`) | Yes | No (`403`) | No (`403`) |
| **Answer Suspense check-ins** (`close:owner_answer`: `record_owner_answer`, `save_review_draft`, `submit_review_answers`) | Yes | No (`403`) | No (`403`) |
| **Approve or reject Monthly Close Pack** (`close:approve`: `approve_or_reject_close`, `submit_close_approval`, signed link) | **No (`403`)** | **Yes** *(verified `SEC-02` only)* | **No (`403`)** |
| **Manage members, SSO, API keys, webhooks & MCP policy** (`member:manage`, `settings:manage`) | Yes | No (`403`) | No (`403`) |
| **Inspect Security + DSoR Audit Log & confirm Monthly Access Reviews** (`GET /api/v1/security/audit-log`, `/access-reviews`) | Yes *(owner only)* | No (`403`) | No (`403`) |
| **Link/unlink own WhatsApp phone** (`whatsapp:link`) | Yes | Yes | Yes |
| **Emergency company stop switch** (`coordinator:stop`: `POST /api/v1/coordinator/stop`, `halt_close`) | Yes | Yes | No (`403`) |

### Two Non-Negotiable Separation-of-Duties Guards
1. **Platform-Verified ACCA Gate (`SEC-02`):** A shop `owner` can **never** self-approve a close and can **never** assign an unverified personal email to the `reviewer` role. Only emails pre-registered as `active = true` in platform-managed `verified_reviewers` can hold `reviewer` authority.
2. **Sensitive Category Redaction for `viewer` (`SEC-08`/`SEC-09`):** Across REST and MCP tools (`ask_books`, dashboards, summaries), `cash_wages`, `staff_advances`, and `owner_drawing_personal` (and aliases like `payroll`, `salary`, `drawings`) are automatically blocked or redacted for `viewer` accounts.

---

## 2. Enterprise Single Sign-On (OIDC & SAML 2.0 via Better Auth SSO)

Enterprise organizations can link their own identity provider (Okta, Microsoft Entra ID, Google Workspace, or any standard OIDC / SAML 2.0 IdP) directly to their Ledger Desk organization using Better Auth's **`@better-auth/sso`** plugin:

- **One Identity Provider → One Organization:** Each registered `ssoProvider` record is bound strictly to one `organizationId` and verified email domain (`domain`). **A user authenticating through Company A's identity provider can ONLY ever join Company A** — never Company B.
- **Anti-Hijack Domain Protection & DNS TXT Verification:** Only a verified `owner` of the organization can register an SSO provider (`POST /api/v1/enterprise/sso/providers`), and a domain already claimed by another company cannot be hijacked (`409 SSO_DOMAIN_ALREADY_CLAIMED`). Every newly registered provider starts with **`domainVerified: false`** and receives a deterministic DNS TXT `verificationToken` (`ledger-desk-sso-verify=<32-hex>`). Until the `owner` proves domain ownership via `POST /api/v1/enterprise/sso/providers/:providerId/verify-domain`, SSO sign-in callbacks fail closed with **`403 SSO_DOMAIN_UNVERIFIED`**.
- **Production Cryptographic Callback Rail:** The local synthetic JSON SSO callback helper (`POST /api/v1/enterprise/sso/callback`) is strictly gated behind `ALLOW_LOCAL_DEV_OAUTH=true` (forbidden in `wrangler.jsonc` / production per `SEC-14`) and fails closed with **`403 SSO_UNSIGNED_CALLBACK_FORBIDDEN`** whenever unset; production enterprise tenants authenticate strictly through Better Auth's signed OIDC JWKS / SAML X.509 endpoints.
- **Least-Privilege Default Provisioning (`viewer`):** New staff provisioned via OIDC or SAML join their company strictly with the read-only **`viewer`** role by default — **never** automatically as `owner` and **never** as `reviewer`. An existing `owner` can explicitly promote a trusted controller inside the company, while `reviewer` remains strictly locked behind `SEC-02` `verified_reviewers`.
- **Centralized Offboarding:** When your IT team disables a departing employee in your IdP (and/or removes them from your Ledger Desk organization), their web sessions, MCP OAuth access, and WhatsApp links are cut off immediately (`403` on the very next request).

*(Pre-launch note: `@better-auth/sso` OIDC/SAML wiring, DNS TXT ownership gating, and production unsigned-callback refusal are implemented and verified in automated CI at `$0.00`; live Okta/Entra/Google Workspace JWKS & SAML X.509 end-to-end verification runs post-deploy freeze. End-user TOTP/passkey MFA for non-SSO accounts is tracked as pre-contract gate `REM-04`.)*

---

## 3. Instant Revocation & Monthly Access Reviews

- **Immediate Member Removal:** Removing a member from your organization revokes web, API, MCP OAuth, and WhatsApp access immediately because every request re-checks live database membership (`src/auth/tenant.ts`).
- **WhatsApp Device Loss:** Call `POST /api/v1/channels/whatsapp/unlink` to unlink a lost or SIM-swapped phone immediately.
- **MCP Access Control:** By default, only `owner` can connect Claude or ChatGPT (`connector_access_policies = ['owner']`). Owners approve `reviewer`/`viewer` roles or block individual users via `PUT /api/v1/settings/connector-access`.
- **Monthly Access Reviews (`GET`/`POST /api/v1/security/access-reviews`):** Every month Ledger Desk generates an owner-only snapshot of all organization members, masked WhatsApp links (`***1234`), active API key prefixes, and active connectors. Unconfirmed reviews older than **14 days** are flagged `overdue`.
