/**
 * Step 19 Hybrid Coordinator Durable Objects (Option 3 — Founder Decision 2026-12-23):
 *
 * 1. `CompanyCoordinatorDO` (named `company:<companyId>:coordinator`):
 *    Owns each shop's `(companyId, period)` locks, tenant budget, in-flight step tracking,
 *    and per-company stop switch (blocks new work while letting already-running steps finish).
 *    Zero cross-tenant contention and clean tenant isolation.
 *
 * 2. `GlobalCoordinatorDO` (named `worker:global:coordinator`):
 *    Holds ZERO tenant data. Enforces the startup-wide emergency stop switch and daily spend
 *    ceiling across all workers.
 */

import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';
import type { Env } from '../contracts.js';
import {
  emitOtelSpanLog,
  resolveTraceContext,
  withTraceHeaders,
} from '../observability/otel.js';

const DEFAULT_COMPANY_BUDGET_MINOR = 10_000_000n; // PKR 100,000.00 in minor units (paisa)
const DEFAULT_GLOBAL_DAILY_CEILING_MINOR = 50_000_000n; // PKR 500,000.00 daily global cap

const BeginStepSchema = z.object({
  orgId: z.string().min(1),
  period: z.string().min(1),
  stepId: z.string().min(1),
  estimatedCostMinor: z.string().regex(/^\d+$/).default('0'),
});

const FinishStepSchema = z.object({
  orgId: z.string().min(1),
  period: z.string().min(1),
  stepId: z.string().min(1),
  actualCostMinor: z.string().regex(/^\d+$/).default('0'),
});

const StopSwitchSchema = z.object({
  orgId: z.string().min(1).optional(),
  stopped: z.boolean(),
  reason: z.string().optional(),
});

const LockSchema = z.object({
  orgId: z.string().min(1),
  period: z.string().min(1),
  workflowId: z.string().min(1),
});

const LockReleaseSchema = z.object({
  orgId: z.string().min(1),
  period: z.string().min(1),
  workflowId: z.string().min(1).optional(),
});

const GlobalReserveSchema = z.object({
  estimatedCostMinor: z.string().regex(/^\d+$/).default('0'),
});

export class CompanyCoordinatorDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS _coord_state (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _coord_locks (
          period TEXT PRIMARY KEY,
          workflow_id TEXT NOT NULL,
          acquired_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _coord_inflight (
          step_id TEXT PRIMARY KEY,
          period TEXT NOT NULL,
          estimated_cost_minor TEXT NOT NULL,
          started_at TEXT NOT NULL
        );
      `);
    });
  }

  #getState(key: string): string | undefined {
    const rows = this.ctx.storage.sql
      .exec<{ value: string }>(`SELECT value FROM _coord_state WHERE key = ?`, key)
      .toArray();
    return rows[0]?.value;
  }

  #setState(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO _coord_state (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      key,
      value,
    );
  }

  #budgetRemaining(): bigint {
    const raw = this.#getState('budget_remaining_minor');
    return raw !== undefined ? BigInt(raw) : DEFAULT_COMPANY_BUDGET_MINOR;
  }

  #isStopped(): boolean {
    return this.#getState('stopped') === '1';
  }

  #statusSnapshot(orgId: string) {
    const locks = this.ctx.storage.sql
      .exec<{ period: string }>(`SELECT period FROM _coord_locks ORDER BY period ASC`)
      .toArray()
      .map((r) => `${orgId}:${r.period}`);
    const inFlight =
      this.ctx.storage.sql
        .exec<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM _coord_inflight`)
        .toArray()[0]?.cnt ?? 0;

    return {
      scope: 'company' as const,
      orgId,
      stopped: this.#isStopped(),
      activeLocks: locks,
      budgetRemainingMinor: this.#budgetRemaining().toString(),
      inFlightSteps: Number(inFlight),
    };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const startedAtMs = Date.now();
    const traceCtx = resolveTraceContext(request);
    const orgIdHeader = request.headers.get('x-coord-org-id')?.trim() || '';

    if (url.pathname === '/status' && request.method === 'GET') {
      const orgId = orgIdHeader || this.#getState('org_id') || 'unknown';
      return withTraceHeaders(
        Response.json(this.#statusSnapshot(orgId)),
        traceCtx.correlationId,
        traceCtx,
      );
    }

    if (url.pathname === '/stop' && request.method === 'POST') {
      const parsed = StopSwitchSchema.safeParse(await request.json());
      if (!parsed.success) {
        return withTraceHeaders(
          Response.json({ error: 'Invalid stop request' }, { status: 400 }),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      const orgId = orgIdHeader || parsed.data.orgId || 'unknown';
      this.#setState('org_id', orgId);
      this.#setState('stopped', parsed.data.stopped ? '1' : '0');
      if (parsed.data.reason) {
        this.#setState('stop_reason', parsed.data.reason);
      }
      emitOtelSpanLog({
        name: 'durable_object.company_coordinator.stop',
        component: 'durable_object',
        action: parsed.data.stopped ? 'coordinator.stop' : 'coordinator.resume',
        correlationId: traceCtx.correlationId,
        traceId: traceCtx.traceId,
        orgId,
        startMs: startedAtMs,
        durationMs: Date.now() - startedAtMs,
        status: 'ok',
      });
      return withTraceHeaders(
        Response.json(this.#statusSnapshot(orgId)),
        traceCtx.correlationId,
        traceCtx,
      );
    }

    if (url.pathname === '/lock/acquire' && request.method === 'POST') {
      const parsed = LockSchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid lock request' }, { status: 400 });
      }
      const { orgId, period, workflowId } = parsed.data;
      this.#setState('org_id', orgId);

      if (this.#isStopped()) {
        return Response.json(
          {
            error: `Company coordinator for ${orgId} is stopped; new work is halted.`,
            status: this.#statusSnapshot(orgId),
          },
          { status: 409 },
        );
      }

      const existing = this.ctx.storage.sql
        .exec<{ workflow_id: string }>(
          `SELECT workflow_id FROM _coord_locks WHERE period = ?`,
          period,
        )
        .toArray()[0];

      if (existing && existing.workflow_id !== workflowId) {
        return Response.json(
          {
            error: `Period lock already held for ${orgId}:${period} by ${existing.workflow_id}`,
            status: this.#statusSnapshot(orgId),
          },
          { status: 409 },
        );
      }

      this.ctx.storage.sql.exec(
        `INSERT OR REPLACE INTO _coord_locks (period, workflow_id, acquired_at) VALUES (?, ?, ?)`,
        period,
        workflowId,
        new Date().toISOString(),
      );
      return Response.json({ acquired: true, status: this.#statusSnapshot(orgId) });
    }

    if (url.pathname === '/lock/release' && request.method === 'POST') {
      const parsed = LockReleaseSchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json(
          { error: 'Invalid lock release request' },
          { status: 400 },
        );
      }
      const { orgId, period, workflowId } = parsed.data;
      this.#setState('org_id', orgId);

      if (workflowId) {
        this.ctx.storage.sql.exec(
          `DELETE FROM _coord_locks WHERE period = ? AND workflow_id = ?`,
          period,
          workflowId,
        );
      } else {
        this.ctx.storage.sql.exec(
          `DELETE FROM _coord_locks WHERE period = ?`,
          period,
        );
      }
      return Response.json({
        released: true,
        status: this.#statusSnapshot(orgId),
      });
    }

    if (url.pathname === '/step/begin' && request.method === 'POST') {
      const parsed = BeginStepSchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid begin step body' }, { status: 400 });
      }
      const { orgId, period, stepId, estimatedCostMinor } = parsed.data;
      this.#setState('org_id', orgId);

      if (this.#isStopped()) {
        return Response.json(
          {
            error: `Company coordinator for ${orgId} is stopped; refusing new step ${stepId}.`,
            status: this.#statusSnapshot(orgId),
          },
          { status: 409 },
        );
      }

      const est = BigInt(estimatedCostMinor);
      const remaining = this.#budgetRemaining();
      if (est > remaining) {
        return Response.json(
          {
            error: `Company budget exhausted for ${orgId}.`,
            status: this.#statusSnapshot(orgId),
          },
          { status: 409 },
        );
      }

      this.ctx.storage.sql.exec(
        `INSERT OR IGNORE INTO _coord_locks (period, workflow_id, acquired_at) VALUES (?, ?, ?)`,
        period,
        `company:${orgId}:close:${period}`,
        new Date().toISOString(),
      );
      this.ctx.storage.sql.exec(
        `INSERT OR REPLACE INTO _coord_inflight (step_id, period, estimated_cost_minor, started_at) VALUES (?, ?, ?, ?)`,
        stepId,
        period,
        estimatedCostMinor,
        new Date().toISOString(),
      );

      return Response.json({
        started: true,
        stepId,
        status: this.#statusSnapshot(orgId),
      });
    }

    if (url.pathname === '/step/finish' && request.method === 'POST') {
      const parsed = FinishStepSchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid finish step body' }, { status: 400 });
      }
      const { orgId, stepId, actualCostMinor } = parsed.data;
      this.#setState('org_id', orgId);

      // IMPORTANT: An already-running step ALWAYS finishes cleanly even if the stop switch is on.
      const remaining = this.#budgetRemaining();
      const cost = BigInt(actualCostMinor);
      const nextRemaining = remaining > cost ? remaining - cost : 0n;
      this.#setState('budget_remaining_minor', nextRemaining.toString());

      this.ctx.storage.sql.exec(
        `DELETE FROM _coord_inflight WHERE step_id = ?`,
        stepId,
      );

      return Response.json({
        finished: true,
        stepId,
        status: this.#statusSnapshot(orgId),
      });
    }

    if (url.pathname === '/internal/purge-org' && request.method === 'POST') {
      const body = (await request.json()) as { orgId: string };
      const countAll = (): number => {
        const s =
          this.ctx.storage.sql
            .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM _coord_state`)
            .toArray()[0]?.c ?? 0;
        const l =
          this.ctx.storage.sql
            .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM _coord_locks`)
            .toArray()[0]?.c ?? 0;
        const i =
          this.ctx.storage.sql
            .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM _coord_inflight`)
            .toArray()[0]?.c ?? 0;
        return Number(s) + Number(l) + Number(i);
      };
      const beforeCount = countAll();
      this.ctx.storage.sql.exec(`DELETE FROM _coord_state`);
      this.ctx.storage.sql.exec(`DELETE FROM _coord_locks`);
      this.ctx.storage.sql.exec(`DELETE FROM _coord_inflight`);
      const afterCount = countAll();
      return Response.json({
        orgId: body.orgId,
        beforeCount,
        deletedCount: beforeCount - afterCount,
        afterCount,
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}

export class GlobalCoordinatorDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS _global_coord_state (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS _global_audit_log (
          audit_id TEXT PRIMARY KEY,
          action TEXT NOT NULL,
          stopped INTEGER NOT NULL,
          reason TEXT NOT NULL,
          correlation_id TEXT NOT NULL,
          recorded_at TEXT NOT NULL
        );
      `);
    });
  }

  #getState(key: string): string | undefined {
    const rows = this.ctx.storage.sql
      .exec<{ value: string }>(
        `SELECT value FROM _global_coord_state WHERE key = ?`,
        key,
      )
      .toArray();
    return rows[0]?.value;
  }

  #setState(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO _global_coord_state (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      key,
      value,
    );
  }

  #dailyRemaining(): bigint {
    const today = new Date().toISOString().slice(0, 10);
    const savedDay = this.#getState('spend_day');
    if (savedDay !== today) {
      this.#setState('spend_day', today);
      this.#setState('daily_spent_minor', '0');
    }
    const spent = BigInt(this.#getState('daily_spent_minor') ?? '0');
    const ceiling = BigInt(
      this.#getState('daily_ceiling_minor') ??
        DEFAULT_GLOBAL_DAILY_CEILING_MINOR.toString(),
    );
    return ceiling > spent ? ceiling - spent : 0n;
  }

  #statusSnapshot() {
    const auditCount =
      this.ctx.storage.sql
        .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM _global_audit_log`)
        .toArray()[0]?.c ?? 0;
    const stopReason = this.#getState('stop_reason');
    return {
      scope: 'global' as const,
      stopped: this.#getState('stopped') === '1',
      ...(stopReason ? { reason: stopReason } : {}),
      activeLocks: [] as string[],
      budgetRemainingMinor: this.#dailyRemaining().toString(),
      inFlightSteps: 0,
      auditCount: Number(auditCount),
    };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const startedAtMs = Date.now();
    const traceCtx = resolveTraceContext(request);

    if (url.pathname === '/status' && request.method === 'GET') {
      return withTraceHeaders(
        Response.json(this.#statusSnapshot()),
        traceCtx.correlationId,
        traceCtx,
      );
    }

    if (url.pathname === '/stop' && request.method === 'POST') {
      const parsed = StopSwitchSchema.safeParse(await request.json());
      if (!parsed.success) {
        return withTraceHeaders(
          Response.json({ error: 'Invalid global stop body' }, { status: 400 }),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      const reason = (parsed.data.reason ?? 'operator_toggle').trim().slice(0, 200);
      this.#setState('stopped', parsed.data.stopped ? '1' : '0');
      this.#setState('stop_reason', reason);
      const auditId = `gaud_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      this.ctx.storage.sql.exec(
        `INSERT INTO _global_audit_log (audit_id, action, stopped, reason, correlation_id, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        auditId,
        parsed.data.stopped ? 'global_stop' : 'global_resume',
        parsed.data.stopped ? 1 : 0,
        reason,
        traceCtx.correlationId,
        new Date().toISOString(),
      );
      emitOtelSpanLog({
        name: 'durable_object.global_coordinator.stop',
        component: 'durable_object',
        action: parsed.data.stopped ? 'global.stop' : 'global.resume',
        correlationId: traceCtx.correlationId,
        traceId: traceCtx.traceId,
        startMs: startedAtMs,
        durationMs: Date.now() - startedAtMs,
        status: 'ok',
      });
      return withTraceHeaders(
        Response.json({ ...this.#statusSnapshot(), auditId }),
        traceCtx.correlationId,
        traceCtx,
      );
    }

    if (url.pathname === '/check-and-reserve' && request.method === 'POST') {
      const parsed = GlobalReserveSchema.safeParse(await request.json());
      if (!parsed.success) {
        return Response.json({ error: 'Invalid reserve body' }, { status: 400 });
      }
      if (this.#getState('stopped') === '1') {
        return Response.json(
          {
            error: 'Global emergency stop switch is active; all new work is halted.',
            status: this.#statusSnapshot(),
          },
          { status: 503 },
        );
      }
      const est = BigInt(parsed.data.estimatedCostMinor);
      const remaining = this.#dailyRemaining();
      if (est > remaining) {
        return Response.json(
          {
            error: 'Global daily spend ceiling reached.',
            status: this.#statusSnapshot(),
          },
          { status: 503 },
        );
      }
      const currentSpent = BigInt(this.#getState('daily_spent_minor') ?? '0');
      this.#setState('daily_spent_minor', (currentSpent + est).toString());
      return Response.json({ allowed: true, status: this.#statusSnapshot() });
    }

    return new Response('Not Found', { status: 404 });
  }
}
