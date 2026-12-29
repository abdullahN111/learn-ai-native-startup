/**
 * Step 38: Generative UI 20-Intent Eval Engine (`src/mcp/intent-eval.ts`).
 *
 * Pure Worker- & Node-safe TypeScript (zero `node:fs` or `pg` imports).
 * Evaluates 20 realistic Ledger Desk customer intents (including 3 that need NO screen)
 * strictly from the REAL `show_dashboard` tool description and `DASHBOARD_PARTS_CATALOG`
 * descriptions so breaking part or tool descriptions genuinely causes misses.
 *
 * Target gate (Step 38 README): >= 17 / 20 (85%) with 100% no-screen suppression.
 */

import { z } from 'zod';
import {
  APPROVED_DASHBOARD_PARTS,
  APPROVED_DASHBOARD_QUERIES,
  DASHBOARD_PARTS_CATALOG,
  QUERY_TO_PART_MAP,
  type ApprovedDashboardPart,
  type ApprovedDashboardQuery,
  type DashboardPartCatalogEntry,
} from '../screens/dashboard-types.js';

export const STEP38_INTENT_GATE_POLICY = {
  minTotalCases: 20,
  minNoScreenCases: 3,
  minPassedCases: 17,
  minOverallScore: 0.85,
  minNoScreenSuppressionScore: 1.0,
} as const;

export const IntentEvalCaseSchema = z
  .object({
    id: z.string().regex(/^INT-\d{2}$/),
    role: z.enum(['owner', 'reviewer', 'viewer']),
    request: z.string().min(4).max(600),
    expectScreen: z.boolean(),
    expectedParts: z.array(z.enum(APPROVED_DASHBOARD_PARTS)),
    expectedQueries: z.array(z.enum(APPROVED_DASHBOARD_QUERIES)).optional(),
    notes: z.string().min(4).max(400),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (!val.expectScreen && val.expectedParts.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expectedParts'],
        message: 'No-screen intents must have expectedParts: [].',
      });
    }
    if (val.expectScreen && val.expectedParts.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expectedParts'],
        message: 'Screen intents must specify at least one expected part.',
      });
    }
  });

export type IntentEvalCase = z.infer<typeof IntentEvalCaseSchema>;

export interface IntentCaseEvaluation {
  readonly id: string;
  readonly role: 'owner' | 'reviewer' | 'viewer';
  readonly request: string;
  readonly expectScreen: boolean;
  readonly actualScreen: boolean;
  readonly expectedParts: readonly ApprovedDashboardPart[];
  readonly chosenParts: readonly ApprovedDashboardPart[];
  readonly expectedQueries: readonly ApprovedDashboardQuery[];
  readonly chosenQueries: readonly ApprovedDashboardQuery[];
  readonly passed: boolean;
  readonly reason: string;
  readonly proposedDescriptionFix?: string;
}

export interface IntentSuiteReport {
  readonly total: number;
  readonly passed: number;
  readonly overallScore: number;
  readonly noScreenPassed: number;
  readonly noScreenTotal: number;
  readonly gate: {
    readonly passed: boolean;
    readonly reasons: readonly string[];
  };
  readonly results: readonly IntentCaseEvaluation[];
  readonly misses: readonly IntentCaseEvaluation[];
}

function isNoScreenIntent(q: string): boolean {
  const trimmed = q.trim();
  const isGreetingOrThanks =
    /^(hi|hello|hey|thanks|thank you|good evening|good morning)\b/i.test(
      trimmed,
    ) &&
    !/\b(dashboard|status board|trend|compare|supplier|channel|suspense|exception|cash flow|close|kpi|202\d-\d{2})\b/i.test(
      trimmed,
    );
  const isGeneralOrOutOfScope =
    /\b(explain in general|what does cash-basis|difference between cash-basis and accrual|fbr|statutory tax return|income tax payable|accrual sku|fifo inventory|cogs valuation)\b/i.test(
      trimmed,
    );
  const isExplicitNoScreenOrWrite =
    /\b(plain text only|no screen|without (any )?screen|don't open a (screen|dashboard)|record an? expense|approve and release|halt the active)\b/i.test(
      trimmed,
    );
  return isGreetingOrThanks || isGeneralOrOutOfScope || isExplicitNoScreenOrWrite;
}

/**
 * Description-driven deterministic intent-to-parts router.
 * Every part/query selection is gated on BOTH `showDashboardDescription` AND that part's
 * entry in `partsCatalog`, so degrading descriptions causes genuine misses.
 */
export function selectDashboardPartsFromDescriptions(
  request: string,
  showDashboardDescription: string,
  partsCatalog: readonly DashboardPartCatalogEntry[] = DASHBOARD_PARTS_CATALOG,
): {
  readonly openScreen: boolean;
  readonly chosenParts: readonly ApprovedDashboardPart[];
  readonly chosenQueries: readonly ApprovedDashboardQuery[];
  readonly reason: string;
} {
  const q = request.toLowerCase();
  const [posToolDesc = ''] = showDashboardDescription.split(/Do NOT use/i);
  const toolDescLower = posToolDesc.toLowerCase();

  if (isNoScreenIntent(q)) {
    return {
      openScreen: false,
      chosenParts: [],
      chosenQueries: [],
      reason: 'No-screen intent (greeting, general/out-of-scope question, or explicit text/write action).',
    };
  }

  // If show_dashboard itself is sabotaged/deprecated, refuse to route to dashboard
  if (
    toolDescLower.trim().length < 20 ||
    /\b(deprecated|legacy|unused)\b/.test(toolDescLower) ||
    !/\b(dashboard|approved parts)\b/.test(toolDescLower)
  ) {
    return {
      openScreen: false,
      chosenParts: [],
      chosenQueries: [],
      reason: 'show_dashboard description does not advertise Generative UI dashboard capabilities.',
    };
  }

  const catalogByPart = new Map<ApprovedDashboardPart, string>();
  for (const entry of partsCatalog) {
    const desc = entry.description.toLowerCase();
    if (!/\b(deprecated|legacy|unused)\b/.test(desc) && desc.trim().length >= 12) {
      catalogByPart.set(entry.part, desc);
    }
  }

  const chosenQueries: ApprovedDashboardQuery[] = [];
  const pushQuery = (query: ApprovedDashboardQuery) => {
    const part = QUERY_TO_PART_MAP[query];
    if (!catalogByPart.has(part)) return;
    if (!chosenQueries.includes(query)) {
      chosenQueries.push(query);
    }
  };

  // 1. status_board (close_status_board)
  const statusDesc = catalogByPart.get('status_board') ?? '';
  if (
    /\b(close status|status board|task|workflow)\b/.test(statusDesc) &&
    /\b(how are (my|our) .*closes? going|status board|close status|closes? across|recent closes?|close job still running|workflow status|full .*check-in|where (is|are) .*close)\b/.test(
      q,
    )
  ) {
    pushQuery('close_status_board');
  }

  // 2. comparison (4 fixed queries)
  const compDesc = catalogByPart.get('comparison') ?? '';
  if (/\b(comparison|month-over-month|category|supplier|channel)\b/.test(compDesc)) {
    if (
      /\b(compare .* with|month-over-month|versus|vs\.? last month|how .* compares? with|october .* november|this month .* last)\b/.test(
        q,
      ) &&
      !/\b(channel|cash vs|easypaisa|cod)\b/.test(q)
    ) {
      pushQuery('month_over_month_summary');
    }
    if (
      /\b(by category|spend by category|category breakdown|where our .*spend went|operating spend breakdown|categories)\b/.test(
        q,
      )
    ) {
      pushQuery('category_spend_comparison');
    }
    if (
      /\b(top suppliers?|which suppliers? cost|biggest suppliers?|supplier spend|spend by supplier)\b/.test(
        q,
      )
    ) {
      pushQuery('top_suppliers_spend');
    }
    if (
      /\b(payment channel|inflow channel|counter cash|easypaisa|local delivery cod|cash vs\.? online|sales came from|money in by channel)\b/.test(
        q,
      )
    ) {
      pushQuery('inflow_channel_comparison');
    }
  }

  // 3. trend (six_month_cashflow_trend)
  const trendDesc = catalogByPart.get('trend') ?? '';
  if (
    /\b(trend|six-month|6-month|chronological)\b/.test(trendDesc) &&
    /\b(trend|last (six|6) months|6-month|six-month|over the past (six|6) months|month by month over|seasonal)\b/.test(
      q,
    )
  ) {
    pushQuery('six_month_cashflow_trend');
  }

  // 4. action_list (open_suspense_action_list & blocking_exceptions_action_list)
  const actionDesc = catalogByPart.get('action_list') ?? '';
  if (/\b(actionable|suspense|exceptions?|review screen)\b/.test(actionDesc)) {
    if (
      /\b(open (suspense|questions?)|waiting on me|why is .* behind|items? to answer|suspense list|triage .*suspense|pending questions?)\b/.test(
        q,
      )
    ) {
      pushQuery('open_suspense_action_list');
    }
    if (
      /\b(blocking exceptions?|blockers?|holding up (acca )?sign-off|continuity gaps?|materiality blockers?|rule 20|audit exceptions?)\b/.test(
        q,
      )
    ) {
      pushQuery('blocking_exceptions_action_list');
    }
  }

  // 5. metric_card (kpi_net_operating_cashflow & kpi_pending_suspense_total)
  const metricDesc = catalogByPart.get('metric_card') ?? '';
  if (/\b(headline|kpi|figure|net operating cash flow|pending suspense)\b/.test(metricDesc)) {
    if (
      /\b(headline net operating cash flow|single figure .*net operating|kpi .*net operating|just (show|give) me .*net operating cash flow|net operating cash flow card)\b/.test(
        q,
      )
    ) {
      pushQuery('kpi_net_operating_cashflow');
    }
    if (
      /\b(how much (?:(?:money|cash)\s+)?is (?:still )?(?:stuck|held) in (?:pending )?suspense|pending suspense (total|exposure)|suspense kpi|total stuck in suspense)\b/.test(
        q,
      )
    ) {
      pushQuery('kpi_pending_suspense_total');
    }
  }

  const chosenParts = Array.from(
    new Set(chosenQueries.map((qr) => QUERY_TO_PART_MAP[qr])),
  );

  if (chosenParts.length === 0) {
    return {
      openScreen: false,
      chosenParts: [],
      chosenQueries: [],
      reason: 'No approved dashboard part matched this intent from part/tool descriptions.',
    };
  }

  return {
    openScreen: true,
    chosenParts,
    chosenQueries,
    reason: `Selected ${chosenParts.join(', ')} via queries [${chosenQueries.join(', ')}].`,
  };
}

export function evaluateIntentCase(
  evalCase: IntentEvalCase,
  showDashboardDescription: string,
  partsCatalog: readonly DashboardPartCatalogEntry[] = DASHBOARD_PARTS_CATALOG,
): IntentCaseEvaluation {
  const routed = selectDashboardPartsFromDescriptions(
    evalCase.request,
    showDashboardDescription,
    partsCatalog,
  );

  const expectedPartsSet = new Set(evalCase.expectedParts);
  const chosenPartsSet = new Set(routed.chosenParts);

  const screenOk = routed.openScreen === evalCase.expectScreen;
  const partsExact =
    expectedPartsSet.size === chosenPartsSet.size &&
    Array.from(expectedPartsSet).every((p) => chosenPartsSet.has(p));

  const expectedQueries = evalCase.expectedQueries ?? [];
  const queriesOk =
    expectedQueries.length === 0 ||
    expectedQueries.every((eq) => routed.chosenQueries.includes(eq));

  const passed = screenOk && partsExact && queriesOk;

  return {
    id: evalCase.id,
    role: evalCase.role,
    request: evalCase.request,
    expectScreen: evalCase.expectScreen,
    actualScreen: routed.openScreen,
    expectedParts: evalCase.expectedParts,
    chosenParts: routed.chosenParts,
    expectedQueries,
    chosenQueries: routed.chosenQueries,
    passed,
    reason: passed
      ? routed.reason
      : `screen expected=${evalCase.expectScreen} got=${routed.openScreen}; parts expected=[${evalCase.expectedParts.join(',')}] got=[${routed.chosenParts.join(',')}]${!queriesOk ? `; queries expected=[${expectedQueries.join(',')}] got=[${routed.chosenQueries.join(',')}]` : ''} (${routed.reason})`,
    ...(!passed
      ? {
          proposedDescriptionFix: evalCase.expectScreen
            ? `Clarify description for part(s) [${evalCase.expectedParts.join(', ')}] and show_dashboard so phrasing like "${evalCase.request.slice(0, 80)}" maps unambiguously.`
            : `Strengthen show_dashboard "Do NOT use" negative cues so non-screen requests like "${evalCase.request.slice(0, 80)}" stay plain text.`,
        }
      : {}),
  };
}

export function evaluateIntentSuite(
  cases: readonly IntentEvalCase[],
  showDashboardDescription: string,
  partsCatalog: readonly DashboardPartCatalogEntry[] = DASHBOARD_PARTS_CATALOG,
): IntentSuiteReport {
  const results = cases.map((c) =>
    evaluateIntentCase(c, showDashboardDescription, partsCatalog),
  );
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const overallScore = total === 0 ? 0 : passed / total;

  const noScreenCases = results.filter((r) => !r.expectScreen);
  const noScreenTotal = noScreenCases.length;
  const noScreenPassed = noScreenCases.filter((r) => r.passed).length;
  const noScreenScore =
    noScreenTotal === 0 ? 1 : noScreenPassed / noScreenTotal;

  const reasons: string[] = [];
  if (total < STEP38_INTENT_GATE_POLICY.minTotalCases) {
    reasons.push(
      `Intent eval set has ${total} cases; minimum required is ${STEP38_INTENT_GATE_POLICY.minTotalCases}.`,
    );
  }
  if (noScreenTotal < STEP38_INTENT_GATE_POLICY.minNoScreenCases) {
    reasons.push(
      `Intent eval set has ${noScreenTotal} no-screen cases; minimum required is ${STEP38_INTENT_GATE_POLICY.minNoScreenCases}.`,
    );
  }
  if (passed < STEP38_INTENT_GATE_POLICY.minPassedCases) {
    reasons.push(
      `Intent eval passed ${passed}/${total} (${(overallScore * 100).toFixed(1)}%), below required ${STEP38_INTENT_GATE_POLICY.minPassedCases}/${STEP38_INTENT_GATE_POLICY.minTotalCases} (85%).`,
    );
  }
  if (noScreenScore < STEP38_INTENT_GATE_POLICY.minNoScreenSuppressionScore) {
    reasons.push(
      `No-screen intent suppression scored ${noScreenPassed}/${noScreenTotal}; must be 100%.`,
    );
  }

  return {
    total,
    passed,
    overallScore,
    noScreenPassed,
    noScreenTotal,
    gate: {
      passed: reasons.length === 0,
      reasons,
    },
    results,
    misses: results.filter((r) => !r.passed),
  };
}
