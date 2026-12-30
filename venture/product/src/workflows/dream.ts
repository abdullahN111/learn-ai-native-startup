/**
 * Step 43: `DreamWorkflow` — Scheduled Weekly Cloudflare Workflow for Safe Worker Learning
 * (`venture/product/src/workflows/dream.ts`).
 *
 * Runs weekly per company (`"0 1 * * 0"`, Sundays 06:00 PKT / 01:00 UTC, ahead of Monday's
 * Weekly Metrics Brief) on the cheapest qualifying model from `runDreamModelQualifyingEval()`:
 * 1. Reads ONE company's recent `FLOW-15`-masked experience + captures SHA-256 hash of `memory`.
 * 2. Runs `runCompanyDreamCycle` and writes ONLY to `memory_candidates` (NEVER touches `memory`),
 *    re-verifying `memoryHashAfter === memoryHashBefore`.
 * 3. Triggers the sequential Evaluation Gate (`evaluateCandidateWithGate`) on held-out cases
 *    only with an independent cross-family judge (`judgeModel !== proposerModel`).
 */

import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from 'cloudflare:workers';
import type { Env } from '../contracts.js';
import {
  runDreamModelQualifyingEval,
  type CandidateLesson,
  type GateEvaluationResult,
} from '../learning/index.js';
import {
  logStructuredMetadata,
  resolveCorrelationId,
} from '../usage/correlation.js';

export interface DreamWorkflowParams {
  readonly orgId: string;
  readonly isoWeek: string;
  readonly periodMonth?: string | undefined;
  readonly proposerModel?: string | undefined;
  readonly correlationId?: string | undefined;
}

export interface DreamWorkflowOutput {
  readonly status:
    | 'completed'
    | 'skipped_no_platform_control'
    | 'stopped_by_budget_rule';
  readonly stopCode?: string | undefined;
  readonly orgId: string;
  readonly isoWeek: string;
  readonly proposerModel: string;
  readonly judgeModel: string;
  readonly memoryHashBefore: string;
  readonly memoryHashAfter: string;
  readonly memoryUnchanged: boolean;
  readonly candidatesWritten: number;
  readonly gateResults: readonly GateEvaluationResult[];
}

export class DreamWorkflow extends WorkflowEntrypoint<
  Env,
  DreamWorkflowParams
> {
  override async run(
    event: WorkflowEvent<DreamWorkflowParams>,
    step: WorkflowStep,
  ): Promise<DreamWorkflowOutput> {
    const params = event.payload;
    const correlationId = resolveCorrelationId(params.correlationId);
    const qual = runDreamModelQualifyingEval();
    const proposerModel =
      params.proposerModel ?? qual.selectedCheapestQualifyingModel;
    const judgeModel = qual.pairedIndependentJudgeModel;

    if (!this.env.PLATFORM_CONTROL) {
      return {
        status: 'skipped_no_platform_control',
        orgId: params.orgId,
        isoWeek: params.isoWeek,
        proposerModel,
        judgeModel,
        memoryHashBefore: '',
        memoryHashAfter: '',
        memoryUnchanged: true,
        candidatesWritten: 0,
        gateResults: [],
      };
    }

    const platformStub = this.env.PLATFORM_CONTROL.get(
      this.env.PLATFORM_CONTROL.idFromName(`company:${params.orgId}:platform`),
    );

    const dreamStep = await step.do('dream_candidates_only', async () => {
      const res = await platformStub.fetch(
        'https://ledger-desk.internal/learning/dream/run',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            orgId: params.orgId,
            isoWeek: params.isoWeek,
            periodMonth: params.periodMonth,
            proposerModel,
          }),
        },
      );
      if (!res.ok) {
        throw new Error(`DreamWorkflow DO dream/run failed with HTTP ${res.status}`);
      }
      return (await res.json()) as {
        status?: 'completed' | 'stopped_by_budget_rule';
        stopCode?: string;
        memoryHashBefore: string;
        memoryHashAfter: string;
        candidatesWritten: number;
        candidates: CandidateLesson[];
      };
    });

    if (dreamStep.status === 'stopped_by_budget_rule') {
      return {
        status: 'stopped_by_budget_rule',
        stopCode: dreamStep.stopCode,
        orgId: params.orgId,
        isoWeek: params.isoWeek,
        proposerModel,
        judgeModel,
        memoryHashBefore: dreamStep.memoryHashBefore,
        memoryHashAfter: dreamStep.memoryHashAfter,
        memoryUnchanged: true,
        candidatesWritten: 0,
        gateResults: [],
      };
    }

    if (dreamStep.memoryHashBefore !== dreamStep.memoryHashAfter) {
      throw new Error(
        `CRITICAL INVARIANT VIOLATION: memory hash changed during DreamWorkflow for ${params.orgId}`,
      );
    }

    const gateResults = await step.do(
      'run_evaluation_gate_on_held_out',
      async () => {
        const evaluated: GateEvaluationResult[] = [];
        for (const cand of dreamStep.candidates) {
          const gateRes = await platformStub.fetch(
            'https://ledger-desk.internal/learning/gate/evaluate-candidate',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                orgId: params.orgId,
                candidate: cand,
                judgeModel,
              }),
            },
          );
          if (gateRes.ok) {
            evaluated.push((await gateRes.json()) as GateEvaluationResult);
          }
        }
        return evaluated;
      },
    );

    logStructuredMetadata({
      orgId: params.orgId,
      correlationId,
      component: 'workflow',
      action: 'dream_workflow_completed',
      outcome: 'ok',
    });

    return {
      status: 'completed',
      orgId: params.orgId,
      isoWeek: params.isoWeek,
      proposerModel,
      judgeModel,
      memoryHashBefore: dreamStep.memoryHashBefore,
      memoryHashAfter: dreamStep.memoryHashAfter,
      memoryUnchanged:
        dreamStep.memoryHashBefore === dreamStep.memoryHashAfter,
      candidatesWritten: dreamStep.candidatesWritten,
      gateResults,
    };
  }
}
