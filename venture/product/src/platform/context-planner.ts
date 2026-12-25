/**
 * Step 29: Deterministic Context Planner (`src/platform/context-planner.ts`).
 *
 * Plans per-assignment context within each worker's explicit `tokenBudget`:
 * 1. Protected worker instructions & admitted KSoR rules (NEVER dropped).
 * 2. Current assignment input.
 * 3. Tenant-scoped active case notes (trimmed oldest-first if over budget).
 * 4. Tenant-scoped company memory (trimmed oldest-first if over budget;
 *    strictly keyed to verified `orgId`, never cross-company).
 */

import { KSOR_ADMITTED_RULES, KSOR_BUILD_ID } from '../ksor/admitted-rules.js';
import type { ContextPlan, WorkerDefinition } from './types.js';

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // Conservative 1 token ≈ 4 UTF-8 chars deterministic estimator
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function planAssignmentContext(params: {
  readonly orgId: string;
  readonly worker: WorkerDefinition;
  readonly inputText: string;
  readonly memoryNotes: readonly string[];
  readonly caseNotes: readonly string[];
}): ContextPlan {
  const budget = params.worker.tokenBudget;
  const ksorRuleRefs = KSOR_ADMITTED_RULES.slice(0, 10).map(
    (r) => `rule-${String(r.number).padStart(2, '0')}@${r.sha256.slice(0, 8)}`,
  );
  const instructionsHeader = `worker=${params.worker.workerKey}@v${params.worker.version} ref=${params.worker.instructionsRef} ksorBuild=${KSOR_BUILD_ID} rules=${ksorRuleRefs.join(',')}`;

  // Slice 1: Protected instructions + KSoR references (never dropped)
  let plannedTokens = estimateTokens(instructionsHeader);

  // Slice 2: Current assignment input (capped only if it alone exceeds remaining budget)
  const rawInputTokens = estimateTokens(params.inputText);
  const remainingAfterInstructions = Math.max(0, budget - plannedTokens);
  const inputTokens = Math.min(rawInputTokens, remainingAfterInstructions);
  plannedTokens += inputTokens;

  // Slice 3: Active case notes (keep newest first within remaining budget)
  const keptCase: string[] = [];
  let trimmedCaseCount = 0;
  for (let i = params.caseNotes.length - 1; i >= 0; i--) {
    const note = params.caseNotes[i]!;
    const t = estimateTokens(note);
    if (plannedTokens + t <= budget) {
      keptCase.unshift(note);
      plannedTokens += t;
    } else {
      trimmedCaseCount += 1;
    }
  }

  // Slice 4: Company memory notes (keep newest first within remaining budget)
  const keptMemory: string[] = [];
  let trimmedMemoryCount = 0;
  for (let i = params.memoryNotes.length - 1; i >= 0; i--) {
    const note = params.memoryNotes[i]!;
    const t = estimateTokens(note);
    if (plannedTokens + t <= budget) {
      keptMemory.unshift(note);
      plannedTokens += t;
    } else {
      trimmedMemoryCount += 1;
    }
  }

  return {
    orgId: params.orgId,
    tokenBudget: budget,
    plannedTokens,
    trimmedMemoryCount,
    trimmedCaseCount,
    ksorRulesRetained: true,
    ksorRuleRefs,
    memoryPreview: keptMemory.slice(-10),
    casePreview: keptCase.slice(-10),
  };
}
