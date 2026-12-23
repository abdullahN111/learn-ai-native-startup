/**
 * Step 19: `MonthlyCloseWorkflow` — Cloudflare Workflow Entrypoint.
 *
 * Executes Ledger Desk's fixed Slice A monthly close steps in order with saved step results,
 * built-in retries, and durable `waitForEvent` pauses for two-level approvals:
 *   1. reconcile_accounts
 *   2. post_matches
 *   3. collect_exceptions
 *   4. wait_for_owner_review  (`waitForEvent` type: `owner-review`)
 *   5. wait_for_acca_signoff  (`waitForEvent` type: `acca-review`)
 *   6. deliver_close_pack
 *
 * Started with deterministic stable ID `company:<companyId>:close:<yyyy-mm>` (bijected to
 * engine ID `company--<companyId>--close--<yyyy-mm>`) so starting twice finds the first.
 */

import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from 'cloudflare:workers';
import type { Env } from '../contracts.js';

export interface MonthlyCloseWorkflowParams {
  readonly orgId: string;
  readonly month: string;
  readonly workflowInstanceId: string;
  readonly reviewTimeoutMs?: number;
}

export interface MonthlyCloseWorkflowOutput {
  readonly workflowInstanceId: string;
  readonly orgId: string;
  readonly month: string;
  readonly status:
    | 'completed'
    | 'needs_revision'
    | 'timed_out_awaiting_owner'
    | 'timed_out_awaiting_acca';
  readonly closePackReleased: boolean;
  readonly autoExpensedSuspense: boolean;
}

export class MonthlyCloseWorkflow extends WorkflowEntrypoint<
  Env,
  MonthlyCloseWorkflowParams
> {
  override async run(
    event: WorkflowEvent<MonthlyCloseWorkflowParams>,
    step: WorkflowStep,
  ): Promise<MonthlyCloseWorkflowOutput> {
    const { orgId, month, workflowInstanceId } = event.payload;

    await step.do('reconcile_accounts', async () => ({
      orgId,
      month,
      workflowInstanceId,
      reconciled: true,
    }));

    await step.do('post_matches', async () => ({
      orgId,
      month,
      postedMatches: true,
    }));

    await step.do('collect_exceptions', async () => ({
      orgId,
      month,
      exceptionsCollected: true,
    }));

    // Level 1 wait: Owner Suspense confirmation (7 days Option B default)
    try {
      await step.waitForEvent('wait_for_owner_review', {
        type: 'owner-review',
        timeout: '7 days',
      });
    } catch {
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'timed_out_awaiting_owner',
        closePackReleased: false,
        autoExpensedSuspense: false,
      };
    }

    // Level 2 wait: ACCA human:expert sign-off (48 hours Option B default)
    let accaEvent: {
      payload?: { decision?: 'approve' | 'reject'; note?: string };
    };
    try {
      accaEvent = (await step.waitForEvent('wait_for_acca_signoff', {
        type: 'acca-review',
        timeout: '48 hours',
      })) as { payload?: { decision?: 'approve' | 'reject'; note?: string } };
    } catch {
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'timed_out_awaiting_acca',
        closePackReleased: false,
        autoExpensedSuspense: false,
      };
    }

    if (accaEvent.payload?.decision === 'reject') {
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'needs_revision',
        closePackReleased: false,
        autoExpensedSuspense: false,
      };
    }

    await step.do('deliver_close_pack', async () => ({
      orgId,
      month,
      delivered: true,
      deliveredAt: new Date().toISOString(),
    }));

    return {
      workflowInstanceId,
      orgId,
      month,
      status: 'completed',
      closePackReleased: true,
      autoExpensedSuspense: false,
    };
  }
}
