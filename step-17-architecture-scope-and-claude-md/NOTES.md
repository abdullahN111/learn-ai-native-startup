# Step 17: Architecture, Scope and CLAUDE.md — Notes

**Done when:** Done when Ledger Desk has one chosen MVP slice, a complete `architecture.md`, a hand-written `spec.md` with at least 8 failure cases, an updated `CLAUDE.md` (<120 lines), `scope.md` (with at least 5 excluded features + 1 refused idea), `data-permission.md`, and my slice decision logged in `decision-log.md` before writing Step 18 code.

---

## Candidate Slices (Founder Draft — Before AI Critique)

1. **Slice A — Monthly Cash-Basis Close Pack *(Chosen lean candidate)*:**
   - **Paid outcome:** Turn a shop's monthly redacted JazzCash/IBFT statement + notebook/cash entries into a reconciled 1-page v2 Monthly Close Pack PDF with duplicates excluded, owner drawings & internal transfers separated from expenses, and unclear items held as `"Pending N Answer"` for owner confirmation before final sign-off.
   - **Leaves out:** Live bank/wallet API syncing, inventory/SKU tracking, payroll/wages, FBR tax filing, invoicing, and daily real-time bookkeeping.

2. **Slice B — Weekly Expense & Duplicate Check:**
   - **Paid outcome:** Once a week, scan wallet + notebook entries, flag duplicate matches and unclear expenses, and send a short WhatsApp summary of operating cash out.
   - **Leaves out:** Full monthly close pack PDF, ACCA reviewer sign-off workflow, counter cash/COD sales reconciliation, and non-operating transfer tracking.

3. **Slice C — Full Shop Ledger + Tax & Inventory Suite:**
   - **Paid outcome:** Monthly close pack plus SKU stock/COGS tracking, *udhaar* (customer credit) ledger, staff payroll, and FBR tax summary.
   - **Leaves out:** Multi-branch accounting and automated bank feeds.

---

## What I Did

1. **Chose Slice A & logged it (`venture/docs/decision-log.md`):** After critiquing all 3 candidates against `idea-gate.md`, `solution-concept.md` (v2), `review-contract.md`, and all 20 `stable` KSoR rules (`venture/ksor/build.lock.json`), confirmed **Slice A — Monthly Cash-Basis Close Pack** (`Who Decided: Me`) with two tightenings:
   - Narrowed the payroll exclusion to **payroll *processing*** (salary runs, payslips, tax/EOBI filings) so paid cash staff wages & advances remain governed by approved **KSoR Rule 14**.
   - Kept daily real-time reconciliation out while explicitly including **`record_expense`** (Step 18, receipt photo in R2) and **`ask_books`** (Step 21, cited read-only Q&A) so both Universal AI Application faces share one core.
2. **Grew `venture/product/CLAUDE.md` (`55` lines — well under the `120`-line cap):** Captured Slice A, pinned stack & `gemini-3.5-flash-lite` economy default, one-core/two-faces + KSoR/SSoR/DSoR architecture patterns, avoided dependencies, accepted trade-offs, Step 16 lasting technical lessons, commands, and a "never" list with 1-line reasons and links to longer docs (`venture/product/AGENTS.md` points Codex to it).
3. **Sketched & completed `venture/product/docs/architecture.md`:** Drew the initial boxes-and-arrows sketch first, reviewed four co-founder architectural catches before approval, and completed the 4-layer Universal AI Application table + book's 6-layer / 3-governed-records mapping with `slice` vs. `later` and step numbers:
   - Corrected the **SSoR vs. DSoR** swap from my initial sketch (SSoR tracks append-only close case files in `matters`/`case_records`; DSoR acts as the governed door `src/dsor/` to the customer's active ledger & R2 receipts with `native-neon`, `fake`, and Step 45 QBO/Xero adapters).
   - Added the explicit **memory-never-decides** rail, completed **Face 2** (MCP App review screen + Tasks/Events), and added **R2**, Queues/Cron, Privacy Filter Container, Workers AI/`pgvector`, and external systems behind `src/dsor/`.
4. **Drafted `venture/docs/scope.md` & refused a tempting feature:** Listed 8 tempting excluded features with evidence/governance reasons, established a 4-gate **Evidence Rule**, applied it to **refuse Automated live JazzCash / Easypaisa bank-feed syncing** (`0 / 6` pilot pull, no self-serve read-only SME OAuth API, violates Step 15 freeze), and logged the refusal in `venture/docs/decision-log.md`.
5. **Hand-wrote `venture/product/spec.md` & revised it to 13 failure cases:** Drafted the initial 8-case spec by hand, ran a read-only review against Lesson 33.2 and `venture/ksor/knowledge/rules/`, and revised it verbatim to **13 failure cases** aligned with KSoR Rules 06, 07, 08, 10, 11, and 20, exact integer/decimal PKR, all 6 tools, and explicit refusals (zero KSoR contradictions, zero draft rules relied on).
6. **Created session templates & pilot data permission (`venture/product/docs/sessions/` + `venture/docs/data-permission.md`):** Built `template.md` and an empty `log.md` for Step 18+ sessions, plus `data-permission.md` covering data categories, storage/Paid-Tier privacy gate, least-access rules, retention/deletion rights, a ready-to-send pilot permission request, and strictly anonymized placeholders (`PILOT-01` automated MVP permission honestly marked pending).
7. **Defended the MVP scope against 3 co-founder challenges (`venture/docs/scope.md` §5 + `decision-log.md`):** Argued out all three tempting additions — (1) lightweight *Udhaar* & stock tracker, (2) daily 9 PM WhatsApp cash digest + real-time unmatched-transfer alerts, and (3) AI-only `PKR 1,500/mo` tier + owner "Exclude / Hide Item" toggle (**toggle permanently refused as a hard rail**) — and recorded 3 Pilot Questions to watch in Steps 26–27.

---

## Dr. Gilsdorf Review Rounds

### Round 1 Review (`2026-12-22` — Pre-Polish Audit)
- **Correctness — `9.2 / 10`:**
  - *Evidence:* All 9 Step 17 files present; `venture/product/CLAUDE.md` is `55` lines (`< 120`); `venture/product/spec.md` covers all 6 tools, explicit refusals, and `13` failure cases (`≥ 8`) with zero contradictions against all 20 `stable` rules in `venture/ksor/build.lock.json`; `architecture.md` maps both the 4 Universal AI Application layers and the book's 6 layers with `slice`/`later` tags and step numbers; `scope.md` lists `8` excluded features (`≥ 5`), a 4-gate Evidence Rule, `1` formal Evidence Rule refusal (live bank feeds), and `3` Co-Founder Scope Defence refusals — all logged in `decision-log.md` (`Who Decided: Me`).
  - *Gaps caught in Round 1:*
    1. `venture/product/docs/architecture.md` §4 DSoR operation names (`import_statement_batch`, `resolve_suspense_item`) did not explicitly show their 1-to-1 mapping to `spec.md`'s 6 tool names (`start_close`, `record_owner_answer`, etc.).
    2. `venture/docs/scope.md` §3 Gate 1 (`≥ 3` distinct pilot shops or `100%` blocker on `PILOT-01`–`PILOT-03`) had a minor wording mismatch with §5's `≥ 2–3` paying-shop renewal threshold.
    3. `venture/product/CLAUDE.md` did not yet link `../docs/data-permission.md` or explicitly name the permanent hard-rail refusal of any "Exclude / Hide Item" toggle from the scope defence.
- **Safety, Tenant Isolation & Privacy — `9.7 / 10`:**
  - *Evidence:* Read-only regex scan across all 9 Step 17 files returned `ZERO_SECRET_OR_PII_HITS`; `git status --short` confirmed zero academy-owned files touched and zero real `PILOT-01` names, phone numbers, or PKR financials committed; `data-permission.md`, `architecture.md`, and `CLAUDE.md` all enforce Better Auth + DB role re-check, Neon Forced RLS (`NOBYPASSRLS`), `src/dsor/` port isolation, Paid-Tier/redaction gating (`Used to improve our products: No`), and permanent refusal of deleting/hiding Suspense items.
- **Clarity for a Reader — `9.3 / 10`:**
  - *Evidence:* Concise tables and 1-line reasons across `CLAUDE.md`, `architecture.md`, `scope.md`, `data-permission.md`, and `decision-log.md`; founder's original sketch and honest architectural corrections are transparently preserved. Deducted for the `spec.md` ↔ `architecture.md` operation mapping gap and two minor paste-stripped comparison symbols in `spec.md` (`( 35 min review cap)` and `;  Rs. 1,000`).

### Round 2 Review (`2026-12-22` — Post-Fix Final Check)
- **Correctness — `9.7 / 10`:** Added explicit 1-to-1 `spec.md` tool-to-DSoR mapping in `venture/product/docs/architecture.md` §4, harmonized the Evidence Rule consistently at **`≥ 2` paying shops** across `venture/docs/scope.md` (§§3–5) and `venture/docs/decision-log.md`, restored the two paste-stripped symbols (`≤ 35 min` and `≥ Rs. 1,000`) in `venture/product/spec.md` with founder approval, and added `../docs/data-permission.md` + the permanent "Exclude / Hide Item" toggle refusal to `venture/product/CLAUDE.md` (`55` lines). Re-verified `ZERO_SECRET_OR_PII_HITS` and clean `git status`.
- **Safety, Tenant Isolation & Privacy — `9.8 / 10`:** Zero secrets, zero PII, zero customer financial data across all 9 files; every rail (tenant auth, Forced RLS, DSoR Section 21 pipeline, Paid-Tier LLM gate, no-delete Suspense hard rail) aligns consistently across `CLAUDE.md`, `architecture.md`, `spec.md`, `scope.md`, and `data-permission.md`.
- **Clarity for a Reader — `9.7 / 10`:** Every Step 17 artifact cross-links cleanly with matching tool names, KSoR rule numbers, `≤`/`≥` thresholds, and a single `≥ 2` paying-shop evidence rule throughout.

**Still open / could not verify automatically:**
- **Direct human ACCA review of `spec.md`:** All 13 failure cases were verified against our ACCA Domain Reviewer's already-signed `stable` KSoR Rules 01–20 (`venture/ksor/build.lock.json`), but direct human ACCA review of `spec.md` itself is scheduled alongside Step 15 Trigger 4.
- **`PILOT-01` automated MVP data permission:** Ready-to-send request is drafted in `venture/docs/data-permission.md` §3; redacted written reply for automated MVP software processing remains pending until Step 15 Triggers 3 & 4 clear (no real `PILOT-01` data enters Step 18–20 software before permission is logged).

---

## What I Would Do Differently
I would verify the exact SSoR vs. DSoR definitions and review all 20 KSoR rule thresholds (especially Rules 06, 07, 08, and 10) *before* sketching `architecture.md` and drafting `spec.md`, so I don't mix up record responsibilities or miss small-receipt tolerances on the first pass.

---

## Practice Questions (Unassisted)
- **Score:** **10 / 10** (answered all 10 questions solo without AI before opening `<details>`)
- **Domains of misses:** None (`0` misses).

---

## Reflection
- **What I learned:** Keeping one small MVP slice (Slice A) and refusing feature creep early protects both our ACCA review cap (≤ 35 min / PKR 1,200) and our core trust rails.
- **What was hard and how I got past it:** Pushing back on tempting ideas from our own Step 14 feedback (*udhaar* tracking, daily digests, and an AI-only tier); I got past it by testing each one against our actual rails, `review-contract.md`, and cleared-cash rule.
- **What I will learn next on my own:** Turning this blueprint into working product code in Step 18 — starting with the durable `Pi Durable` worker, `onWake` hibernation, and `src/dsor/` port.

---

## Submission Checklist

- [x] Your fork is synced with the academy repo *(confirmed by founder)*
- [x] This step's work is committed in `venture/`, with your notes in `step-17-architecture-scope-and-claude-md/NOTES.md` *(committed at `772457e`)*
- [x] No secrets, no real person's personal details and no customer data are committed *(verified via `2026-12-22` scan across all 9 Step 17 files: `ZERO_SECRET_OR_PII_HITS`)*
- [x] `venture/product/CLAUDE.md` records the architecture decisions with their reasons *(`55` lines `< 120`, with `venture/product/AGENTS.md` pointing Codex to it)*
- [x] `docs/architecture.md` maps the product onto the four layers and the book's six, with both faces calling one core and each part marked slice or later
- [x] The architecture names the three records: the KSoR rules the slice uses, what a case file (SSoR) holds, and the DSoR door's operations, checks, adapter for the slice and the customer systems that could replace it later
- [x] `scope.md` says what the MVP does and doesn't, with an evidence rule *(`8` excluded features + 4-gate Evidence Rule at `≥ 2` paying shops)*
- [x] One feature idea was refused because the scope's evidence rule was not met, with the reason in the decision log *(Automated live JazzCash/Easypaisa bank-feed syncing refused + 3 co-founder scope-defence refusals logged)*
- [x] `spec.md` has at least eight failure cases, written before any product code *(`13` failure cases aligned with KSoR Rules 06, 07, 08, 10, 11, 20; written before Step 18 code)*
- [x] `data-permission.md` lists the data the slice touches, with pilot customers' written permission (redacted) or the pending requests
- [x] `NOTES.md` starts with your "Done when" sentence, and records what you did, your Gilsdorf grades with their evidence, and what you would do differently
- [x] **Practice questions:** your score out of ten and the domains of any misses are in `NOTES.md`, from answering the ten questions on your own before opening the answers *(`10 / 10`; `0` misses)*
- [x] **Decision log:** this step's main decision is in `venture/docs/decision-log.md`, with the options you weighed and who decided it; the step's main decision is yours, made before your AI argued the other side *(Slice A + bank-feed refusal + 3 scope-defence refusals logged with `Who Decided: Me`)*
- [x] **Reflection:** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [x] Tagged `step-17-done` and pushed *(verified `step-17-done` on `origin` at `772457e`)*
