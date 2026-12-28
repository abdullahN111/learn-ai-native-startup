# Production & Staging Deploy Checklist — Ledger Desk (`venture/product/docs/deploy.md`)

**Date:** `2026-12-28`  
**Status:** **Deploy Freeze Active (Step 15 Gate)** — local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live deploys, zero live LLM calls, zero real customer data). Do **not** run any staging or production deploy until the founder explicitly lifts the freeze and signs off the mandatory pre-launch gates below.  
**Reference:** Book Lesson [33.7 Deploy and read the bill](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/building-a-durable-ai-worker/deploy-and-read-the-bill/) · [`docs/costs.md`](../../../docs/costs.md) · [`venture/docs/security-review.md`](../../docs/security-review.md) · [`venture/docs/security/framework-review.md`](../../docs/security/framework-review.md) · [`venture/docs/idea-gate.md`](../../docs/idea-gate.md)

---

## 1. Environment Topology (One Core, Two Faces, Two Environments)

Every change deploys to **staging first**, passes all checks, and only then deploys to **production**. Both environments run the exact same `venture/product/` Worker codebase (Face 1 Pi Durable Worker + Workflows + WhatsApp/HTTP door, and Face 2 stateless `/mcp` + `ui://` MCP App).

| Setting | Local Dev (Active Today) | Staging (`ledger-desk-staging`) | Production (`ledger-desk-prod`) |
| --- | --- | --- | --- |
| **Worker Name** | `ledger-desk-product` (`wrangler dev`) | `ledger-desk-staging` | `ledger-desk-prod` |
| **Neon Postgres Branch** | `dev` (synthetic data only) | `dev` (via Cloudflare **Hyperdrive**, `ledger_desk_app` `NOBYPASSRLS`) | `production` (via Cloudflare **Hyperdrive**, `ledger_desk_app` `NOBYPASSRLS`) |
| **R2 Bucket (Receipts & PDFs)** | `ledger-desk-receipts-local` | `ledger-desk-receipts-staging` | `ledger-desk-receipts-prod` |
| **Cloudflare Queue** | `ledger-desk-events` | `ledger-desk-events-staging` | `ledger-desk-events-prod` |
| **Fixed Better Auth `baseURL`** | `http://127.0.0.1:8787` | Fixed `https://<staging-host>` *(never dynamic `allowedHosts` — fixes Step 24 §3.1 `requireMcpAuth` JWT issue)* | Fixed `https://<prod-host>` *(custom domain or fixed `workers.dev` URL; never dynamic `allowedHosts`)* |
| **`TRUSTED_ORIGINS`** | Local dev origin only | Explicit staging origin allowlist | Explicit production origin allowlist |
| **Test-Only Bypass Flags** | Opt-in in Vitest only | **ALL UNSET / FORBIDDEN** | **ALL UNSET / FORBIDDEN** |
| **AI Model Tier** | Recorded answers (`$0.00`) | Paid-Tier API (`Used to improve our products: No`) or recorded synthetic tests | **Paid-Tier API ONLY (`Used to improve our products: No`)** — Google Free Tier strictly forbidden |

**Non-negotiable secret/DB rules:**
- **Never** upload `DATABASE_URL` to Cloudflare Workers. Deployed Workers connect to Neon strictly through Cloudflare **Hyperdrive + `pg`** with `ssl: true` and `SET LOCAL ROLE ledger_desk_app` (`NOBYPASSRLS`) + `set_config('app.current_org_id', ...)`.
- `DATABASE_URL` lives only in git-ignored `.dev.vars` (or an ephemeral CI/migration shell) solely for running `npm run db:migrate`.
- **Never** enable any test-only flag in `env.staging` or `env.production`: `ENABLE_LEGACY_TEST_ROUTES`, `ALLOW_TEST_CLOCK_HEADER`, `ALLOW_DEV_FALLBACK_SECRETS`, `ALLOW_LOCAL_DEV_OAUTH`, `ALLOW_SYNTHETIC_RECEIPT_BYTES` must remain **unset**.

---

## 2. Mandatory Pre-Launch Gates (Must Clear Before Lifting Freeze or Accepting Real Customer Data)

| # | Gate | Current Status (`2026-12-24`) | Required Before |
| :---: | --- | :---: | --- |
| **G1** | **Step 15 Trigger 3 (Cleared Cash) & Trigger 4 (ACCA Quote + Timed Logs)** ([`idea-gate.md`](../../docs/idea-gate.md) §3, [`pilot-commitments.md`](../../evidence/pilot-commitments.md)) | **OPEN / PENDING** (`PKR 0` cleared; written ACCA quote `≤ PKR 1,200/close` & timed minutes pending) | Lifting deploy freeze & live paid onboarding |
| **G2** | **Step 24 §4 External Human Security Review** ([`security-review.md`](../../docs/security-review.md) §4) | **OPEN / PENDING** (independent dev peer/security reviewer + ACCA domain data handling sign-off) | Any real customer files or credentials entering staging/prod |
| **G3** | **Qualified Lawyer Review of Legal Docs & Company Registration** ([`privacy-notice.md`](../../docs/privacy-notice.md), [`pilot-terms.md`](../../docs/pilot-terms.md), [`founders.md`](../../docs/founders.md) §3, [`founding-across-borders.md`](../../../docs/founding-across-borders.md)) | **OPEN / PENDING** | Signing binding pilot contracts, accepting real customer data, or collecting paid invoices |
| **G4** | **Paid-Tier LLM Billing & Spend Limits Active** ([`docs/costs.md`](../../../docs/costs.md), [`venture/product/CLAUDE.md`](../CLAUDE.md)) | **OPEN / PENDING** (Cloudflare billing alert, Neon limit check, Paid-Tier Gemini/model key with `Used to improve our products: No` + monthly cap) | Any real customer data touching an LLM |
| **G5** | **`SEC-18` Dev-Only Tooling Advisory Re-Check** ([`security-review.md`](../../docs/security-review.md) §2 Area 5) | **RE-CHECKED & RE-ACCEPTED (`2026-12-24`)** — `npm audit --omit=dev` = **`0` prod vulns**; `@cloudflare/vitest-pool-workers` latest on npm is still `0.23.0` (upgrade breaks Vitest 4). Revisit before lifting freeze / live shop onboarding. | Re-check before live pilot launch |
| **G6** | **Written Step 18+ Software Data Permission** ([`data-permission.md`](../../docs/data-permission.md) §§3–4) | **OPEN / PENDING** (`PILOT-01` manual Month-1 agreed; automated MVP software permission pending for `PILOT-01` & `PILOT-02`) | Loading any shop's records into the live Worker |

---

## 3. One-Time Cloudflare & Neon Provisioning (Founder Runs With Explicit Approval)

Run each provisioning command **separately** only after lifting the deploy freeze:

```powershell
# 1. Create R2 buckets (staging + production)
npx wrangler r2 bucket create ledger-desk-receipts-staging
npx wrangler r2 bucket create ledger-desk-receipts-prod

# 2. Create Queues (staging + production)
npx wrangler queues create ledger-desk-events-staging
npx wrangler queues create ledger-desk-events-prod

# 3. Create Hyperdrive configs pointing at Neon dev (staging) and Neon production (prod)
#    Use the NOBYPASSRLS ledger_desk_app role connection string (never superuser).
npx wrangler hyperdrive create ledger-desk-hyperdrive-staging --connection-string="<NEON_DEV_APP_ROLE_URL>"
npx wrangler hyperdrive create ledger-desk-hyperdrive-prod --connection-string="<NEON_PROD_APP_ROLE_URL>"
```

Record the returned Hyperdrive IDs in `venture/product/wrangler.jsonc` (`env.staging` and `env.production`) — IDs are non-secret config; connection strings stay inside Cloudflare Hyperdrive.

---

## 4. Secrets Checklist (`wrangler secret put` — Founder Runs Directly)

All six runtime signing/auth secrets in [`src/security/secrets.ts`](../src/security/secrets.ts) fail **closed** (HTTP `500`) if missing or shorter than their minimum length (`32` chars; `16` chars for `WHATSAPP_VERIFY_TOKEN`). Generate distinct random values for staging and production — **never reuse staging secrets in production and never paste secret values into AI chats or Git**.

### Staging (`--env staging`)
```powershell
npx wrangler secret put BETTER_AUTH_SECRET --env staging
npx wrangler secret put APPROVAL_SIGNING_SECRET --env staging
npx wrangler secret put WEBHOOK_SIGNING_SECRET --env staging
npx wrangler secret put WHATSAPP_APP_SECRET --env staging
npx wrangler secret put WHATSAPP_VERIFY_TOKEN --env staging
npx wrangler secret put PLATFORM_ADMIN_SECRET --env staging
npx wrangler secret put GEMINI_API_KEY --env staging
```

### Production (`--env production`)
```powershell
npx wrangler secret put BETTER_AUTH_SECRET --env production
npx wrangler secret put APPROVAL_SIGNING_SECRET --env production
npx wrangler secret put WEBHOOK_SIGNING_SECRET --env production
npx wrangler secret put WHATSAPP_APP_SECRET --env production
npx wrangler secret put WHATSAPP_VERIFY_TOKEN --env production
npx wrangler secret put PLATFORM_ADMIN_SECRET --env production
npx wrangler secret put GEMINI_API_KEY --env production
```

*(Ensure production `GEMINI_API_KEY` belongs strictly to a **Paid-Tier** project with `Used to improve our products: No` and a monthly spending cap.)*

---

## 5. Mandatory Pre-Deploy Gate (Run Every Command Separately — Zero Failures Allowed)

Run from `venture/product/` before **every** staging or production deploy. A single failed check blocks release regardless of any review grade:

1. **Build MCP App screen bundle:**
   ```powershell
   npm run build:screens
   ```
2. **Strict TypeScript typecheck (must exit `0`):**
   ```powershell
   npm run typecheck
   ```
3. **Production dependency security audit (`0` vulnerabilities required):**
   ```powershell
   npm audit --omit=dev
   ```
4. **Full Vitest suite (Workers pool, security suite, governed import malformed-input refusal, feedback Forced-RLS, and Neon contract suites):**
   ```powershell
   npm test
   ```
5. **Cross-tenant isolation suites (explicit verification):**
   ```powershell
   npx vitest run test/tenant/cross-tenant.workers.test.ts
   npx vitest run test/tenant/whatsapp-channel.workers.test.ts
   npx vitest run test/security/security-review.workers.test.ts
   ```
6. **Verify secrets & test flags hygiene:**
   - Confirm `.dev.vars` is untracked (`git ls-files venture/product/.dev.vars` returns empty).
   - Confirm zero test-only flags (`ENABLE_LEGACY_TEST_ROUTES`, `ALLOW_TEST_CLOCK_HEADER`, `ALLOW_DEV_FALLBACK_SECRETS`, `ALLOW_LOCAL_DEV_OAUTH`, `ALLOW_SYNTHETIC_RECEIPT_BYTES`) exist in `wrangler.jsonc` staging/production blocks.
7. **Security & Compliance Docs Sync (Step 33 Mandatory Release Check):**
   - Before each release, check whether the change affects [`venture/docs/security/security-page.md`](../../docs/security/security-page.md), [`venture/docs/security/subprocessors.md`](../../docs/security/subprocessors.md), or [`venture/docs/security/questionnaire.md`](../../docs/security/questionnaire.md) (for example: new subprocessor/model provider, changed retention TTL, new role/access surface, updated privacy-filter recall, or closed compliance gap), and update them in the same release PR.
8. **KSoR Build & Cross-Client Connector Eval Gate (Step 34 Mandatory Release Check):**
   - Run `npm run ksor:check` (must confirm `20/20` admitted `stable` + `public` rules, `0` drafts admitted, and `build.lock.json` match).
   - Run `npm run eval:connector` (must pass `>= 90%` overall, `100%` cross-tenant refusal, and `100%` unconfirmed-action safety).
   - Once the deploy freeze lifts, verify `connector-eval-live` (Promptfoo against staging) passes with `<= 3` percentage point drop per supported client in [`docs/client-matrix.md`](client-matrix.md) before promoting to production.
9. **Observability, SLOs, Status Page & Restore Readiness (Step 35 Mandatory Release Check):**
   - Confirm `step35-production-ready.contract.test.ts` and `step35-production-ready.workers.test.ts` pass (OTLP `traceparent` + `x-correlation-id` propagation, zero PII in spans/logs, 3 usage-backed SLOs, zero-PII `/status` & `/api/v1/status.json`, and 20-shop concurrent burst with `0` cross-tenant leaks).
   - Confirm `npm run restore:verify` exits `0` and [`docs/runbook.md`](runbook.md) stays current with any new incident paths or stop switches.

---

## 6. Database Migrations & Deploy Sequence (Founder Approves Each Step)

### Step A — Deploy to Staging (`ledger-desk-staging`)
1. Apply migrations `001`–`013` to Neon **`dev`**:
   ```powershell
   npm run db:migrate
   ```
2. Deploy to staging (only after founder approval):
   ```powershell
   npx wrangler deploy --env staging
   ```
3. Run post-deploy smoke & cross-tenant verification against `ledger-desk-staging` using **synthetic test users only** (verify `/api/auth`, `/api/v1/me`, `/mcp`, governed import malformed-input refusal, feedback Forced-RLS isolation, Step 33 owner-only audit log/access reviews, and `404` on legacy `/worker/*` & `/pi/ask` routes).

### Step B — Deploy to Production (`ledger-desk-prod`)
1. Confirm **all 6 Pre-Launch Gates (G1–G6)** in Section 2 are cleared and staging smoke tests passed.
2. Create a Neon point-in-time snapshot/branch backup of **`production`** before migrating.
3. Apply migrations `001`–`013` to Neon **`production`** using a temporary migration-role `DATABASE_URL` in your local terminal (never committed, never saved to Workers):
   ```powershell
   $env:DATABASE_URL = "<NEON_PROD_MIGRATION_ROLE_URL>"
   npm run db:migrate
   Remove-Item Env:DATABASE_URL
   ```
4. Register the vetted ACCA reviewer(s) in Neon `verified_reviewers` and sync to `AuthDoorDO` using `PLATFORM_ADMIN_SECRET`.
5. Deploy to production (only after explicit founder approval):
   ```powershell
   npx wrangler deploy --env production
   ```
6. **Post-deploy production cross-tenant verification (Testing Target):**
   - Run the cross-tenant isolation suite against `ledger-desk-prod` using **dedicated synthetic test accounts only** (`test_org_alpha`, `test_org_beta`) — **never read, query, or touch real pilot companies' data**.
   - Confirm `x-correlation-id` echoes on responses, legacy `/worker/*` & `/pi/ask` return `404`, and `usage` + `feedback_items` enforce Forced RLS.
7. Record both live URLs at the top of `step-26-first-users/NOTES.md`.

---

## 7. Reading the Bill & Emergency Rollback (Book Lesson 33.7)

- **Weekly bill check (every week of pilot):** Reconcile Cloudflare Workers/DO/Workflows/R2/Queues usage, Neon compute/storage hours, and Paid-Tier LLM spend against [`venture/docs/metrics.md`](../../docs/metrics.md) and [`venture/docs/first-price.md`](../../docs/first-price.md) (`PKR 380.60/close` AI + runtime budget ceiling).
- **Emergency stop:** Trigger `POST /api/v1/coordinator/stop` (available to `owner` and `reviewer`) for a single shop, or trigger the global stop switch if a systemic bug or runaway spend occurs.
- **Rollback:** Use `npx wrangler rollback --env production` to revert to the previous known-good Worker version immediately; never run destructive `DROP` migrations on `production`.
