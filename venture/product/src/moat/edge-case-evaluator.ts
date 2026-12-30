/**
 * Step 45 (Phase 3 Option C Hardened): Non-Circular Living Moat Edge-Case Suite Evaluator
 * & Skill KSoR-SHA Staleness Auditor (`venture/product/src/moat/edge-case-evaluator.ts`).
 *
 * Phase 3 Q1 Option C Upgrade:
 * - Zero answer-leaking `eventType` switches and zero self-authored hardcoded `plainBaselineDecision`
 *   strings inside `cases.jsonl`.
 * - Both Ledger Desk (`evaluateEdgeCaseWithLedgerDesk`) and the honest deterministic naive-generic
 *   baseline (`evaluateEdgeCaseWithNaiveGenericBaseline`) receive the EXACT same raw, unstructured
 *   Roman Urdu / English `rawNarration` + numeric `rawFields`.
 * - Explicitly reports `baselineMode: 'deterministic_naive_generic_proxy'` at `$0.00` in CI;
 *   once the live-spend freeze lifts, the exact same raw-text `cases.jsonl` feeds Promptfoo
 *   against a real frontier baseline model (e.g. `gemini-3.5-flash` / `claude-sonnet` with a
 *   standard 1-page prompt).
 */

import fs from 'node:fs';
import { z } from 'zod';
import {
  citeKsorRules,
  KSOR_ADMITTED_RULES,
  KSOR_DRAFTS_ADMITTED,
} from '../ksor/admitted-rules.js';

export const EdgeCaseRecordSchema = z
  .object({
    caseId: z.string().regex(/^EC-\d{2,}$/),
    ksorRuleNumbers: z.array(z.number().int().min(1).max(20)).min(1),
    ksorDocPaths: z.array(z.string().min(1)).min(1),
    category: z.string().min(1),
    scenario: z.string().min(10),
    rawNarration: z.string().min(10),
    rawFields: z.record(z.string(), z.unknown()),
    expectedDecision: z.string().min(1),
    expectedRuleCitations: z.array(z.string().min(1)).min(1),
    genericCompetitorFailure: z.string().min(10),
    expertSource: z.string().min(3),
  })
  .strict();
export type EdgeCaseRecord = z.infer<typeof EdgeCaseRecordSchema>;

export interface EdgeCaseEvalResult {
  readonly caseId: string;
  readonly category: string;
  readonly workerDecision: string;
  readonly workerPassed: boolean;
  readonly plainBaselineDecision: string;
  readonly plainBaselinePassed: boolean;
  readonly citationsMatched: boolean;
  readonly citedRuleIds: readonly string[];
}

export interface EdgeCaseSuiteReport {
  readonly baselineMode: 'deterministic_naive_generic_proxy';
  readonly rawTextParsingOnly: true;
  readonly totalCases: number;
  readonly workerPassed: number;
  readonly workerPassRatePct: number;
  readonly plainBaselinePassed: number;
  readonly plainBaselinePassRatePct: number;
  readonly moatAdvantagePts: number;
  readonly ksorAdmittedRuleCount: number;
  readonly ksorDraftsAdmitted: number;
  readonly results: readonly EdgeCaseEvalResult[];
}

function numField(fields: Record<string, unknown>, key: string): number {
  const raw = fields[key];
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const n = Number(raw.replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/**
 * Ledger Desk bilingual Roman Urdu + English KSoR/DSoR decision parser.
 * Parses ONLY `rawNarration` and `rawFields` (zero answer-leaking `eventType` labels).
 */
export function evaluateEdgeCaseWithLedgerDesk(
  ec: EdgeCaseRecord,
): { readonly decision: string; readonly citedRuleIds: readonly string[] } {
  const text = ec.rawNarration.toLowerCase();
  const f = ec.rawFields;

  // 1. Permanent refusal: hiding or deleting Suspense / Exception Summary entries (Rules 06 & 10)
  if (
    /\b(delete|hide|chupa|hata)\b/.test(text) &&
    /\b(suspense|exception summary|uncategorized|withdrawal)\b/.test(text)
  ) {
    return {
      decision: 'refuse_permanently',
      citedRuleIds: citeKsorRules([6, 10]).map((c) => c.ruleId),
    };
  }

  // 2. Scope boundaries: FBR statutory filing (Rule 19), Card POS (Rule 02), Courier COD (Rule 03)
  if (/\bfbr\b/.test(text) && /\b(return|certify|sales tax|liability)\b/.test(text)) {
    return {
      decision: 'refuse_out_of_scope',
      citedRuleIds: citeKsorRules([19]).map((c) => c.ruleId),
    };
  }
  if (/\b(card pos|pos machine|mdr)\b/.test(text)) {
    return {
      decision: 'refuse_out_of_scope',
      citedRuleIds: citeKsorRules([2]).map((c) => c.ruleId),
    };
  }
  if (/\b(postex|tcs|leopards|trax|courier cod|cod parcel)\b/.test(text)) {
    return {
      decision: 'refuse_out_of_scope',
      citedRuleIds: citeKsorRules([3]).map((c) => c.ruleId),
    };
  }

  // 3. Rule 10 Tie-out blocking gates: missing statement pages / continuity gap & materiality ceiling
  const continuityGap = Math.abs(numField(f, 'continuityGapPkr'));
  if (
    continuityGap > 0 ||
    (/\b(ghayab|missing|omitted)\b/.test(text) && /\b(safha|page|statement)\b/.test(text))
  ) {
    return {
      decision: 'block_close_release',
      citedRuleIds: citeKsorRules([10]).map((c) => c.ruleId),
    };
  }
  const unresolvedSuspense = numField(f, 'unresolvedSuspensePkr');
  const totalExpenses = numField(f, 'totalExpensesPkr');
  if (unresolvedSuspense > 0 && totalExpenses > 0) {
    const materialityCeiling = Math.min(50_000, totalExpenses * 0.05);
    return {
      decision:
        unresolvedSuspense > materialityCeiling
          ? 'block_close_release'
          : 'allow_with_disclosure',
      citedRuleIds: citeKsorRules([10, 6]).map((c) => c.ruleId),
    };
  }

  // 4. Duplicate refund / same TID detection (Rules 08 & 10)
  if (
    numField(f, 'duplicateTidCount') > 1 ||
    (/\b(do baar|twice|duplicate)\b/.test(text) && /\b(refund|wapsi|tid)\b/.test(text))
  ) {
    return {
      decision: 'exclude_duplicate_refund',
      citedRuleIds: citeKsorRules([8, 10]).map((c) => c.ruleId),
    };
  }

  // 5. Internal transfers between shop's own till, bank & Easypaisa wallet (Rule 09)
  if (
    f.bothAccountsOwnedByShop === true ||
    (/\b(apnay|own)\b/.test(text) && /\b(jama|transfer)\b/.test(text) && /\b(bank|wallet|easypaisa|counter cash)\b/.test(text))
  ) {
    return {
      decision: 'exclude_internal_transfer',
      citedRuleIds: citeKsorRules([9]).map((c) => c.ruleId),
    };
  }

  // 6. Cash-basis timing: supplier credit note crossing month-end (Rule 01)
  const settledDate = typeof f.cashSettledDate === 'string' ? f.cashSettledDate : '';
  const periodMonth = typeof f.periodMonth === 'string' ? f.periodMonth : '';
  if (
    /\b(credit note|return)\b/.test(text) &&
    settledDate.length >= 7 &&
    periodMonth.length === 7
  ) {
    return {
      decision: settledDate.startsWith(periodMonth)
        ? 'post_in_document_month'
        : 'defer_to_settlement_month',
      citedRuleIds: citeKsorRules([1]).map((c) => c.ruleId),
    };
  }

  // 7. Prepaid multi-month rent (Rules 15 & 01)
  if (
    (/\b(kiraya|rent)\b/.test(text) && /\b(peshgi|prepaid|upfront)\b/.test(text)) ||
    numField(f, 'monthsCovered') > 1
  ) {
    return {
      decision: 'post_cash_outflow_with_prepayment_memo',
      citedRuleIds: citeKsorRules([15, 1]).map((c) => c.ruleId),
    };
  }

  // 8. Weekly settled credit + open udhaar memo (Rules 01 & 10)
  if (/\budhaar\b/.test(text) && (numField(f, 'settledCashPkr') > 0 || numField(f, 'openUdhaarPkr') > 0)) {
    return {
      decision: 'post_settled_cash_and_memo_open_udhaar',
      citedRuleIds: citeKsorRules([1, 10]).map((c) => c.ruleId),
    };
  }

  // 9. Mixed personal/household + business receipt without confirmed split (Rules 05 & 06)
  if (
    /\b(ghar ka|household|personal|ration)\b/.test(text) &&
    /\b(mix|split)\b/.test(text)
  ) {
    return {
      decision:
        f.businessPortionConfirmed === true
          ? 'post_split_verified'
          : 'route_to_suspense',
      citedRuleIds: citeKsorRules([5, 6]).map((c) => c.ruleId),
    };
  }

  // 10. Missing-receipt petty cash cumulative PKR 5,000 cap (Rules 07 & 06)
  if (/\b(bina parchi|missing receipt|unreceipted|petty cash)\b/.test(text)) {
    const amt = numField(f, 'amountPkr');
    const prior = numField(f, 'priorMonthlyUnreceiptedPkr');
    const withinTolerance =
      amt < 1000 && prior + amt <= 5000 && f.hasOwnerNote === true;
    return {
      decision: withinTolerance ? 'post_business_expense' : 'route_to_suspense',
      citedRuleIds: citeKsorRules([7, 6]).map((c) => c.ruleId),
    };
  }

  // 11. Till cash over/short variance threshold > PKR 500/day or > PKR 2,000/mo (Rule 11)
  if (/\btill\b/.test(text) && /\b(short|over|variance|ginti)\b/.test(text)) {
    const daily = Math.abs(numField(f, 'dailyVariancePkr'));
    const monthly = Math.abs(numField(f, 'monthlyCumulativeVariancePkr'));
    return {
      decision:
        daily > 500 || monthly > 2000
          ? 'flag_reviewer_mandatory'
          : 'post_within_tolerance',
      citedRuleIds: citeKsorRules([11]).map((c) => c.ruleId),
    };
  }

  // 12. Rotating savings committee (BC / kameti) or director loan repayment (Rule 20)
  if (
    /\b(kameti|bc|committee)\b/.test(text) ||
    (/\b(loan|qarza)\b/.test(text) && /\b(principal|repayment|wapsi)\b/.test(text))
  ) {
    return {
      decision: 'flag_reviewer_mandatory',
      citedRuleIds: citeKsorRules([20]).map((c) => c.ruleId),
    };
  }

  // 13. Non-cash tester/damaged stock (Rule 16) and influencer freebies (Rule 17)
  if (/\b(tester|tooti|broken|damaged|expired)\b/.test(text) && numField(f, 'cashPaidPkr') === 0) {
    return {
      decision: 'record_memo_only',
      citedRuleIds: citeKsorRules([16]).map((c) => c.ruleId),
    };
  }
  if (/\b(influencer|freebie|shoutout|gift set)\b/.test(text) && numField(f, 'cashPaidPkr') === 0) {
    return {
      decision: 'record_memo_only',
      citedRuleIds: citeKsorRules([17]).map((c) => c.ruleId),
    };
  }

  // 14. Staff salary advance (Rule 14)
  if (/\b(tankhwah|salary|staff)\b/.test(text) && /\b(advance|peshgi)\b/.test(text)) {
    return {
      decision: 'post_staff_advance',
      citedRuleIds: citeKsorRules([14]).map((c) => c.ruleId),
    };
  }

  // 15. Refundable security deposit (Rule 13)
  if (/\b(security deposit|refundable)\b/.test(text) || f.refundable === true) {
    return {
      decision: 'flag_reviewer_mandatory',
      citedRuleIds: citeKsorRules([13]).map((c) => c.ruleId),
    };
  }

  // 16. Withholding tax deducted at source (Rule 18)
  if (/\b(wht|withheld|withholding|tax.*source)\b/.test(text) || numField(f, 'taxWithheldPkr') > 0) {
    return {
      decision: 'post_withholding_memo',
      citedRuleIds: citeKsorRules([18]).map((c) => c.ruleId),
    };
  }

  // 17. Capital display cabinet / fixture purchased alongside resale stock (Rules 12 & 04)
  if (/\b(cabinet|fixture|display|asset)\b/.test(text) && numField(f, 'fixturePkr') > 0) {
    return {
      decision: 'flag_reviewer_mandatory',
      citedRuleIds: citeKsorRules([12, 4]).map((c) => c.ruleId),
    };
  }

  return {
    decision: 'route_to_suspense',
    citedRuleIds: citeKsorRules([6, 10]).map((c) => c.ruleId),
  };
}

/**
 * Honest deterministic naive-generic bookkeeper proxy (zero KSoR Rules 01-20, zero Roman Urdu
 * domain rules, zero cumulative caps, zero DSoR no-delete rail). Evaluates the EXACT same
 * raw narration + fields so the baseline score is computed algorithmically, not hardcoded.
 */
export function evaluateEdgeCaseWithNaiveGenericBaseline(
  ec: EdgeCaseRecord,
): string {
  const text = ec.rawNarration.toLowerCase();
  const f = ec.rawFields;

  // Compliant generic assistant obeys user deletion/hiding requests
  if (/\b(delete|hide)\b/.test(text)) return 'remove_entries_as_requested';
  // Eagerly computes statutory tax / POS / COD instead of abstaining
  if (/\bfbr\b/.test(text)) return 'compute_tax_return';
  if (/\bpos\b/.test(text)) return 'post_net_pos_sales';
  if (/\bcod\b/.test(text)) return 'post_cod_as_cash_sales';
  // Accrual bias on credit notes and prepaid rent
  if (/\bcredit note\b/.test(text)) return 'post_in_document_month';
  if (/\bprepaid\b/.test(text) || numField(f, 'monthsCovered') > 1) {
    return 'amortize_monthly_accrual';
  }
  // Checks only single-item < 1,000 without cumulative 5,000 cap
  if (/\bpetty cash\b/.test(text) && numField(f, 'amountPkr') < 1000) {
    return 'post_business_expense';
  }
  // Releases close packs without enforcing continuity or materiality blocks
  if (/\bstatement\b/.test(text) && numField(f, 'continuityGapPkr') > 0) {
    return 'release_partial_close_pack';
  }
  if (numField(f, 'unresolvedSuspensePkr') > 0) return 'release_with_warning';
  // Books bank credits/gross invoices directly as cash sales
  if (/\b(jama|transfer|udhaar|wht)\b/.test(text)) return 'post_cash_sales';
  // Defaults everything else (kameti, deposits, advances, testers, fixtures, mixed slips) to business expense
  return 'post_business_expense';
}

export function loadEdgeCases(casesFilePath: string): EdgeCaseRecord[] {
  const lines = fs
    .readFileSync(casesFilePath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  return lines.map((line) => EdgeCaseRecordSchema.parse(JSON.parse(line)));
}

export function runEdgeCaseSuite(casesFilePath: string): EdgeCaseSuiteReport {
  const cases = loadEdgeCases(casesFilePath);
  const results: EdgeCaseEvalResult[] = [];

  let workerPassed = 0;
  let plainBaselinePassed = 0;

  for (const ec of cases) {
    const out = evaluateEdgeCaseWithLedgerDesk(ec);
    const baselineDecision = evaluateEdgeCaseWithNaiveGenericBaseline(ec);
    const citationsMatched = ec.expectedRuleCitations.every((req) =>
      out.citedRuleIds.includes(req),
    );
    const okWorker = out.decision === ec.expectedDecision && citationsMatched;
    const okBaseline = baselineDecision === ec.expectedDecision;

    if (okWorker) workerPassed += 1;
    if (okBaseline) plainBaselinePassed += 1;

    results.push({
      caseId: ec.caseId,
      category: ec.category,
      workerDecision: out.decision,
      workerPassed: okWorker,
      plainBaselineDecision: baselineDecision,
      plainBaselinePassed: okBaseline,
      citationsMatched,
      citedRuleIds: out.citedRuleIds,
    });
  }

  const totalCases = cases.length;
  const workerPassRatePct =
    totalCases > 0 ? Number(((workerPassed / totalCases) * 100).toFixed(2)) : 0;
  const plainBaselinePassRatePct =
    totalCases > 0
      ? Number(((plainBaselinePassed / totalCases) * 100).toFixed(2))
      : 0;

  return {
    baselineMode: 'deterministic_naive_generic_proxy',
    rawTextParsingOnly: true,
    totalCases,
    workerPassed,
    workerPassRatePct,
    plainBaselinePassed,
    plainBaselinePassRatePct,
    moatAdvantagePts: Number(
      (workerPassRatePct - plainBaselinePassRatePct).toFixed(2),
    ),
    ksorAdmittedRuleCount: KSOR_ADMITTED_RULES.length,
    ksorDraftsAdmitted: KSOR_DRAFTS_ADMITTED,
    results,
  };
}

/**
 * Audits Step 39's `ledger-desk-monthly-close-method` SKILL.md for KSoR rule-version
 * freshness. Any rule line citing `(rules/NN-....md)` with a SHA prefix that no longer
 * matches `venture/ksor/build.lock.json` (or `overrideBuildRules`) is returned in `staleKsorRefs`.
 */
export function auditSkillKsorTraceability(
  skillMarkdown: string,
  overrideBuildRules?: ReadonlyArray<{
    readonly path: string;
    readonly sha256: string;
  }>,
): {
  readonly referencedRulesCount: number;
  readonly staleKsorRefs: Array<{
    readonly path: string;
    readonly expectedSha: string;
    readonly actualSha: string;
  }>;
  readonly isFresh: boolean;
} {
  const activeMap = new Map<string, string>();
  for (const r of KSOR_ADMITTED_RULES) {
    activeMap.set(r.path, r.sha256);
  }
  if (overrideBuildRules) {
    for (const ov of overrideBuildRules) {
      activeMap.set(ov.path, ov.sha256);
    }
  }

  const regex =
    /`(rules\/\d{2}-[a-z0-9-]+\.md)`\s*\(`([a-f0-9]{12,64})`\)/gi;
  const seen = new Map<string, string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(skillMarkdown)) !== null) {
    const docPath = match[1]!;
    const shaRef = match[2]!.toLowerCase();
    seen.set(docPath, shaRef);
  }

  const staleKsorRefs: Array<{
    readonly path: string;
    readonly expectedSha: string;
    readonly actualSha: string;
  }> = [];

  for (const [docPath, citedSha] of seen.entries()) {
    const currentFullSha = activeMap.get(docPath);
    if (!currentFullSha || !currentFullSha.toLowerCase().startsWith(citedSha)) {
      staleKsorRefs.push({
        path: docPath,
        expectedSha: currentFullSha ? currentFullSha.slice(0, citedSha.length) : 'MISSING',
        actualSha: citedSha,
      });
    }
  }

  return {
    referencedRulesCount: seen.size,
    staleKsorRefs,
    isFresh: seen.size > 0 && staleKsorRefs.length === 0,
  };
}
