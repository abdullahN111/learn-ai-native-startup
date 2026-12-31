/**
 * Step 29: Worker Registry Defaults & Role-Contract Enforcement (`src/platform/registry.ts`).
 *
 * Encodes founder-locked policy from `venture/product/docs/platform-policy.md`:
 * - Three default versioned workers (`categorizer`, `monthly-close`, `owner-questions`).
 * - Global autonomous-worker hard veto: NO worker definition or assignment may ever
 *   invoke `approve_or_reject_close` (preserves `review-contract.md`'s ACCA human veto).
 * - Checked strictly in code on every tool call, Workflow start, and data-class access.
 */

import type {
  CreateWorkerDefinitionInput,
  DataClass,
  ModelActivity,
  WorkerDefinition,
  WorkerLifecycleAction,
} from './types.js';

export const AUTONOMOUS_WORKER_FORBIDDEN_TOOLS = new Set<string>([
  'approve_or_reject_close',
  'submit_close_approval',
]);

export const DEFAULT_POLICY_WORKERS: readonly WorkerDefinition[] = [
  {
    definitionId: 'wdef_categorizer_v1',
    workerKey: 'categorizer',
    version: 1,
    status: 'active',
    instructionsRef: 'ksor:rules-01-20@v1',
    allowedTools: [
      'record_expense',
      'list_open_questions',
      'list_exceptions',
      'query_monthly_close_summary',
    ],
    allowedWorkflows: [],
    allowedDataClasses: ['public', 'customer-financial'],
    defaultActivity: 'categorize_lines',
    tokenBudget: 6000,
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
  {
    definitionId: 'wdef_monthly_close_v1',
    workerKey: 'monthly-close',
    version: 1,
    status: 'active',
    instructionsRef: 'ksor:rules-01-20@v1',
    allowedTools: [
      'start_close',
      'query_monthly_close_summary',
      'list_open_questions',
      'list_exceptions',
      'get_job_status',
      'halt_close',
    ],
    allowedWorkflows: ['MonthlyCloseWorkflow'],
    allowedDataClasses: ['public', 'customer-financial'],
    defaultActivity: 'close_draft',
    tokenBudget: 10000,
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
  {
    definitionId: 'wdef_owner_questions_v1',
    workerKey: 'owner-questions',
    version: 1,
    status: 'active',
    instructionsRef: 'ksor:rules-01-20@v1',
    allowedTools: [
      'ask_books',
      'query_monthly_close_summary',
      'list_open_questions',
      'review_open_questions',
      'record_owner_answer',
      'get_job_status',
    ],
    allowedWorkflows: [],
    allowedDataClasses: ['public', 'customer-financial', 'personal'],
    defaultActivity: 'owner_qa',
    tokenBudget: 8000,
    createdAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
  },
];

export const DEFAULT_WORKER_BY_ACTIVITY: Readonly<Record<ModelActivity, string>> = {
  categorize_lines: 'categorizer',
  close_draft: 'monthly-close',
  owner_qa: 'owner-questions',
  internal_support_triage: 'internal-support-triage',
  internal_renewal_tracking: 'internal-renewal-tracker',
};

export function assertDefinitionRespectsPolicy(
  input: CreateWorkerDefinitionInput,
): { readonly ok: true } | { readonly ok: false; readonly code: 'POLICY_APPROVAL_VETO'; readonly error: string } {
  for (const tool of input.allowedTools) {
    if (AUTONOMOUS_WORKER_FORBIDDEN_TOOLS.has(tool)) {
      return {
        ok: false,
        code: 'POLICY_APPROVAL_VETO',
        error: `Policy violation: autonomous worker "${input.workerKey}" may never hold "${tool}" (review-contract.md ACCA human:expert veto).`,
      };
    }
  }
  return { ok: true };
}

export function applyLifecycleTransition(
  current: WorkerDefinition,
  action: WorkerLifecycleAction,
  nowIso: string,
):
  | { readonly ok: true; readonly next: WorkerDefinition }
  | { readonly ok: false; readonly status: 409; readonly code: 'WORKER_RETIRED' | 'INVALID_LIFECYCLE_TRANSITION'; readonly error: string } {
  if (current.status === 'retired') {
    return {
      ok: false,
      status: 409,
      code: 'WORKER_RETIRED',
      error: `Worker "${current.workerKey}" is retired and cannot transition via "${action}".`,
    };
  }
  if (action === 'suspend') {
    return {
      ok: true,
      next: { ...current, status: 'suspended', updatedAt: nowIso },
    };
  }
  if (action === 'resume') {
    return {
      ok: true,
      next: { ...current, status: 'active', updatedAt: nowIso },
    };
  }
  return {
    ok: true,
    next: { ...current, status: 'retired', updatedAt: nowIso },
  };
}

export type WorkerContractCheckResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly status: 403 | 409;
      readonly code:
        | 'WORKER_SUSPENDED'
        | 'WORKER_RETIRED'
        | 'ROLE_CONTRACT_DENIED'
        | 'DATA_CLASS_DENIED';
      readonly error: string;
    };

/**
 * Checks lifecycle state, universal approval veto, data-class allowlist,
 * tool allowlist, and Workflow allowlist strictly in code before execution.
 */
export function assertWorkerCanExecute(
  worker: WorkerDefinition,
  params: {
    readonly dataClass: DataClass;
    readonly requestedTool?: string | undefined;
    readonly requestedWorkflow?: string | undefined;
  },
): WorkerContractCheckResult {
  if (worker.status === 'suspended') {
    return {
      ok: false,
      status: 409,
      code: 'WORKER_SUSPENDED',
      error: `Worker "${worker.workerKey}" (v${worker.version}) is suspended and accepts no assignments.`,
    };
  }
  if (worker.status === 'retired') {
    return {
      ok: false,
      status: 409,
      code: 'WORKER_RETIRED',
      error: `Worker "${worker.workerKey}" (v${worker.version}) is retired and accepts no assignments.`,
    };
  }

  if (params.requestedTool) {
    if (AUTONOMOUS_WORKER_FORBIDDEN_TOOLS.has(params.requestedTool)) {
      return {
        ok: false,
        status: 403,
        code: 'ROLE_CONTRACT_DENIED',
        error: `Forbidden in code: autonomous worker "${worker.workerKey}" may never invoke "${params.requestedTool}" (review-contract.md human:expert veto).`,
      };
    }
    if (!worker.allowedTools.includes(params.requestedTool)) {
      return {
        ok: false,
        status: 403,
        code: 'ROLE_CONTRACT_DENIED',
        error: `Forbidden in code: worker "${worker.workerKey}" (v${worker.version}) role contract does not permit tool "${params.requestedTool}".`,
      };
    }
  }

  if (params.requestedWorkflow) {
    if (!worker.allowedWorkflows.includes(params.requestedWorkflow)) {
      return {
        ok: false,
        status: 403,
        code: 'ROLE_CONTRACT_DENIED',
        error: `Forbidden in code: worker "${worker.workerKey}" (v${worker.version}) role contract does not permit starting Workflow "${params.requestedWorkflow}".`,
      };
    }
  }

  if (!worker.allowedDataClasses.includes(params.dataClass)) {
    return {
      ok: false,
      status: 403,
      code: 'DATA_CLASS_DENIED',
      error: `Forbidden in code: worker "${worker.workerKey}" (v${worker.version}) is not allowed to process data class "${params.dataClass}".`,
    };
  }

  return { ok: true };
}
