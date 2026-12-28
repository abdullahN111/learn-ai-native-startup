/**
 * Step 35: Public Zero-PII In-Worker Status Page (`GET /status` + `GET /api/v1/status.json`).
 *
 * Security & Privacy Rail:
 * - Strictly public operational status ONLY: zero org IDs, zero customer names, zero emails,
 *   zero internal stack traces, zero secrets.
 * - Reads live `GlobalCoordinatorDO` emergency stop state so activating the startup-wide
 *   stop switch immediately informs customers on `/status` and `/api/v1/status.json`.
 */

import { z } from 'zod';
import { STEP35_SLO_TARGETS } from './slos.js';

export const ComponentHealthStatusSchema = z.enum([
  'operational',
  'degraded',
  'outage',
  'halted',
]);
export type ComponentHealthStatus = z.infer<typeof ComponentHealthStatusSchema>;

export const StatusComponentSchema = z.object({
  id: z.enum([
    'worker_api',
    'mcp_connector',
    'monthly_close_workflows',
    'approvals_and_controls',
    'privacy_filter',
  ]),
  name: z.string().min(1),
  status: ComponentHealthStatusSchema,
  detail: z.string().min(1),
});
export type StatusComponent = z.infer<typeof StatusComponentSchema>;

export const StatusPayloadSchema = z.object({
  service: z.literal('Ledger Desk'),
  overallStatus: ComponentHealthStatusSchema,
  summary: z.string().min(1),
  checkedAt: z.string().min(1),
  correlationId: z.string().min(8),
  components: z.array(StatusComponentSchema).length(5),
  sloTargets: z.object({
    monthlyCloseDelivery: z.string().min(1),
    approvalAndStopAvailability: z.string().min(1),
    unitCostGuardrail: z.string().min(1),
  }),
  securityPageRef: z.string().min(1),
});
export type StatusPayload = z.infer<typeof StatusPayloadSchema>;

export function buildPublicStatusPayload(params: {
  readonly correlationId: string;
  readonly globalStopped: boolean;
  readonly privacyFilterConfigured: boolean;
  readonly checkedAt?: string;
}): StatusPayload {
  const checkedAt = params.checkedAt ?? new Date().toISOString();
  const overallStatus: ComponentHealthStatus = params.globalStopped
    ? 'halted'
    : 'operational';

  const components: StatusComponent[] = [
    {
      id: 'worker_api',
      name: 'Worker & Public API',
      status: params.globalStopped ? 'degraded' : 'operational',
      detail: params.globalStopped
        ? 'Emergency maintenance stop is active; read-only status and diagnostics remain available.'
        : 'HTTP API, Better Auth sign-in, and WhatsApp intake are operating normally.',
    },
    {
      id: 'mcp_connector',
      name: 'MCP Connector & Apps (/mcp)',
      status: params.globalStopped ? 'degraded' : 'operational',
      detail: params.globalStopped
        ? 'Write actions are paused under global stop switch; read-only summaries remain available.'
        : 'Stateless MCP connector and interactive review screen are operating normally.',
    },
    {
      id: 'monthly_close_workflows',
      name: 'Monthly Close Workflows',
      status: params.globalStopped ? 'halted' : 'operational',
      detail: params.globalStopped
        ? 'New monthly close runs are paused by the global emergency stop switch while in-flight steps finish safely.'
        : 'Durable month-end close workflows and queue consumers are operating normally.',
    },
    {
      id: 'approvals_and_controls',
      name: 'Approvals & Stop Switches',
      status: 'operational',
      detail: params.globalStopped
        ? 'Global emergency stop switch is engaged; human governance controls remain reachable.'
        : 'Signed ACCA approval gates and coordinator stop switches are operating normally.',
    },
    {
      id: 'privacy_filter',
      name: 'Privacy Filter Control',
      status: 'operational',
      detail: params.privacyFilterConfigured
        ? 'Self-hosted privacy filter service and deterministic regional redaction rails are active.'
        : 'Fail-closed deterministic regional redaction rails active (container endpoint deployed post-freeze).',
    },
  ];

  return StatusPayloadSchema.parse({
    service: 'Ledger Desk',
    overallStatus,
    summary: params.globalStopped
      ? 'Scheduled or emergency work pause active (GlobalCoordinatorDO stop switch engaged). Customer data remains isolated and safe.'
      : 'All core Ledger Desk systems are operational.',
    checkedAt,
    correlationId: params.correlationId,
    components,
    sloTargets: {
      monthlyCloseDelivery: `>= ${STEP35_SLO_TARGETS.monthlyCloseDeliveryPct}% within ${STEP35_SLO_TARGETS.month2PlusBusinessDays} business days (Month 2+; ${STEP35_SLO_TARGETS.month1MinBusinessDays}–${STEP35_SLO_TARGETS.month1MaxBusinessDays} business days Month 1)`,
      approvalAndStopAvailability: `>= ${STEP35_SLO_TARGETS.approvalAndStopAvailabilityPct}% valid approval and stop-switch actions without 5xx/timeout`,
      unitCostGuardrail: `Internal AI + runtime ceiling monitored against PKR ${STEP35_SLO_TARGETS.maxCloseCostPkr.toFixed(2)}/close`,
    },
    securityPageRef: 'venture/docs/security/security-page.md',
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function statusBadgeColor(status: ComponentHealthStatus): string {
  switch (status) {
    case 'operational':
      return '#166534';
    case 'degraded':
      return '#92400e';
    case 'halted':
      return '#9a3412';
    case 'outage':
      return '#991b1b';
  }
}

export function renderPublicStatusHtml(payload: StatusPayload): string {
  const rows = payload.components
    .map(
      (c) => `
      <li class="row">
        <div>
          <div class="name">${escapeHtml(c.name)}</div>
          <div class="detail">${escapeHtml(c.detail)}</div>
        </div>
        <span class="badge" style="background:${statusBadgeColor(c.status)}">${escapeHtml(c.status.toUpperCase())}</span>
      </li>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Ledger Desk Status</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; }
    main { max-width: 760px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    h1 { margin: 0 0 8px 0; font-size: 1.5rem; }
    .banner { padding: 12px 16px; border-radius: 8px; color: #fff; font-weight: 600; margin: 16px 0; }
    ul { list-style: none; padding: 0; margin: 16px 0; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 12px 0; border-bottom: 1px solid #e2e8f0; }
    .name { font-weight: 600; }
    .detail { color: #475569; font-size: 0.9rem; margin-top: 4px; }
    .badge { color: #fff; font-size: 0.75rem; font-weight: 700; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
    .meta { color: #64748b; font-size: 0.85rem; margin-top: 16px; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <main>
    <h1>Ledger Desk Status</h1>
    <p>Live service status for Ledger Desk. This page contains zero customer data or personal details.</p>
    <div class="banner" style="background:${statusBadgeColor(payload.overallStatus)}">
      ${escapeHtml(payload.overallStatus.toUpperCase())} — ${escapeHtml(payload.summary)}
    </div>
    <ul>
      ${rows}
    </ul>
    <section>
      <h2>Published Service Level Targets</h2>
      <p><strong>Monthly Close Delivery:</strong> ${escapeHtml(payload.sloTargets.monthlyCloseDelivery)}</p>
      <p><strong>Approval &amp; Stop-Switch Availability:</strong> ${escapeHtml(payload.sloTargets.approvalAndStopAvailability)}</p>
    </section>
    <div class="meta">
      Checked at <code>${escapeHtml(payload.checkedAt)}</code> · Trace <code>${escapeHtml(payload.correlationId)}</code> · JSON feed: <code>/api/v1/status.json</code>
    </div>
  </main>
</body>
</html>`;
}
