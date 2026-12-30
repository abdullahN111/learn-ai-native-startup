# Minimum Feature Spec Template — Ledger Desk (`venture/docs/operations/spec-template.md`)

**Rule:** No feature, workflow, tool, Cron job, or UI screen enters `venture/product/src/` until a completed copy of this one-page spec is saved in `venture/docs/operations/specs/<feature-slug>.md` and failing-first tests exist for its failure cases. Built from Part IV Lesson 33.2 ([*Write the spec*](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/building-a-durable-ai-worker/write-the-spec/)) and Ledger Desk's 4-Gate Evidence Rule ([`venture/docs/scope.md`](../scope.md) §3).

---

## Header
- **Feature ID & Name:** `SPEC-NNN — <short imperative name>`
- **Author & Approver:** Founder (`Me`) · **Date:** `YYYY-MM-DD` · **Decision Log Link:** `venture/docs/decision-log.md`
- **Faces Touched:** `[ ] Standalone Worker / HTTP API` · `[ ] MCP Connector / App` · `[ ] Scheduled Cron / Workflow` · `[ ] Internal Ops Only`

## 1. Problem & User Evidence (`scope.md` §3 4-Gate Evidence Rule)
- **Problem:** Two sentences max — what breaks, slows down, or stays manual today, and for whom.
- **Evidence Gate Check (ALL four required; if Gate 1 is an operational/security/compliance rail rather than customer pull, cite the exact founder decision or academy step rail):**
  1. **Unprompted Pilot Pull (`>= 2` paying shops) OR Mandatory Safety/Ops Rail:** Link anonymized evidence in `venture/evidence/` or exact security/ops requirement.
  2. **Governance & KSoR Rail:** Confirms zero conflict with `review-contract.md`, `stable` KSoR Rules `01–20` (`human:expert` approval required for any new accounting rule), and `PILOT-01` / zero-PII rules.
  3. **Unit-Economics Cap:** Confirms direct cost keeps `>= 55%` Contribution I and total human time within `<= 45 min` founder prep + `<= 35 min` ACCA review per close.
  4. **Core-First Architecture Fit:** Lives once in shared core (`venture/product/src/`) and behind `src/dsor/` if touching customer books.

## 2. Outcome & "Done When" Sentence
- **Done when:** One falsifiable yes/no sentence naming exact behavior, passing tests, and safety boundary.

## 3. Inputs, Outputs, Approvals & Explicit Refusals (Lesson 33.2)
- **Inputs (Zod 4 `.strict()` schema):** Exact typed inputs and where `orgId`/role come from (always verified auth + DB re-check or `PLATFORM_ADMIN_SECRET` audited service identity — never model/caller body).
- **Outputs:** Exact structured output shape (and Markdown/HTML/UI view if applicable).
- **Approvals / Human Gates:** Which side effects require explicit `owner` or `human:expert` approval and replay-safe idempotency keys before acting.
- **Explicit Refusals:** What this feature MUST refuse to do (e.g., never leak customer names/PII, never auto-send external messages without approval, never bypass `src/dsor/`).

## 4. Failure Cases (Each Becomes a Failing-First Test Before `src/` Code)
| # | Failure Case | Expected Behavior (Fail-Closed / Deterministic) | Test ID |
| :-: | --- | --- | --- |
| 1 | Unauthorized role (`viewer` / unauthenticated) | Return `401` / `403`, zero state mutation | `...-01` |
| 2 | Cross-tenant read/write or spoofed `x-org-id` | Return `403`, zero rows leaked across companies | `...-02` |
| 3 | Replay / duplicate trigger (Cron or HTTP retry) | Return `duplicate: true` with original ID; zero double side effect | `...-03` |
| 4 | PII / customer name / unexpected field in payload | Fail closed (`400`) via Zod `.strict()` + PII regex guard | `...-04` |
| 5 | Zero-denominator / empty dataset / timeout | Return `null` (never `NaN`, `Infinity`, or fake `PKR 0` CAC) or `OUTCOME_UNKNOWN` | `...-05` |

## 5. Tenant Impact & Privacy Rail
- **Isolation Mechanism:** Forced RLS (`SET LOCAL ROLE ledger_desk_app` + `set_config('app.current_org_id', $1, true)`) for Postgres; `company:<orgId>:*` keying for Durable Objects and R2.
- **PII & Data Class:** Zero customer names, emails, phones, CNICs, or raw book lines in logs, briefs, or Git.
- **Deletion Wiring (Step 30):** Confirm any new DO SQLite / Postgres tables are included in `/internal/purge-org` (or statutory 6-year retention list).

## 6. Cost Impact
- **AI / LLM Spend:** `$0.00` (deterministic TypeScript) OR exact model + projected tokens/close vs. `PKR 380.60/close` ceiling (`metrics.md` §3).
- **Runtime / Storage / Migrations:** Marginal Workers/DO/Neon/R2 impact + explicit migration count (`0` new migrations preferred under deploy freeze).
- **Human Review Impact:** Expected change in ACCA review minutes (`<= 35 min` cap) and founder weekly minutes.

## 7. Verification Plan
- **Contract / Neon RLS tests:** `npm --prefix venture/product run test -- --project contract <file>`
- **Workers runtime tests:** `npm --prefix venture/product run test -- --project workers <file>`
- **Static & privacy gates:** `npm run typecheck`, `privacy-check.mjs --working-tree`, CI job wired in `.github/workflows/ci.yml`.
