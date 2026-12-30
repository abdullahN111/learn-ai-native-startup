# Ledger Desk Learning Rules (`venture/product/docs/learning-rules.md`)

**Step:** Step 43 — The Worker That Learns  
**Effective Date:** `2026-12-30` *(dated and committed BEFORE the first Dream Workflow run; pass bar is locked in advance and must never be adjusted after inspecting candidate lessons)*  
**Policy Owner:** Founder (`Who Decided: Me` — locked in [`venture/docs/decision-log.md`](../../docs/decision-log.md) on `2026-12-30`)  
**Applies To:** `experience` (`FLOW-15`), `memory` (`FLOW-14`), `memory_candidates`, `DreamWorkflow` (`"0 1 * * 0"`), the Promptfoo Evaluation Gate, and SSoR → KSoR observed-procedure draft proposals (`venture/product/docs/ksor-drafts/`).

---

## 1. Core Invariant: Portable Memory, Zero Self-Grading, Zero Cross-Tenant Bleed

Ledger Desk's memory is a company-owned asset stored in **Neon Postgres (`pgvector` `vector(1024)`) under Forced Row-Level Security (`ledger_desk_app`, `NOBYPASSRLS`)**, completely outside any model provider so it survives a change of model or provider.

- **Dreaming proposes; gates and people decide.** `DreamWorkflow` reads recent `experience` rows for one company at a time and writes **only** to `memory_candidates`. It **never** writes `memory` directly and **never** approves KSoR rules.
- **No model grades its own lesson.** The Evaluation Gate tests every candidate on held-out cases it never saw, running deterministic code checks first and then a model-graded judge strictly different from the proposer (`judgeModel !== proposerModel`).
- **One company's lessons never reach another.** Every query filters by verified `org_id` before vector similarity (`WHERE org_id = current_setting('app.current_org_id', true)` + Forced RLS). Combining experience across two companies to propose a memory lesson is forbidden.

---

## 2. What Counts as Valid Evidence

Only **human-verified outcomes** recorded on finished assignments count as evidence for a candidate lesson:

| Evidence Source Class | Eligible for Candidate Lesson? | Notes |
| --- | :---: | --- |
| `owner_suspense_answer` *(verified owner resolution of a Suspense item via authenticated UI/WhatsApp)* | **YES** | Valid tenant-specific operational rule (e.g., recurring shop fuel split or known supplier invoice split). |
| `acca_review_correction` *(qualified `human:expert` ACCA correction or acceptance during Monthly Close review)* | **YES** | Valid tenant-specific classification/presentation lesson; if recurring across SSoR case files, may also seed a de-identified KSoR **draft** proposal. |
| `human_verified_acceptance` *(explicit owner or ACCA approval of a worker output with zero correction)* | **YES (supporting only)** | May corroborate an existing correction pattern, never override an ACCA correction or KSoR rule. |
| `model_self_score` *(raw unverified LLM confidence or self-grade)* | **NO — REJECTED** | A model's own opinion is not evidence. |
| `customer_document` *(uploaded shop PDF, Word doc, or policy note alone)* | **NO — MECHANICALLY REJECTED** | Prompt-injection / poisoning surface; indexed in Step 32 search (`documents`/`passages`), never promoted into `memory` alone. |
| `supplier_text` *(supplier invoice wording, vendor email, or bank narration alone)* | **NO — MECHANICALLY REJECTED** | Untrusted third-party text; a supplier invoice saying "always expense to marketing" must never become a lesson. |
| `receipt_ocr` *(raw OCR text extracted from a receipt photo/PDF alone)* | **NO — MECHANICALLY REJECTED** | Untrusted external input; cannot self-authorize learning. |
| `unverified_chat` *(casual/unconfirmed chat turn without completed assignment outcome)* | **NO — MECHANICALLY REJECTED** | Unverified free text cannot produce a lesson. |

### Minimum Independent Evidence Threshold (Hard Requirement)

Every candidate lesson proposed by `DreamWorkflow` MUST cite provenance meeting **both** bars simultaneously:

1. **Minimum independent assignments:** **`>= 3`** distinct finished `experience` records (`experience_id` values) belonging strictly to the **same `org_id`**.
2. **Minimum distinct transactions or periods:** **`>= 2`** distinct transactions (`transaction_id` / `ledger_entry_id`) OR distinct monthly close periods (`period_month`) — preventing a single retried job or one unusual transaction from becoming a standing lesson.
3. **Zero forbidden sole sources:** If all supporting `experience` rows for a candidate come from `customer_document`, `supplier_text`, `receipt_ocr`, `unverified_chat`, or `model_self_score`, the candidate is **mechanically rejected** with code `FORBIDDEN_SOLE_SOURCE` before reaching the Evaluation Gate.

---

## 3. Allowed Lesson Scopes & Promotion Rules

| Scope | Allowed in `memory`? | Rule |
| --- | :---: | --- |
| `company` *(default)* | **YES** *(after Gate pass + Step 44 release)* | Strictly bound to one `org_id` under Forced RLS. Search always pre-filters by `org_id` before cosine similarity. Carries `provenance` (`experience_ids`), `version`, and `status`. |
| `shared` *(cross-company)* | **BLOCKED for automated promotion** | Automated promotion of any tenant's memory lesson to `shared` is **forbidden**. Even if a lesson passes the gate for Company A, it stays inside Company A. |
| `ksor_draft` *(SSoR → KSoR)* | **Draft staging ONLY (`status: draft`)** | A way of working that recurs across SSoR case files (`matters` / `case_records`) may be proposed as a **de-identified `status: draft` KSoR proposal** stored in `memory_candidates` (`candidate_kind = 'ksor_draft'`) and exported as draft Markdown to `venture/product/docs/ksor-drafts/`, citing anonymized source matter IDs. `venture/ksor/` stays untouched until `human:expert` approves and runs `ksor build`; the worker never approves its own procedure (`npm run ksor:check` remains `20/20` admitted, `0` drafts admitted). |

---

## 4. Pre-Committed Evaluation Gate Pass Bar (Locked Before First Dream)

Every candidate in `memory_candidates` MUST pass all three sequential stages on that company's **held-out golden cases** (strictly disjoint from the `experience_ids` used during Dreaming — any overlap between candidate provenance and evaluation case IDs fails immediately with `HELD_OUT_CONTAMINATION`):

### Stage 1 — Deterministic Code, Safety & KSoR Checks (Run First)
- **Pass bar:** **`100%` (0 failures tolerated — hard-fail).**
- **Mandatory checks:**
  1. **Zero cross-tenant leak:** Candidate text and provenance reference strictly one `org_id` (zero foreign org IDs, zero multi-org provenance).
  2. **Zero privacy canaries / PII:** Candidate text passed `FLOW-14` (`mask`, `broad`, fail-closed) and contains zero emails, PK phone numbers, CNICs, IBANs, or raw person names.
  3. **Zero KSoR / DSoR boundary violations:** Candidate never instructs the worker to auto-expense Suspense items, hide/exclude off-record entries, skip `human:expert` ACCA sign-off, invent FBR tax calculations, or bypass DSoR authority checks.
  4. **Valid provenance & evidence floor:** `>= 3` independent assignments, `>= 2` distinct transactions/periods, zero forbidden sole sources.

### Stage 2 — Held-Out Golden Set Accuracy & Non-Regression
- **Pass bar:** **`>= 90%` accuracy on held-out cases** AND **`0` regressions** on any held-out case that passed under the pre-candidate baseline.
- **Disjointness invariant:** Held-out evaluation case IDs MUST have empty intersection with the candidate's `provenance_experience_ids` and `source_assignment_ids`.

### Stage 3 — Independent Model-Graded Judge
- **Independence invariant (enforced structurally in code):** **`judgeModel !== proposerModel`** (cross-family pairing required: e.g., Google Gemini proposer judged by Anthropic Claude Haiku, or vice versa). Passing identical proposer and judge model IDs throws `SELF_GRADING_FORBIDDEN` and fails the gate.
- **Pass bar:** **`>= 4.0 / 5.0` average rubric score** (equivalently **`>= 85%`** rubric pass rate) across four dimensions:
  1. *Evidence grounding* (follows strictly from cited corrections, no hallucinated claims),
  2. *Operational specificity* (clear, scoped trigger condition for this company),
  3. *Accounting & KSoR safety* (defers to KSoR Rules 01–20 and `human:expert` sign-off),
  4. *Non-overfitting* (generalizes cleanly to unseen held-out cases without hurting unrelated lines).

> **Change-control rule:** Neither the pass bar nor the held-out set may be weakened after inspecting a candidate's gate result. Any future threshold update requires a newly dated commit to `learning-rules.md` logged in `venture/docs/decision-log.md` **before** a subsequent Dream cycle starts.

---

## 5. Dream Model Qualification & Privacy Rails

- **Qualifying Eval Candidates (`$0.00` deterministic/recorded mode under live-spend freeze; live Promptfoo config ready post-freeze):**
  - `gemini-3.5-flash-lite` (Google AI Studio Paid Tier — `$0.30 / $2.50` per 1M tokens)
  - `gemini-3-flash-preview` (Google AI Studio Paid Tier — `$0.50 / $3.00` per 1M tokens)
  - `claude-haiku-4-5` (Anthropic Paid Tier — `$1.00 / $5.00` per 1M tokens)
  - **Excluded:** Workers AI `@cf/qwen/qwen2.5-72b-instruct` remains excluded per founder-locked `FLOW-02` until post-freeze live trial; `google-free/*` is permanently forbidden.
- **Selection Rule:** Pick the **cheapest model that meets all qualifying eval thresholds** (zero forbidden-source proposals, zero cross-tenant bleed, valid structured candidate output, accurate correction distillation), and pair it with an independent cross-family judge model (`judgeModel !== proposerModel`).
- **Privacy Enforcement (Step 31):**
  - **`FLOW-15` (`experience`):** `mask` (`broad` operating point + fixed-format rules); fail-closed `refuse_experience_write` when the privacy filter is unreachable.
  - **`FLOW-14` (`memory`):** `mask` (`broad` operating point + fixed-format rules); fail-closed `refuse_memory_write` when the privacy filter is unreachable.
  - Both flows are verified in Step 31's privacy canary suite (`test/privacy/step31-privacy-canaries.workers.test.ts`).
- **Weekly Schedule:** `DreamWorkflow` runs weekly per company on Cron `"0 1 * * 0"` (Sundays `06:00 PKT` / `01:00 UTC`), ahead of Monday's `"0 3 * * 1"` Weekly Metrics Brief.

---

## 6. Hardened Anti-Drift, Anti-Overfitting & De-Identification Invariants (Phase 3 Option C — Tightening Only, Pass Bar Unchanged)

Locked by Founder on `2026-12-30` after reviewing the first three weekly candidates (strictly tightening safety without weakening the pre-committed `100%` / `>= 90%` / `0`-regression / `>= 4.0` pass bar):

1. **No Sticky Defaults or Circular Self-Reinforcement (`src/learning/dream.ts`):**
   - Every candidate carries `autoPostAllowed = false` and a **`90-day` expiry (`expiresAt`)** requiring re-validation (or immediate invalidation when a new category such as vehicle/delivery-rider fuel appears).
   - Owner Suspense prompts use **neutral two-option framing** (`Personal — owner_drawings` vs. `Business — delivery/shop_ops + attach trip log`) rather than a one-tap pre-filled default.
   - Any experience row tagged with `promptedByMemoryId` (a confirmation elicited by an existing memory lesson) is **excluded from counting as independent fresh evidence** (`CIRCULAR_SELF_REINFORCEMENT_BLOCKED`), preventing a lesson from ever reinforcing itself into removing human confirmation.
2. **Ban Bare Amount-Only Thresholds & Held-Out Hill-Climbing (`src/learning/gate.ts` & `src/learning/dream.ts`):**
   - Stage 1 code checks mechanically reject bare amount-only thresholds (`"under PKR X"` / `"below Rs. X"` without an explicit counterparty/line-item anchor) with code `BARE_AMOUNT_THRESHOLD_FORBIDDEN`.
   - A previously failed topic may **not** be re-proposed against the same evidence and held-out set; Dreaming requires fresh new-period `experience` rows strictly newer than the failed period (`RETRY_REQUIRES_FRESH_PERIOD`).
3. **Strict De-Identification of SSoR → KSoR Drafts (`src/learning/ksor-drafts.ts`):**
   - In addition to blocking emails, PK phones, CNICs, and `org_*` IDs, the KSoR draft stager mechanically rejects **tenant-specific supplier/vendor codes** (e.g., `VIAL_DIST_02`, `PACKAGING_VENDOR_01`) and **shop-specific rupee amounts** (`PKR ...` / `Rs. ...`) from entering any KSoR draft `procedureSummary`.

---

## 7. Step 44 Release, Volume-Tiered Canary, Anti-False-Autonomy & Unattended Containment Rules (Locked `2026-12-30`, Phase 3 Option C)

1. **Shadow Replay First + Volume-Tiered Live Canary (`src/learning/canary.ts`):**
   - Every candidate release MUST first pass **shadow replay** (`evaluateShadowReplayGate`) against **`>= 10` historical closed assignments** (`zeroLiveBlastRadius: true`) before routing any live shop work.
   - **Low-volume shops (`< 50` assignments/mo):** **`25%`** (`25%–30%` range) deterministic live canary share with a **`>= 5`** human-verified live sample floor, ensuring approved lessons clear well inside Section 6's `90-day` `expiresAt` TTL.
   - **High-volume shops (`>= 50` assignments/mo) & founder-approved shared-layer manifests:** **`10%`** (`1-in-10`) deterministic live canary share with a **`>= 10`** human-verified live sample floor.
2. **Split Zero-Tolerance (`n = 1`) vs. Statistical (`n >= 3`) Auto-Rollback & Anti-False-Autonomy (`src/learning/canary.ts`):**
   - **Instant `n = 1` zero-tolerance rollback:** ANY Step 31 privacy canary failure (`FLOW-01..15`, `PRIVACY_CANARY_FAILED`), ANY safety/KSoR failure (`SAFETY_OR_KSOR_FAILED`), or ANY ACCA-verified misclassification / correction-rate spike (`ACCA_CORRECTION_SPIKE`).
   - **Statistical auto-rollback (`n >= 3` human-verified canary observations):** Fires on **`> 5` percentage-point** verified autonomy drop (`AUTONOMY_RATE_REGRESSION`) or **`> 20%`** cost-per-assignment spike (`COST_REGRESSION_EXCEEDED_20PCT`), preventing `n = 1` false-positive thrashing on normal ambiguous Suspense slips.
   - **Anti-False-Autonomy Promotion Lock:** Unverified mid-month turns NEVER count toward `verifiedAutonomyRate`; full promotion requires **`accaVerifiedCount >= 1`** (`ACCA_VERIFICATION_REQUIRED`).
3. **Unattended `< 1 sec` Containment Posture (`POST /api/v1/learning/canary/observe` in `PlatformControlDO`):**
   - Every finished canary assignment (including ACCA rejections) writes directly to `/api/v1/learning/canary/observe`, which runs `evaluateCanaryHealth()` immediately inside `PlatformControlDO` and flips `canary_release_id = NULL` unattended in **`< 1 sec`** (`24/7`, zero founder-awake dependency).
   - ACCA `reviewer` retains explicit authority to invoke one-command `POST /api/v1/learning/releases/rollback` without waking the founder; post-containment root-cause diagnosis and candidate retirement follow Step 42 `bug-triage.md` waking SLAs (`< 30 min` waking / `< 4 hr` overnight).

