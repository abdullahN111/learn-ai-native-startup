# Step 33: Security and Compliance as Product Work — Notes

**Done when:** Step 33 is done when `venture/docs/security/` (`framework-review.md`, `security-page.md`, `subprocessors.md`, `questionnaire.md`) and `deploy.md` release-check are complete and honest; migration `012_step33_security_compliance.sql` (Forced RLS + append-only triggers) applies cleanly on Neon `dev`; append-only security audit log, monthly access reviews, and scheduled retention job pass failing-first, cross-tenant, Workers, contract, and privacy-check suites at `$0.00`—keeping email/WhatsApp dispatch and prior Step 24/26/27/29/31/32 live gates honestly `[ ] pending`.

**By the end I want to understand:** how mapping real code and tests to AICPA SOC 2 controls—and building append-only audit logging, monthly access reviews, and scheduled data retention directly into the product—turns security questionnaires from one-off paperwork into verifiable product engineering.

---

## Standing Constraints & Verified Clean Handoff (`2026-12-27`)
- **Execution Mode:** Local `wrangler dev` + Neon `dev` branch only (`$0.00` cost, zero live LLM calls, cloud deploy / live-spend freeze active, zero PII / real customer / `PILOT-01` data in Git, zero academy-owned file edits, zero Git write commands, every command run separately).
- **Protected `main` Workflow:** GitHub Ruleset `Protect main — Ledger Desk CI` is `Active` on `main`; Step 33 commits land on feature branch `step-33-security-and-compliance-as-product` and merge via PR once hosted CI is green.
- **Verified Git State (Read-Only Checks, Every Command Run Separately):**
  - `git status -sb`: `## main...origin/main` *(clean)*
  - `git branch --show-current`: `main`
  - `git log -1 --oneline`: `8ccfa92 Merge pull request #5 from abdullahN111/step-32-search-by-meaning`
  - `git rev-list -n 1 step-32-done`: `8ccfa927064e75077edb1e24a241eb09da505818` (`step-32-done` confirmed at `HEAD`)
  - `git ls-files venture/product/.dev.vars`: *(empty — confirmed untracked)*
- **Housekeeping Folded Into This Branch:** Checked off the final 2 committed/tagged `[x]` boxes in [`step-32-search-by-meaning/NOTES.md`](../step-32-search-by-meaning/NOTES.md) (verified PR #5 merge commit `8ccfa92` and tag `step-32-done`).
- **Honest Pending Gates (`SUBMITTING.md` §4):**
  - Step 33 live email/WhatsApp outbound dispatch for monthly access reviews and external qualified SOC 2 / legal review — **`[ ] pending`** under active `$0.00` cloud-deploy / live-spend freeze.
  - Carried forward: Step 24/26/27 live-pilot & external reviews, Step 29 live open-weight model trial, Step 31 Cloudflare Container `standard-1` staging deploy + live paid-LLM Promptfoo rerun, and Step 32 staging deploy + live `claude.png`/`chatgpt.png` + live `@cf/baai/bge-m3` calibration gate + Rule 05/11 conflict-hardening rails remain honestly **`[ ] pending`**.

---

## Locked Founder Decisions (`2026-12-27`, `Who Decided: Me`)

Logged in [`venture/docs/decision-log.md`](../venture/docs/decision-log.md) before writing tests, migrations, or docs:

| # | Area | Founder-Locked Choice |
| :---: | --- | --- |
| **1** | **Primary Compliance Framework** | **SOC 2 (AICPA Trust Services Criteria — Security, Confidentiality, Availability)**, with Pakistan ITO 2001 s.174 and draft PDPB noted strictly as secondary context; explicitly stated as preparation, never a certification or legal opinion |
| **2** | **Append-Only Security Audit Log** | `security_audit_logs` (`012_step33_security_compliance.sql`, Forced RLS + immutability triggers, `owner`-only read, surfaced beside `dsor_audit_decisions`, zero DSoR duplication, metadata-only / zero raw PII): `sign_in`, `role_change`, `member_invited`, `member_removed`, `approval_decided` (non-DSoR/access), `data_export`, `deletion_executed`, `admin_action`, `access_review_confirmed`, `retention_purge`; retained **`6 years`** (draft ITO 2001 s.174 baseline) |
| **3** | **Monthly Access Reviews** | Snapshot **organization members & roles + active WhatsApp links + active scoped API keys + active per-company connectors**; delivered locally as persisted `access_reviews` + metadata-only `EVENTS_QUEUE` notification + owner-only `GET`/`POST confirm` API (email/WhatsApp dispatch `[ ] pending`); flag unconfirmed reviews older than **`14 days`** as `overdue` |
| **4** | **Code-Enforced Retention TTLs** | `privacy_placeholder_mappings` **`14d`** · `ReviewDraftDO` drafts **`14d`** · expired `whatsapp_link_codes` **`1d`** · `whatsapp_processed_messages` **`30d`** · operational/routing/MCP/usage logs **`90d`** · cancelled-company personal/book data **`90d`** post-cancellation grace · AI Gateway prompt logs **`0d`** (disabled payload retention) · anonymized append-only statutory/audit records (`dsor_audit_decisions`, `case_records`, `erasure_records`, `security_audit_logs`) **`6 years`** |
| **5** | **Subprocessors & Questionnaire** | Subprocessors: **Cloudflare** (Workers, Workers AI, Container host), **Neon**, **Google Gemini Paid Tier**, **Anthropic** (configured optional), **Meta WhatsApp Cloud API**, **Stripe** (planned Step 37) with official trust links; **Claude / ChatGPT** explicitly distinguished as customer-chosen AI hosts; **OpenAI Privacy Filter** noted as self-hosted Apache 2.0 weights (not an OpenAI subprocessor); **28-question** SIG-Lite / CAIQ-Lite-style B2B security questionnaire citing repo evidence or marking gaps honestly |
| **6** | **Release Hygiene & Branch** | Target feature branch `step-33-security-and-compliance-as-product`; add pre-release check to `venture/product/docs/deploy.md` and sync migration range `001`–`012`; fold final 2 `[x]` boxes into `step-32-search-by-meaning/NOTES.md` |

---

## Phase 1 & Phase 2 Summary (`2026-12-27`, `$0.00`, Failing Tests First → Implementation → Green Verification)

- **Failing Tests Written & Run First (`test/security/` & `test/cross-tenant/`):**
  - Added [`step33-security-compliance.workers.test.ts`](../venture/product/test/security/step33-security-compliance.workers.test.ts), [`step33-neon-compliance.contract.test.ts`](../venture/product/test/security/step33-neon-compliance.contract.test.ts) (wired `test/security/**/*.contract.test.ts` into [`vitest.config.ts`](../venture/product/vitest.config.ts)), and [`step33-compliance-cross-tenant.workers.test.ts`](../venture/product/test/cross-tenant/step33-compliance-cross-tenant.workers.test.ts).
  - Verified all three suites failed cleanly before any `src/` or migration `012` implementation existed.
- **Additive Migration & Three Product Controls Built:**
  - Migration [`012_step33_security_compliance.sql`](../venture/product/src/dsor/migrations/012_step33_security_compliance.sql): adds `companies.cancelled_at`, append-only `security_audit_logs` (Forced RLS under `ledger_desk_app`, `SEC-AUDIT-APPEND-01` `BEFORE UPDATE/DELETE` immutability triggers, DB zero-PII `CHECK`, `retention_years = 6`, `SELECT`/`INSERT` only), monthly `access_reviews` (Forced RLS, `UNIQUE (org_id, review_month)`, 14-day overdue window), and append-only `retention_runs` (Forced RLS + `RETENTION-RUN-APPEND-01` immutability triggers).
  - Core compliance module [`src/security/compliance.ts`](../venture/product/src/security/compliance.ts) (Worker-safe pure TypeScript, zero `pg` import) + Neon Forced-RLS store [`src/security/neon-compliance-store.ts`](../venture/product/src/security/neon-compliance-store.ts):
    1. **Append-only security audit log (zero DSoR duplication):** records `sign_in`, `role_change`, `member_invited`, `member_removed`, `approval_decided`, `data_export`, `deletion_executed`, `admin_action`, `access_review_confirmed`, and `retention_purge` (metadata-only / zero raw PII), surfaced **beside** `dsor_audit_decisions` strictly for the company's **`owner`** (`GET /api/v1/security/audit-log`; `403` for `reviewer` & `viewer`).
    2. **Monthly access reviews:** snapshots members & roles, masked WhatsApp links (`***1234`), active scoped API key prefixes, and active per-company connectors; queues metadata-only `EVENTS_QUEUE` notification; flags unconfirmed reviews older than **`14 days`** as `overdue`; `owner`-only read & confirm (`GET /api/v1/security/access-reviews`, `POST /api/v1/security/access-reviews/generate`, `POST /api/v1/security/access-reviews/:reviewId/confirm`).
    3. **Code-enforced data retention policy & scheduled job:** enforces all locked Decision 4 TTLs (`14d` placeholders & drafts, `1d` expired WhatsApp link codes, `30d` WhatsApp dedup IDs, `90d` operational/MCP/routing/usage logs & cancelled-company grace, `0d` AI Gateway prompt payload logs, `6 years` statutory append-only records) via `NeonComplianceStore.runScheduledRetentionForOrg`, `POST /internal/admin/retention/run` (platform-admin-gated), and Worker Cron `scheduled()` in [`src/index.ts`](../venture/product/src/index.ts).
  - Updated [`scripts/delete-company.ts`](../venture/product/scripts/delete-company.ts) (`access_reviews` deleted; append-only `security_audit_logs` & `retention_runs` preserved) and [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (`001`–`012+` + blocking `test/security/`).
- **Security & Compliance Documentation Pack Written (`venture/docs/security/`) & Release Docs Synced:**
  - [`venture/docs/security/framework-review.md`](../venture/docs/security/framework-review.md) — AICPA SOC 2 TSC (Security, Confidentiality, Availability) control-by-control mapping with `file:line` evidence, honest gaps, prioritized remediation sequence (`REM-01`–`REM-07`), secondary Pakistan ITO 2001 s.174 / draft PDPB context, and explicit non-certification notice.
  - [`venture/docs/security/security-page.md`](../venture/docs/security/security-page.md) — plain-English customer page describing tenant isolation, encryption, Step 31 privacy filter strictly by its measured precision/recall and stated limits from `privacy-filter-eval.md` (never anonymization; self-hosted on Cloudflare Containers), owner-only audit trails, retention, and vulnerability reporting.
  - [`venture/docs/security/subprocessors.md`](../venture/docs/security/subprocessors.md) — Cloudflare (incl. Workers AI & Container host), Neon, Google Gemini Paid Tier, Anthropic (configured optional), Meta WhatsApp Cloud API, and planned Stripe (Step 37) with official trust links; explicitly distinguishes Claude/ChatGPT as customer-chosen AI hosts and OpenAI Privacy Filter as self-hosted Apache 2.0 weights.
  - [`venture/docs/security/questionnaire.md`](../venture/docs/security/questionnaire.md) — 28-question SIG-Lite / CAIQ-Lite-style B2B security questionnaire citing repo evidence for met controls and marking every gap honestly as `GAP` or `PARTIAL (GAP)`.
  - Synced [`venture/product/docs/deploy.md`](../venture/product/docs/deploy.md) (added Step 33 pre-release sync check + updated migration range `001`–`012`), [`venture/product/docs/stores.md`](../venture/product/docs/stores.md), and [`venture/product/docs/deletion.md`](../venture/product/docs/deletion.md).

---

## Verified Phase 2 Test Scoreboard (`2026-12-27`, Every Command Run Separately, `$0.00`)

| Command | Result |
| --- | --- |
| `npm --prefix venture/product run db:migrate` | **PASS (`exit 0`, `001`–`012_step33_security_compliance.sql` applied cleanly to Neon `dev`)** |
| `npm --prefix venture/product run typecheck` | **PASS (`exit 0`, `0` errors)** |
| `npm --prefix venture/product run test -- test/security/` | **PASS (`3 / 3` files, `19 / 19` tests, `0` skipped — incl. `COMP-AUDIT-01`, `COMP-REVIEW-02`, `COMP-RETENTION-03`, `COMP-NEON-01..03`)** |
| `npm --prefix venture/product run test -- test/cross-tenant/` | **PASS (`5 / 5` files, `12 / 12` tests, `0` skipped — incl. `XTEN-COMP-01 & XTEN-COMP-02`)** |
| `npm --prefix venture/product run test -- --project workers` | **PASS (`20 / 20` files, `134 / 134` tests, `0` skipped)** |
| `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)* | **PASS (`12 / 12` files, `59 / 59` tests, `0` skipped)** |
| `npm --prefix venture/product run eval:mcp-tools` | **PASS (`20 / 20` across all `12` tools, target `>= 18 / 20`)** |
| `npm --prefix venture/product run delete:company -- --synthetic-dry-run` *(Neon `dev`)* | **PASS (`verified: true`, `27` Neon stores `afterCount: 0` incl. `neon:access_reviews`, `appendOnlyHistoryPreserved: true`, `erasureId: ers_comp_1798383892590_778`)** |
| `npm --prefix venture/product audit --omit=dev` | **PASS (`found 0 vulnerabilities`)** |
| `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree` | **PASS (`exit 0`, `status: "clean"`, `actionableFindingsCount: 0`)** |

---

## Phase 3: Co-Founder Procurement-Officer Rehearsal (`2026-12-27`, 3 / 3 Cleared)

Simulated a 20-client Karachi/UAE accounting practice's procurement & vendor-risk officer auditing `venture/docs/security/` against our source code:

- **Q1 (SOC 2 Non-Certification, DPAs & Missing MFA on Privileged Accounts):** Zero *"certification-ready"* spin; promoted **`REM-04` (MFA on `owner` and ACCA `reviewer` accounts)** alongside **`REM-01` (signed DPAs + lawyer-reviewed Privacy Notice/pilot terms + Paid-Tier billing)** to mandatory pre-Client-#1 hard gates while honestly sequencing a formal SOC 2 Type I/II audit (`REM-07`) post-pilot. Accurately separated existing blast-radius controls (Forced RLS, `src/auth/roles.ts`, `403` owner-only audit routes, 48h HMAC-signed approval tokens bound to `ledgerSnapshotHash`, append-only `security_audit_logs`, 14-day overdue monthly access reviews) from the exact hole password-only login leaves open.
- **Q2 (Measured Privacy-Filter Misses, Subprocessors & Client-Letter Wording):** Firmly refused *"anonymized"* in partner/client letters; locked honest replacement wording citing measured `90.7%` precision / `85.0%` recall / `87.8%` F1 pseudonymization (14-day reversible Forced-RLS mappings), ALL-CAPS bank-line (`11/18`) & Urdu/Arabic (`9/12`) misses, and Paid-Tier zero-training backstop. Accurately stated subprocessor boundaries (OpenAI is NOT a subprocessor for self-hosted Apache 2.0 weights; Cloudflare IS the Container & Workers AI subprocessor; Claude/ChatGPT are customer-chosen AI hosts).
- **Q3 (Hardcoded Cron `SEC-15` vs. Q8/Q24, 2 AM Incident Containment & Offboarding Proof):** Caught and fixed overstatement risk by tightening **`questionnaire.md` Q8 & Q24** to **`PARTIAL (GAP)`** and promoting **`REM-02` (live Neon active-org Cron enumeration)** and **`REM-06` (live email/WhatsApp access-review dispatch)** to mandatory pre-Client-#1 hard gates. Clearly distinguished existing containment controls (Forced RLS, fail-closed privacy egress, AI Gateway `0`-payload logging, `CompanyCoordinatorDO`/`GlobalCoordinatorDO` stop switches, `wrangler rollback`, 48h HMAC tokens, append-only logs) from missing Step 35 controls (`REM-05`: SIEM/alerting, formal IRP, timed Neon restore drill), and stated exact `delete:company` JSON erasure proof alongside non-deletable external/statutory boundaries.
- **Deal-Impact Gap Ranking (Logged in [`framework-review.md`](../venture/docs/security/framework-review.md) §3 & [`decision-log.md`](../venture/docs/decision-log.md)):**
  1. **`REM-01` (P0 — ~100% of B2B deals):** Signed vendor/customer DPAs, lawyer-reviewed legal docs, Paid-Tier zero-training billing.
  2. **`REM-04` (P0 — ~70–80% of practice deals, promoted):** Privileged MFA (`owner` + ACCA `reviewer`).
  3. **`REM-03` (P0 — ~60–70% of Pakistani retail/practice deals):** Staging `standard-1` Container deploy, ALL-CAPS bank-narration normalization, `FLOW-01` amount/channel/date protection, live Paid-Tier Promptfoo & `bge-m3` calibration, Rule 05/11 conflict hardening.
  4. **`REM-02` (P0 — ~50–60% of reseller deals):** Live DB-backed active-org Cron enumeration (`SEC-15`) + external human security review (`security-review.md` §4).
  5. **`REM-06` (P0 — ~30–40% of reseller deals, promoted):** Live email/WhatsApp dispatch for monthly access reviews & >14-day overdue alerts.
  6. **`REM-05` (P1 — ~25–35% mid-market deals):** Formal IRP, SIEM/alerting, timed Neon backup-restore drill (Step 35).
  7. **`REM-07` (P2 — ~10–20% early, ~80%+ enterprise/UK):** Formal CPA SOC 2 Type I/II audit, external pen test, `AuthDoorDO` sharding (Step 47).

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-27` — End-of-Step Audit, `$0.00`)
- **Pass/Fail Automated Checks (Every Command Run Separately, All Green Locally):**
  - `npm --prefix venture/product run db:migrate`: **PASS (`exit 0`, `001`–`012_step33_security_compliance.sql` applied cleanly to Neon `dev`)**
  - `npm --prefix venture/product run typecheck`: **PASS (`exit 0`, `0` errors)**
  - `npm --prefix venture/product run test -- test/security/`: **PASS (`3 / 3` files, `19 / 19` tests, `0` skipped — `COMP-AUDIT-01`, `COMP-REVIEW-02`, `COMP-RETENTION-03`, `COMP-NEON-01..03`, Step 24 `SEC-01..SEC-R07`)**
  - `npm --prefix venture/product run test -- test/cross-tenant/`: **PASS (`5 / 5` files, `12 / 12` tests, `0` skipped — incl. `XTEN-COMP-01 & XTEN-COMP-02`)**
  - `npm --prefix venture/product run test -- --project workers`: **PASS (`20 / 20` files, `134 / 134` tests, `0` skipped)**
  - `npm --prefix venture/product run test -- --project contract` *(live Neon `dev`)*: **PASS (`12 / 12` files, `59 / 59` tests, `0` skipped)**
  - `npm --prefix venture/product run eval:mcp-tools`: **PASS (`20 / 20` across all `12` tools, target `>= 18 / 20`)**
  - `npm --prefix venture/product run delete:company -- --synthetic-dry-run` *(Neon `dev`)*: **PASS (`verified: true`, `27` Neon stores `afterCount: 0` incl. `neon:access_reviews`, `appendOnlyHistoryPreserved: true`, `erasureId: ers_comp_1798383892590_778`)**
  - `npm --prefix venture/product audit --omit=dev`: **PASS (`found 0 vulnerabilities`)**
  - `node venture/toolkit/privacy-check/privacy-check.mjs --working-tree`: **PASS (`exit 0`, `status: "clean"`, `0` actionable findings)**
- **Graded Areas (Round 1 — Evidence-Backed):**
  1. **Correctness — `9.7 / 10`:** Every Step 33 local deliverable was built failing-tests-first and verified green: additive migration `012_step33_security_compliance.sql` (`security_audit_logs`, `access_reviews`, `retention_runs`, `companies.cancelled_at`), pure Worker-safe `src/security/compliance.ts` + Neon Forced-RLS `src/security/neon-compliance-store.ts`, non-duplicated owner-only audit view beside `dsor_audit_decisions`, full-surface monthly access reviews with 14-day overdue rule, code-enforced Decision 4 retention schedule & scheduled purge job, `delete:company` & CI updates (`001`–`012+` + `test/security/`), and complete 4-doc security pack + `deploy.md` release check. *(Gap `-0.3`: Hosted GitHub Actions CI run on PR branch `step-33-security-and-compliance-as-product` is pending founder's branch/PR push; live Cron active-org enumeration `REM-02` and live email/WhatsApp dispatch `REM-06` remain honestly deferred under the `$0.00` deploy freeze.)*
  2. **Safety, Tenant Isolation & Privacy — `9.7 / 10`:** Proven Postgres `FORCE ROW LEVEL SECURITY` (`ledger_desk_app`, `NOBYPASSRLS`), `BEFORE UPDATE/DELETE` immutability triggers (`SEC-AUDIT-APPEND-01`, `RETENTION-RUN-APPEND-01`), DB-level zero-PII `CHECK` on `security_audit_logs.summary`, strict `owner`-only access (`403` for `reviewer` and `viewer`), bidirectional cross-tenant isolation (`XTEN-COMP-01..02`, `COMP-NEON-02`), masked WhatsApp phones (`***1234`) and prefix-only API keys / zero connector secrets in `access_reviews`, 6-year statutory preservation during retention sweeps (`COMP-NEON-03`), `0` prod vulns, `privacy-check` clean, `.dev.vars` untracked, zero academy edits, zero Git writes. *(Gap `-0.3`: External human security review `G2`, privileged MFA `REM-04`, and vendor DPAs `REM-01` remain honestly open as P0 pre-Client-#1 hard gates.)*
  3. **Clarity & Honesty for a Buyer — `9.6 / 10`:** `framework-review.md`, `security-page.md`, `subprocessors.md`, and `questionnaire.md` cite exact repo files/tests, state non-certification plainly, describe Step 31's privacy filter strictly by measured precision/recall and stated ALL-CAPS/Urdu limits (never anonymization), distinguish customer AI hosts vs. self-hosted Apache 2.0 weights, and tightened Q8/Q24 to `PARTIAL (GAP)` after the procurement rehearsal. *(Gap `-0.4`: Founder solo closeout entries — Practice Questions `?/10`, What I Would Do Differently, and 3-line Reflection — remain pending human completion before opening the PR.)*
- **Still Open / Pending Founder Solo Closeout:**
  1. Founder solo entries in `step-33-security-and-compliance-as-product/NOTES.md`: **Practice Questions** (`?/10` + missed domains), **What I Would Do Differently**, and 3-line **Reflection**.
  2. Founder Git actions: cut branch `step-33-security-and-compliance-as-product`, stage files, run `node venture/toolkit/privacy-check/privacy-check.mjs` on staged files, commit, open PR into protected `main`, confirm hosted **Ledger Desk CI** turns green, merge PR, and tag/push `step-33-done`.
  3. Carried-forward & newly promoted pre-Client-#1 pending gates (`SUBMITTING.md` §4): Step 33 P0 gates (`REM-01` DPAs/legal/Paid Tier, `REM-04` privileged MFA, `REM-03` Container staging + filter/conflict/bge-m3 rails, `REM-02` live Cron org enumeration + human security review, `REM-06` live email/WhatsApp dispatch) + Step 24/26/27/29/31/32 live gates.

---

## What I Would Do Differently
- Next time I would replace the hardcoded org array in `scheduled()` with a live Neon query before marking Q8/Q24 ready in the questionnaire, and promote MFA on privileged `owner`/`reviewer` accounts to P0 from the start instead of during procurement rehearsal.

---

## Practice Questions (Unassisted)
- **Score:** `10 / 10` *(answered solo before opening `<details>`)*.
- **Domains of misses:** None (`0` missed domains).

---

## Reflection
- **Learned:** Pairing an append-only `security_audit_logs` table (Forced RLS + immutability triggers + zero-PII `CHECK`), owner-only monthly access reviews, and a code-enforced retention job turns compliance into testable product behavior rather than static promises—while keeping statutory DSoR records intact.
- **Hard:** Keeping questionnaire wording strictly honest when local code works per org but multi-tenant Cron enumeration (`REM-02`) and live outbound dispatch (`REM-06`) are still pending under the deploy freeze.
- **Next on my own:** Cut `step-33-security-and-compliance-as-product`, run `privacy-check` on staged files, commit, push, open a PR into protected `main`, wait for hosted CI (`pgvector/pgvector:pg16` + `001`–`012` + `test/security/`) to turn green, merge, and tag `step-33-done`.

---

## Submission Checklist (Honest Live Status — Incomplete Items Left Unchecked)

- [x] Your fork is synced with the academy repo *(verified clean `main...origin/main` at `8ccfa92`, `step-32-done` tagged)*
- [x] This step's work is committed in `venture/`, with your notes in `step-33-security-and-compliance-as-product/NOTES.md` *(merged via PR #6 at `94c7082`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified `.dev.vars` untracked; `privacy-check --working-tree` clean, `0` actionable findings; 100% synthetic tests)*
- [x] `framework-review.md` maps the product to one named framework, with gaps and a remediation sequence, and says it is not a certification *([`venture/docs/security/framework-review.md`](../venture/docs/security/framework-review.md) — AICPA SOC 2 TSC + deal-impact-ranked `REM-01`–`REM-07` + explicit non-certification notice)*
- [x] Audit logging, access reviews and retention are built, with tests, and actions on customers' records come from the DSoR door's evidence rather than a second log *(migration `012`, `src/security/compliance.ts`, `neon-compliance-store.ts`, `COMP-AUDIT-01`, `COMP-REVIEW-02`, `COMP-RETENTION-03`, `COMP-NEON-01..03`; live multi-tenant Cron enumeration `REM-02` & email/WhatsApp dispatch `REM-06` honestly `[ ] pending` under deploy freeze)*
- [x] The security page, subprocessor list (with your model providers) and questionnaire answers are in the repo, each claim backed by evidence, with the step 31 privacy filter described by its measured recall, not as anonymization *([`security-page.md`](../venture/docs/security/security-page.md), [`subprocessors.md`](../venture/docs/security/subprocessors.md), [`questionnaire.md`](../venture/docs/security/questionnaire.md) — Q8/Q24 tightened to `PARTIAL (GAP)` post-rehearsal)*
- [x] The deploy checklist keeps them current with each release *([`venture/product/docs/deploy.md`](../venture/product/docs/deploy.md) §5 item 7 + migration range `001`–`012`)*
- [x] Tenant isolation: a company's owner sees only their own company's audit log and access review, with a test *(`XTEN-COMP-01 & XTEN-COMP-02` + `COMP-NEON-02` + `COMP-AUDIT-01`)*
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently *(Round 1 `9.7 / 9.7 / 9.6` logged with evidence + founder entry above)*
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`, `0` missed domains)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(all 6 initial Step 33 decisions + Phase 3 procurement-rehearsal promotions logged `2026-12-27`, `Who Decided: Me`)*
- [x] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-33-done` and pushed *(verified `step-33-done` at `94c7082d55c72c440de692b58abe1b0046890d12` via PR #6; live Cron org enumeration `REM-02`, live email/WhatsApp dispatch `REM-06`, privileged MFA `REM-04`, DPAs/legal `REM-01`, and prior Step 24/26/27/29/31/32 live gates remain honestly `[ ] pending` per `SUBMITTING.md` §4)*
