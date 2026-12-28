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
import {
  assertRoleCanPerform,
  type OrganizationRole,
} from '../auth/roles.js';
import { enforceTenantPaidAccess } from '../auth/tenant.js';
import {
  logStructuredMetadata,
  resolveCorrelationId,
} from '../usage/correlation.js';
import { emitOtelSpanLog } from '../observability/otel.js';

export interface MonthlyCloseWorkflowParams {
  readonly orgId: string;
  readonly month: string;
  readonly workflowInstanceId: string;
  readonly userId?: string;
  readonly role?: string;
  readonly requestId?: string;
  readonly correlationId?: string;
  readonly reviewTimeoutMs?: number;
}

export interface MonthlyCloseWorkflowOutput {
  readonly workflowInstanceId: string;
  readonly orgId: string;
  readonly month: string;
  readonly status:
    | 'completed'
    | 'needs_revision'
    | 'halted'
    | 'timed_out_awaiting_owner'
    | 'timed_out_awaiting_acca';
  readonly closePackReleased: boolean;
  readonly autoExpensedSuspense: boolean;
  readonly reasonCode?: string;
}

export class MonthlyCloseWorkflow extends WorkflowEntrypoint<
  Env,
  MonthlyCloseWorkflowParams
> {
  async #recheckActorAuthority(
    orgId: string,
    userId: string | undefined,
    action: 'close:start' | 'close:owner_answer' | 'close:approve',
  ): Promise<{ readonly allowed: boolean; readonly liveRole: OrganizationRole | null }> {
    // Step 24 (SEC-06 / Chapter 28.6 Fail Closed): NEVER fail open when actor identity
    // or AUTH_DOOR binding is missing.
    if (!userId || !this.env.AUTH_DOOR) {
      return { allowed: false, liveRole: null };
    }
    const authStub = this.env.AUTH_DOOR.get(
      this.env.AUTH_DOOR.idFromName('global:auth-door'),
    );
    const res = await authStub.fetch(
      'https://ledger-desk.internal/internal/member-role',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, userId }),
      },
    );
    if (!res.ok) {
      return { allowed: false, liveRole: null };
    }
    const data = (await res.json()) as { role?: OrganizationRole | null };
    const liveRole = data.role ?? null;
    const perm = assertRoleCanPerform(liveRole, action);
    return { allowed: perm.allowed, liveRole };
  }

  async #checkCoordinatorStopGate(
    orgId: string,
    correlationId: string,
  ): Promise<{ readonly stopped: boolean; readonly scope?: 'global' | 'company' }> {
    if (this.env.GLOBAL_COORDINATOR) {
      const gStub = this.env.GLOBAL_COORDINATOR.get(
        this.env.GLOBAL_COORDINATOR.idFromName('worker:global:coordinator'),
      );
      const gRes = await gStub.fetch('https://ledger-desk.internal/status', {
        method: 'GET',
        headers: { 'x-correlation-id': correlationId },
      });
      if (gRes.ok) {
        const gData = (await gRes.json()) as { stopped?: boolean };
        if (gData.stopped) {
          return { stopped: true, scope: 'global' };
        }
      }
    }
    if (this.env.COMPANY_COORDINATOR) {
      const cStub = this.env.COMPANY_COORDINATOR.get(
        this.env.COMPANY_COORDINATOR.idFromName(`company:${orgId}:coordinator`),
      );
      const cRes = await cStub.fetch('https://ledger-desk.internal/status', {
        method: 'GET',
        headers: {
          'x-correlation-id': correlationId,
          'x-coord-org-id': orgId,
        },
      });
      if (cRes.ok) {
        const cData = (await cRes.json()) as { stopped?: boolean };
        if (cData.stopped) {
          return { stopped: true, scope: 'company' };
        }
      }
    }
    return { stopped: false };
  }

  async #emitHaltedEvent(
    orgId: string,
    month: string,
    workflowInstanceId: string,
    correlationId: string,
    reasonCode = 'revoked_actor',
  ): Promise<void> {
    if (!this.env.EVENTS_QUEUE) return;
    const eventId = `evt_halt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    await this.env.EVENTS_QUEUE.send({
      kind: 'mcp_lifecycle_event',
      orgId,
      eventId,
      eventType: 'close.halted',
      workflowInstanceId,
      correlationId,
      event: {
        eventId,
        eventType: 'close.halted',
        orgId,
        taskId: workflowInstanceId,
        month,
        stage: 'halted',
        reasonCode,
        correlationId,
        summary: `Monthly close for ${month} was halted (${reasonCode}).`,
        deliveryChannel: 'EVENTS_QUEUE',
        timestamp: new Date().toISOString(),
      },
    });
  }

  override async run(
    event: WorkflowEvent<MonthlyCloseWorkflowParams>,
    step: WorkflowStep,
  ): Promise<MonthlyCloseWorkflowOutput> {
    const { orgId, month, workflowInstanceId, userId } = event.payload;
    const correlationId = resolveCorrelationId(
      event.payload.correlationId ?? event.payload.requestId,
    );

    logStructuredMetadata({
      correlationId,
      orgId,
      component: 'workflow',
      action: 'monthly_close.run',
      outcome: 'started',
      jobId: workflowInstanceId,
    });
    emitOtelSpanLog({
      name: 'workflow.monthly_close.run',
      component: 'workflow',
      action: 'monthly_close.run',
      correlationId,
      orgId,
      jobId: workflowInstanceId,
      status: 'ok',
    });

    // Runtime authority check before starting consequential close steps
    const starterCheck = await step.do('verify_starter_authority', async () =>
      this.#recheckActorAuthority(orgId, userId, 'close:start'),
    );
    if (!starterCheck.allowed) {
      await step.do('emit_starter_revoked_halt', async () => {
        await this.#emitHaltedEvent(
          orgId,
          month,
          workflowInstanceId,
          correlationId,
        );
        return { halted: true };
      });
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'halted',
        closePackReleased: false,
        autoExpensedSuspense: false,
        reasonCode: 'revoked_actor',
      };
    }

    // Step 35 Phase 3: Checkpoint stop-gate before mutating/reconciling steps
    const preReconcileStop = await step.do(
      'check_stop_gate_before_reconcile',
      async () => this.#checkCoordinatorStopGate(orgId, correlationId),
    );
    if (preReconcileStop.stopped) {
      await step.do('emit_coordinator_stop_halt_pre_reconcile', async () => {
        emitOtelSpanLog({
          name: 'workflow.monthly_close.halted',
          component: 'workflow',
          action: 'stop_gate_pre_reconcile',
          correlationId,
          orgId,
          jobId: workflowInstanceId,
          status: 'ok',
        });
        await this.#emitHaltedEvent(
          orgId,
          month,
          workflowInstanceId,
          correlationId,
          'coordinator_stopped',
        );
        return { halted: true };
      });
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'halted',
        closePackReleased: false,
        autoExpensedSuspense: false,
        reasonCode: 'coordinator_stopped',
      };
    }

    // Step 37: Server-side paid check before starting workflow reconciliation
    const preReconcileBilling = await step.do(
      'check_billing_gate_before_reconcile',
      async () => {
        const check = await enforceTenantPaidAccess({
          env: this.env,
          orgId,
          action: 'workflow:start_close',
        });
        return {
          allowed: check.allowed,
          reasonCode: check.decision.reasonCode,
        };
      },
    );
    if (!preReconcileBilling.allowed) {
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'halted',
        closePackReleased: false,
        autoExpensedSuspense: false,
        reasonCode: 'billing_unpaid',
      };
    }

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
      payload?: {
        decision?: 'approve' | 'reject';
        note?: string;
        reviewerUserId?: string;
      };
    };
    try {
      accaEvent = (await step.waitForEvent('wait_for_acca_signoff', {
        type: 'acca-review',
        timeout: '48 hours',
      })) as {
        payload?: {
          decision?: 'approve' | 'reject';
          note?: string;
          reviewerUserId?: string;
        };
      };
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

    // Re-check reviewer's LIVE authority in Better Auth before releasing or rejecting close
    const reviewerCheck = await step.do('verify_reviewer_authority', async () =>
      this.#recheckActorAuthority(
        orgId,
        accaEvent.payload?.reviewerUserId,
        'close:approve',
      ),
    );
    if (!reviewerCheck.allowed) {
      await step.do('emit_reviewer_revoked_halt', async () => {
        await this.#emitHaltedEvent(
          orgId,
          month,
          workflowInstanceId,
          correlationId,
        );
        return { halted: true };
      });
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'halted',
        closePackReleased: false,
        autoExpensedSuspense: false,
        reasonCode: 'revoked_actor',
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

    // Step 35 Phase 3: Checkpoint stop-gate before irreversible close-pack release
    const preDeliverStop = await step.do(
      'check_stop_gate_before_deliver',
      async () => this.#checkCoordinatorStopGate(orgId, correlationId),
    );
    if (preDeliverStop.stopped) {
      await step.do('emit_coordinator_stop_halt_pre_deliver', async () => {
        emitOtelSpanLog({
          name: 'workflow.monthly_close.halted',
          component: 'workflow',
          action: 'stop_gate_pre_deliver',
          correlationId,
          orgId,
          jobId: workflowInstanceId,
          status: 'ok',
        });
        await this.#emitHaltedEvent(
          orgId,
          month,
          workflowInstanceId,
          correlationId,
          'coordinator_stopped',
        );
        return { halted: true };
      });
      return {
        workflowInstanceId,
        orgId,
        month,
        status: 'halted',
        closePackReleased: false,
        autoExpensedSuspense: false,
        reasonCode: 'coordinator_stopped',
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
