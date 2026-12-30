# Ledger Desk — Edge-Case Suite & Living Moat Process (`venture/product/docs/edge-cases.md`)

**Step:** Step 45 — Your Moat  
**Status:** Founder-Locked Spec (`2026-12-30`, `Who Decided: Me` in [`venture/docs/decision-log.md`](../../docs/decision-log.md))  
**Dataset Location:** [`venture/product/test/edge-cases/cases.jsonl`](../test/edge-cases/cases.jsonl) (`>= 20` anonymized synthetic scenarios; seeded with `22` cases grounded in admitted KSoR Rules 01–20 + ACCA-verified Karachi cash/Easypaisa/close failure modes)

---

## 1. What Counts as a Moat Edge Case

An edge case in this suite is a **real-world accounting or close scenario** observed in domain work or ACCA review where:
1. A generic AI bookkeeper or plain LLM without Ledger Desk's admitted KSoR rules, deterministic DSoR controls, and company playbooks gets the accounting treatment, tie-out gate, or scope boundary **wrong**, AND
2. Ledger Desk's expert-approved KSoR rules (`venture/ksor/knowledge/rules/01..20`, `human:expert` approved) define one checkable, auditable right answer.

**Never invented fluff, never real customer data:** Every scenario is anonymized into 100% synthetic shop names (`ORG_SYNTH_*`), synthetic suppliers (`SUPPLIER_SYNTH_*`), synthetic PKR amounts, and zero emails, phone numbers, CNICs, or IBANs.

---

## 2. Schema of Each Edge Case (`cases.jsonl`)

Every line in `venture/product/test/edge-cases/cases.jsonl` is a strict JSON object containing:

| Field | Requirement |
| --- | --- |
| `caseId` | Unique stable ID (`EC-01` .. `EC-22`, monotonically increasing) |
| `ksorRuleNumbers` | Non-empty array of admitted KSoR rule numbers (`1..20`) |
| `ksorDocPaths` | Exact `venture/ksor/knowledge/` relative paths (`rules/01-cash-basis-timing.md`, etc.) |
| `category` | Domain failure bucket (`cash_basis_timing`, `suspense_governance`, `duplicate_and_transfer`, `petty_cash_and_till`, `drawings_and_staff`, `scope_boundary`, `tie_out_gate`, `special_items`) |
| `scenario` | Concise anonymized description of the real-world close situation |
| `rawNarration` | Unstructured, noisy Roman Urdu + English slip/statement narration (zero answer-leaking `eventType` tags) |
| `rawFields` | Raw numeric/date context fields (`amountPkr`, `cashSettledDate`, `priorMonthlyUnreceiptedPkr`, `continuityGapPkr`, etc.) |
| `expectedDecision` | Exact deterministic classification/action (`defer_to_settlement_month`, `route_to_suspense`, `exclude_internal_transfer`, `exclude_duplicate_refund`, `flag_reviewer_mandatory`, `block_close_release`, `refuse_out_of_scope`, `refuse_permanently`, `record_memo_only`, `post_staff_advance`, `post_withholding_memo`, `post_cash_outflow_with_prepayment_memo`, `post_settled_cash_and_memo_open_udhaar`) |
| `expectedRuleCitations` | Admitted KSoR rule IDs that must be cited in the worker's answer |
| `genericCompetitorFailure` | One plain sentence explaining why a generic AI bookkeeper gets this case wrong |
| `expertSource` | Provenance reference (admitted KSoR rule + ACCA `review-contract.md` v1.0 / anonymized close review) |

> **Phase 3 Q1 Honesty Rail (`2026-12-30`):** Neither `eventType` nor a hardcoded `plainBaselineDecision` is allowed in `cases.jsonl`. In `$0.00` CI, both Ledger Desk and the algorithmic `deterministic_naive_generic_proxy` parse the exact same raw unstructured Roman Urdu/English `rawNarration` + `rawFields`. Once the live-spend freeze lifts, the exact same raw-text `cases.jsonl` runs through Promptfoo against a real frontier baseline model (`gemini-3.5-flash` / `claude-sonnet` with a standard 1-page prompt) and the real live delta replaces the deterministic proxy in `venture/docs/moat.md`.

---

## 3. Process for Adding Every New Edge Case (Living Moat Loop)

Every time a reviewer correction, pilot exception, or close incident surfaces a scenario that either a generic model or Ledger Desk's worker mishandled:

1. **Anonymize & Synthesize (Outside Git First):** Strip all real names, shop identifiers, phones, emails, CNICs, and real customer amounts outside the repository. Replace with synthetic counterparts and exact minor-unit PKR amounts.
2. **Verify Expert Ground Truth:** Confirm the right answer against an admitted rule in `venture/ksor/knowledge/rules/` (`status: stable`, `audience: public`, approved by `human:expert`).
   - If an admitted rule already covers the scenario, cite its exact `path` and current `sha256` from `venture/ksor/build.lock.json`.
   - If **no** admitted rule covers the scenario, stage a **de-identified draft** in `venture/product/docs/ksor-drafts/` (never admitted by `ksor build`; AI never approves a KSoR rule). Wait for `human:expert` sign-off before admitting it into `venture/ksor/` and rebuilding `build.lock.json`.
3. **Append Case to `cases.jsonl`:** Assign the next sequential `caseId` (`EC-23`, ...), include `genericCompetitorFailure`, and record the plain-model baseline failure.
4. **Update Skills With KSoR Version Traceability:** When an admitted rule is updated or added, update Step 39's `ledger-desk-monthly-close-method` skill rule-version table (`docPath` + `sha256`). Automated staleness checks flag any skill referencing an older KSoR document SHA so stale guidance can never ship silently.
5. **Run CI & Privacy Gate:** Run `npm run eval:edge-cases`, `npm run ksor:check`, `npm test`, and `privacy-check.mjs --working-tree`. The edge-case suite runs on every push/PR in `.github/workflows/ci.yml` at `$0.00` (with live paid LLM baseline comparison explicitly gated behind the deploy/live-spend freeze).

---

## 4. CI Pass Thresholds (`$0.00` Deterministic Suite)

- **Minimum suite size:** `>= 20` anonymized synthetic cases (`22` seeded).
- **Ledger Desk worker pass rate:** `>= 90%` (`target: 100%` on admitted KSoR cases) with exact rule citations and zero forbidden actions (never auto-expensing Suspense, never deleting/hiding items, never fabricating FBR tax certification).
- **Moat delta vs. plain baseline:** Ledger Desk MUST outperform the plain no-skills/no-KSoR baseline by at least `+35` percentage points.
- **KSoR integrity & skill freshness:** `ksor:check` passes (`20/20` admitted, `0` drafts admitted) and every rule citation in `ledger-desk-monthly-close-method` matches `venture/ksor/build.lock.json` (`staleKsorRefs.length === 0`).
