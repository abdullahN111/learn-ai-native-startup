import { z } from 'zod';
import { formatExactMinorUnits, parseExactMoney } from './dsor/money.js';
import {
  ApprovalRespondRequestSchema,
  AskRequestSchema,
  PublicAskBooksRequestSchema,
  PublicCoordinatorStopRequestSchema,
  PublicRecordExpenseRequestSchema,
  PublicStartCloseRequestSchema,
  PublicWhatsappLinkConfirmSchema,
  PublicWhatsappOutboundPolicySchema,
  PublicWhatsappUnlinkSchema,
  PublicWorkerMessageRequestSchema,
  type Env,
} from './contracts.js';
import {
  isTestFlagEnabled,
  MissingSecretError,
  missingSecretResponse,
  requireRuntimeSecret,
  timingSafeSecretEqual,
} from './security/secrets.js';
import { validateReceiptAttachment } from './security/input-guards.js';
import { AuthDoorDO } from './auth/auth-door-do.js';
import { assertRoleCanPerform } from './auth/roles.js';
import {
  detectCrossTenantSpoof,
  enforceTenantPaidAccess,
  resolveTenantContext,
} from './auth/tenant.js';
import {
  CompletePaymentInputSchema,
  createBillingProvider,
  evaluateCloseTierGate,
  MeterCloseOutcomeInputSchema,
  OpenDisputeInputSchema,
  renderBillingPayHtml,
  ResolveDisputeInputSchema,
  UpdateBillingStatusInputSchema,
  verifyStripeWebhookSignature,
  type BillingAccountState,
  type BillingMeterEvent,
} from './billing/index.js';
import { verifyApprovalToken } from './approvals/signed-links.js';
import {
  handleWhatsappWebhookPost,
  handleWhatsappWebhookVerify,
} from './channels/whatsapp.js';
import {
  CompanyCoordinatorDO,
  GlobalCoordinatorDO,
} from './coordinator/index.js';
import {
  KSOR_ADMITTED_RULES,
  KSOR_BUILD_ID,
  KSOR_DRAFTS_ADMITTED,
} from './ksor/admitted-rules.js';
import { handleMcpRequest } from './mcp/server.js';
import { PiLedgerWorker } from './pi-worker.js';
import { renderSignedApprovalHtmlPage } from './screens/render-approval-page.js';
import {
  getReviewDraftDO,
  ReviewDraftDO,
  type MonthlyReviewDraft,
} from './screens/review-draft-do.js';
import type { ReviewScreenPayload } from './screens/types.js';
import {
  attachDraftToReviewPayload,
  parseBankEasypaisaStatement,
  ParseStatementInputSchema,
} from './tools/index.js';
import { SdkLedgerWorker } from './sdk-worker.js';
import {
  evaluateFirstWorkingDay,
  verifyWebhookSignature,
} from './webhooks/bank-feed.js';
import { MonthlyCloseWorkflow } from './workflows/monthly-close.js';
import { DocumentIngestWorkflow } from './workflows/document-ingest.js';
import { DreamWorkflow } from './workflows/dream.js';
import { OrgProcessStoreDO } from './workflows/org-process-store.js';
import {
  resolveCorrelationId,
  withCorrelationHeader,
} from './usage/correlation.js';
import {
  buildPublicStatusPayload,
  emitOtelSpanLog,
  renderPublicStatusHtml,
  resolveTraceContext,
  withTraceHeaders,
} from './observability/index.js';
import { PublicImportRecordsRequestSchema } from './dsor/import-records.js';
import {
  detectContactPii,
  FeedbackKindSchema,
  PublicCreateFeedbackRequestSchema,
} from './feedback/types.js';
import { ApiKeyDirectoryDO } from './api/api-keys.js';
import { buildLedgerDeskOpenApiDocument } from './api/openapi.js';
import {
  checkApiKeyScopeForV1Path,
  extractBearerApiKey,
  getPlatformControl,
  handleStep29V1Routes,
  resolveBearerApiKeyTenant,
} from './api/public-api.js';
import { attachRateLimitHeaders } from './api/rate-limiter.js';
import { PlatformControlDO } from './platform/platform-do.js';
import { assertR2KeyBelongsToOrg } from './connectors/index.js';
import {
  authorizeDeletionAdmin,
  DeleteCompanyRequestSchema,
  DeleteConversationRequestSchema,
  executeWorkerCompanyDeletion,
  executeWorkerConversationDeletion,
} from './deletion/index.js';
import {
  ConfirmAccessReviewRequestSchema,
  DataExportRequestSchema,
  GenerateAccessReviewRequestSchema,
  RETENTION_POLICY_BY_CLASS,
  RunRetentionRequestSchema,
  type AccessReviewApiKeyItem,
  type AccessReviewConnectorItem,
  type AccessReviewMemberItem,
  type AccessReviewWhatsappItem,
} from './security/compliance.js';
import { getApiKeyDirectory } from './api/public-api.js';
import {
  ApproveOutreachBatchSchema,
  ChannelFunnelInputSchema,
  computeChannelFunnelAndCac,
  computeTwoTierPartnerFunnel,
  CronDraftRequestSchema,
  detectOutreachPii,
  ProspectIdSchema,
  SendOutreachBatchSchema,
  TwoTierPartnerFunnelInputSchema,
  UpdateProspectStatusSchema,
  validateAnonymizedProspect,
} from './channel/index.js';
import {
  AdminCronWeeklyBriefRequestSchema,
  GenerateWeeklyBriefRequestSchema,
  isoWeekFromDate,
  INTERNAL_TENANT_ORG_ID,
  MONDAY_BRIEF_CRON_EXPRESSION,
} from './operations/index.js';
import {
  AdminDreamCronRequestSchema,
  ApproveMemoryRequestSchema,
  evaluateCandidateWithGate,
  GateEvaluateRequestSchema,
  MemorySearchRequestSchema,
  RecordExperienceInputSchema,
  runDreamModelQualifyingEval,
  WEEKLY_DREAM_CRON_EXPRESSION,
} from './learning/index.js';
import {
  assertSsoCallbackTransportAllowed,
  RegisterSsoProviderRequestSchema,
  SsoCallbackRequestSchema,
  VerifySsoDomainRequestSchema,
} from './auth/sso.js';
import {
  AdminSandboxResetRequestSchema,
  assertSandboxResetAllowed,
  buildSandboxSeedDataset,
  SANDBOX_ACTIVE_PERIOD,
  SANDBOX_COMPANY_NAME,
  SANDBOX_RESET_CRON_EXPRESSION,
  SANDBOX_TENANT_ORG_ID,
  SandboxSessionRequestSchema,
} from './sandbox/index.js';
import {
  AdminGtmWeeklyCronRequestSchema,
  ApproveGtmContentBatchSchema,
  ApproveGtmOutreachBatchSchema,
  auditBrandVoiceCopy,
  BrandVoiceAuditInputSchema,
  GtmContentCronDraftRequestSchema,
  GtmOutreachCronDraftRequestSchema,
  PublishGtmContentBatchSchema,
  RunGtmPipelineReportRequestSchema,
  SendGtmOutreachBatchSchema,
  validateAnonymizedGtmDeal,
  validateGtmDealStageUpdate,
} from './gtm/index.js';

export {
  AuthDoorDO,
  PiLedgerWorker,
  SdkLedgerWorker,
  CompanyCoordinatorDO,
  GlobalCoordinatorDO,
  OrgProcessStoreDO,
  ReviewDraftDO,
  PlatformControlDO,
  ApiKeyDirectoryDO,
  MonthlyCloseWorkflow,
  DocumentIngestWorkflow,
  DreamWorkflow,
};

// Step 24 (SEC-14): All signing secrets are loaded fail-closed via `requireRuntimeSecret()`
// in `src/security/secrets.ts` (zero hardcoded production fallbacks).

interface QueueEventMessage {
  readonly kind?: 'mcp_lifecycle_event' | 'bank_feed' | 'outbound_webhook';
  readonly orgId: string;
  readonly eventId: string;
  readonly outboxId?: string;
  readonly deliveryId?: string;
  readonly subscriptionId?: string;
  readonly eventType: string;
  readonly workflowInstanceId?: string;
  readonly event?: Record<string, unknown>;
}

function extractVerifiedHeaders(request: Request): {
  userId: string;
  orgId: string;
  role: 'owner' | 'staff' | 'reviewer:expert';
} | null {
  const userId = request.headers.get('x-test-auth-user')?.trim();
  const orgId = request.headers.get('x-test-auth-org')?.trim();
  const role = request.headers.get('x-test-auth-role')?.trim();
  if (
    !userId ||
    !orgId ||
    (role !== 'owner' && role !== 'staff' && role !== 'reviewer:expert')
  ) {
    return null;
  }
  return { userId, orgId, role };
}

function getOrgProcessStore(env: Env, orgId: string): DurableObjectStub {
  if (!env.ORG_PROCESS_STORE) {
    throw new Error('ORG_PROCESS_STORE Durable Object binding is missing.');
  }
  return env.ORG_PROCESS_STORE.get(
    env.ORG_PROCESS_STORE.idFromName(`company:${orgId}:process-store`),
  );
}

function getCompanyCoordinator(env: Env, orgId: string): DurableObjectStub {
  if (!env.COMPANY_COORDINATOR) {
    throw new Error('COMPANY_COORDINATOR Durable Object binding is missing.');
  }
  return env.COMPANY_COORDINATOR.get(
    env.COMPANY_COORDINATOR.idFromName(`company:${orgId}:coordinator`),
  );
}

function getGlobalCoordinator(env: Env): DurableObjectStub {
  if (!env.GLOBAL_COORDINATOR) {
    throw new Error('GLOBAL_COORDINATOR Durable Object binding is missing.');
  }
  return env.GLOBAL_COORDINATOR.get(
    env.GLOBAL_COORDINATOR.idFromName('worker:global:coordinator'),
  );
}

function getAuthDoor(env: Env): DurableObjectStub {
  if (!env.AUTH_DOOR) {
    throw new Error('AUTH_DOOR Durable Object binding is missing.');
  }
  return env.AUTH_DOOR.get(env.AUTH_DOOR.idFromName('global:auth-door'));
}

function workflowBelongsToOrg(workflowId: string, orgId: string): boolean {
  return workflowId.startsWith(`company:${orgId}:close:`);
}

async function routeStep16Ask(
  namespace: DurableObjectNamespace,
  request: Request,
): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const rawBody: unknown = await request.json();
  const parsed = AskRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid request body', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const stub = namespace.get(namespace.idFromName(parsed.data.sessionId));
  return stub.fetch('https://ledger-desk.internal/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(parsed.data),
  });
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    // =========================================================================
    // Step 35: Public Zero-PII Status Page (`GET /status` + `GET /api/v1/status.json`)
    // Never exposes org IDs, customer data, or internal stack traces.
    // =========================================================================
    if (
      (url.pathname === '/status' || url.pathname === '/api/v1/status.json') &&
      request.method === 'GET'
    ) {
      const startedAtMs = Date.now();
      const traceCtx = resolveTraceContext(request);
      let globalStopped = false;
      try {
        if (env.GLOBAL_COORDINATOR) {
          const gRes = await getGlobalCoordinator(env).fetch(
            'https://ledger-desk.internal/status',
            {
              method: 'GET',
              headers: {
                'x-correlation-id': traceCtx.correlationId,
                traceparent: traceCtx.traceparent,
              },
            },
          );
          if (gRes.ok) {
            const gBody = (await gRes.json()) as { stopped?: boolean };
            globalStopped = Boolean(gBody.stopped);
          }
        }
      } catch {
        globalStopped = false;
      }

      const statusPayload = buildPublicStatusPayload({
        correlationId: traceCtx.correlationId,
        globalStopped,
        privacyFilterConfigured: Boolean(
          env.PRIVACY_FILTER_URL?.trim(),
        ),
      });

      emitOtelSpanLog({
        name: 'http.status',
        component: 'http',
        action: `GET ${url.pathname}`,
        correlationId: traceCtx.correlationId,
        traceId: traceCtx.traceId,
        startMs: startedAtMs,
        durationMs: Date.now() - startedAtMs,
        status: 'ok',
        attributes: { 'http.status_code': 200 },
      });

      if (url.pathname === '/api/v1/status.json') {
        const res = Response.json(statusPayload, {
          status: 200,
          headers: {
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          },
        });
        return withTraceHeaders(res, traceCtx.correlationId, traceCtx);
      }

      const html = renderPublicStatusHtml(statusPayload);
      const htmlRes = new Response(html, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'referrer-policy': 'no-referrer',
          'x-frame-options': 'DENY',
          'x-content-type-options': 'nosniff',
          'content-security-policy':
            "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none';",
        },
      });
      return withTraceHeaders(htmlRes, traceCtx.correlationId, traceCtx);
    }

    // =========================================================================
    // Step 47: Public Self-Serve Sandbox Info & Session + Enterprise SSO Callback
    // Strictly isolated to `org_ledger_desk_sandbox` (100% synthetic data) and
    // org-bound OIDC/SAML providers (`@better-auth/sso`, default role `viewer`).
    // =========================================================================
    if (url.pathname === '/api/v1/sandbox/info' && request.method === 'GET') {
      const traceCtx = resolveTraceContext(request);
      const seed = buildSandboxSeedDataset();
      await getOrgProcessStore(env, SANDBOX_TENANT_ORG_ID).fetch(
        'https://ledger-desk.internal/internal/sandbox/ensure-seeded',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orgId: SANDBOX_TENANT_ORG_ID }),
        },
      );
      return withTraceHeaders(
        Response.json({
          orgId: SANDBOX_TENANT_ORG_ID,
          companyName: SANDBOX_COMPANY_NAME,
          syntheticOnly: true,
          resetSchedule: SANDBOX_RESET_CRON_EXPRESSION,
          activePeriod: SANDBOX_ACTIVE_PERIOD,
          seededEntryCount: seed.entries.length,
          openSuspenseCount: seed.entries.filter((e) => e.category === 'suspense')
            .length,
          walkthroughDoc: 'venture/docs/enterprise/demo.md',
        }),
        traceCtx.correlationId,
        traceCtx,
      );
    }

    if (
      url.pathname === '/api/v1/sandbox/session' &&
      request.method === 'POST'
    ) {
      const traceCtx = resolveTraceContext(request);
      let rawBody: unknown;
      try {
        rawBody = await request.json();
      } catch {
        rawBody = {};
      }
      const parsed = SandboxSessionRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return withTraceHeaders(
          Response.json(
            { error: 'Invalid sandbox session request.', details: parsed.error.flatten() },
            { status: 400 },
          ),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      await getOrgProcessStore(env, SANDBOX_TENANT_ORG_ID).fetch(
        'https://ledger-desk.internal/internal/sandbox/ensure-seeded',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orgId: SANDBOX_TENANT_ORG_ID }),
        },
      );
      const res = await getAuthDoor(env).fetch(
        'https://ledger-desk.internal/internal/sandbox/session',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      return withTraceHeaders(res, traceCtx.correlationId, traceCtx);
    }

    if (
      url.pathname === '/api/v1/enterprise/sso/callback' &&
      request.method === 'POST'
    ) {
      const traceCtx = resolveTraceContext(request);
      // Step 47 Phase 3 Option C: fail closed on unsigned JSON SSO callbacks outside local dev test mode
      const transportCheck = assertSsoCallbackTransportAllowed({
        allowLocalDevOauth: isTestFlagEnabled(env, 'ALLOW_LOCAL_DEV_OAUTH'),
      });
      if (!transportCheck.allowed) {
        return withTraceHeaders(
          Response.json(
            { error: transportCheck.reason, code: transportCheck.code },
            { status: transportCheck.status },
          ),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      let rawBody: unknown;
      try {
        rawBody = await request.json();
      } catch {
        return withTraceHeaders(
          Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      const parsed = SsoCallbackRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return withTraceHeaders(
          Response.json(
            { error: 'Invalid SSO callback payload.', details: parsed.error.flatten() },
            { status: 400 },
          ),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      const res = await getAuthDoor(env).fetch(
        'https://ledger-desk.internal/internal/sso/callback',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      return withTraceHeaders(res, traceCtx.correlationId, traceCtx);
    }

    // Step 47: Platform-admin nightly/manual deterministic sandbox reset
    if (
      url.pathname === '/api/v1/admin/sandbox/reset' &&
      request.method === 'POST'
    ) {
      const traceCtx = resolveTraceContext(request);
      let expectedSecret: string;
      try {
        expectedSecret = requireRuntimeSecret(env, 'PLATFORM_ADMIN_SECRET');
      } catch (err) {
        if (err instanceof MissingSecretError) {
          return withTraceHeaders(
            missingSecretResponse(),
            traceCtx.correlationId,
            traceCtx,
          );
        }
        throw err;
      }
      const provided = request.headers.get('x-platform-admin-secret')?.trim() ?? '';
      if (!provided) {
        const hasCookie = Boolean(request.headers.get('cookie')?.trim());
        return withTraceHeaders(
          Response.json(
            { error: hasCookie ? 'Forbidden: platform admin secret required.' : 'Unauthorized: platform admin secret required.' },
            { status: hasCookie ? 403 : 401 },
          ),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      if (!timingSafeSecretEqual(provided, expectedSecret)) {
        return withTraceHeaders(
          Response.json({ error: 'Forbidden: invalid platform admin secret.' }, { status: 403 }),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      let rawBody: unknown;
      try {
        rawBody = await request.json();
      } catch {
        return withTraceHeaders(
          Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      const parsed = AdminSandboxResetRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return withTraceHeaders(
          Response.json(
            { error: 'Invalid sandbox reset request.', details: parsed.error.flatten() },
            { status: 400 },
          ),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      const guard = assertSandboxResetAllowed(parsed.data.orgId);
      if (!guard.allowed) {
        return withTraceHeaders(
          Response.json({ error: guard.reason, code: guard.code }, { status: 403 }),
          traceCtx.correlationId,
          traceCtx,
        );
      }
      const res = await getOrgProcessStore(env, SANDBOX_TENANT_ORG_ID).fetch(
        'https://ledger-desk.internal/internal/sandbox/reset',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(parsed.data),
        },
      );
      return withTraceHeaders(res, traceCtx.correlationId, traceCtx);
    }

    // =========================================================================
    // Step 37: Hosted Payment Page Outside Chat (`GET /billing/pay`)
    // Always readable even when account is unpaid / past_due / suspended.
    // =========================================================================
    if (url.pathname === '/billing/pay' && request.method === 'GET') {
      const correlationId = resolveCorrelationId(request);
      const tenantRes = await resolveTenantContext(request, env);
      if (!tenantRes.ok) {
        return withCorrelationHeader(
          Response.json({ error: tenantRes.error }, { status: tenantRes.status }),
          correlationId,
        );
      }
      const tenant = tenantRes.context;
      const invRes = await getOrgProcessStore(env, tenant.orgId).fetch(
        `https://ledger-desk.internal/internal/billing/invoices?orgId=${encodeURIComponent(tenant.orgId)}`,
        { method: 'GET' },
      );
      const invData = (await invRes.json()) as {
        account: BillingAccountState;
        events: BillingMeterEvent[];
      };
      const reqInvoiceId = url.searchParams.get('invoiceId')?.trim();
      const matchedEvent =
        invData.events.find(
          (e) =>
            reqInvoiceId
              ? e.providerInvoiceId === reqInvoiceId
              : e.providerInvoiceId === invData.account.openInvoiceId,
        ) ?? null;
      const provider = createBillingProvider(env);
      const html = renderBillingPayHtml({
        account: invData.account,
        invoiceEvent: matchedEvent,
        providerName: provider.providerName,
      });
      return withCorrelationHeader(
        new Response(html, {
          status: 200,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store, private',
            'referrer-policy': 'no-referrer',
            'x-frame-options': 'DENY',
            'x-content-type-options': 'nosniff',
            'content-security-policy':
              "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self';",
          },
        }),
        correlationId,
      );
    }

    // =========================================================================
    // Step 37: Signed Stripe Test-Mode Webhook Receiver (`POST /api/v1/billing/webhooks/stripe`)
    // Verifies HMAC-SHA256 `Stripe-Signature` via Web Crypto before mutating billing state.
    // =========================================================================
    if (
      url.pathname === '/api/v1/billing/webhooks/stripe' &&
      request.method === 'POST'
    ) {
      const correlationId = resolveCorrelationId(request);
      const rawBody = await request.text();
      const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
      if (!webhookSecret) {
        return withCorrelationHeader(
          Response.json(
            { error: 'Stripe webhook secret is not configured.' },
            { status: 500 },
          ),
          correlationId,
        );
      }
      const sigCheck = await verifyStripeWebhookSignature({
        rawBody,
        signatureHeader: request.headers.get('stripe-signature'),
        webhookSecret,
      });
      if (!sigCheck.valid) {
        return withCorrelationHeader(
          Response.json(
            { error: sigCheck.reason ?? 'Invalid Stripe webhook signature.' },
            { status: 401 },
          ),
          correlationId,
        );
      }
      let evt: {
        id?: string;
        type?: string;
        data?: { object?: { id?: string; metadata?: { org_id?: string; orgId?: string } } };
      };
      try {
        evt = JSON.parse(rawBody) as typeof evt;
      } catch {
        return withCorrelationHeader(
          Response.json({ error: 'Invalid JSON webhook body.' }, { status: 400 }),
          correlationId,
        );
      }
      const obj = evt.data?.object;
      const targetOrgId = obj?.metadata?.org_id ?? obj?.metadata?.orgId;
      if (evt.type === 'invoice.paid' && targetOrgId && obj?.id) {
        await getOrgProcessStore(env, targetOrgId).fetch(
          'https://ledger-desk.internal/internal/billing/pay-complete',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: targetOrgId,
              invoiceId: obj.id,
              paymentRail: 'stripe_card',
            }),
          },
        );
      } else if (evt.type === 'invoice.payment_failed' && targetOrgId) {
        await getOrgProcessStore(env, targetOrgId).fetch(
          'https://ledger-desk.internal/internal/billing/update',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: targetOrgId,
              patch: { billingStatus: 'past_due' },
            }),
          },
        );
      }
      return withCorrelationHeader(
        Response.json({ received: true, eventType: evt.type ?? 'unknown' }, { status: 200 }),
        correlationId,
      );
    }

    // =========================================================================
    // Step 20 & 21: Better Auth + Organization Plugin + MCP OAuth 2.1 Discovery
    // =========================================================================
    if (
      url.pathname.startsWith('/api/auth') ||
      url.pathname.startsWith('/.well-known/oauth-') ||
      url.pathname.startsWith('/.well-known/openid-configuration')
    ) {
      return getAuthDoor(env).fetch(request);
    }

    // =========================================================================
    // Step 21: Stateless Remote MCP Server (`/mcp`, createMcpHandler)
    // =========================================================================
    if (url.pathname === '/mcp') {
      return handleMcpRequest(request, env, ctx);
    }

    // =========================================================================
    // Step 22: Signed Approval Link HTML Page (One Screen, Two Faces)
    // Renders the exact same React `ReviewScreen` component used by `ui://`
    // behind Better Auth + live DB role + named-reviewer + snapshot-hash checks.
    // =========================================================================
    const approvalPageMatch = url.pathname.match(/^\/approvals\/([^/]+)$/);
    if (approvalPageMatch?.[1] && request.method === 'GET') {
      const tenantRes = await resolveTenantContext(request, env);
      if (!tenantRes.ok) {
        return Response.json(
          { error: tenantRes.error },
          { status: tenantRes.status },
        );
      }
      const tenant = tenantRes.context;
      const spoof = detectCrossTenantSpoof({
        request,
        verifiedOrgId: tenant.orgId,
      });
      if (spoof.spoofed) {
        return Response.json({ error: spoof.reason }, { status: 403 });
      }
      const approvalId = decodeURIComponent(approvalPageMatch[1]);
      const token = url.searchParams.get('token')?.trim() ?? '';
      if (!token) {
        return Response.json(
          { error: 'Missing signed approval token.' },
          { status: 400 },
        );
      }

      const pageRes = await getOrgProcessStore(env, tenant.orgId).fetch(
        'https://ledger-desk.internal/internal/approvals/page-data',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            orgId: tenant.orgId,
            userId: tenant.userId,
            role: tenant.role,
            approvalId,
            token,
          }),
        },
      );
      const pageData = (await pageRes.json()) as {
        ok?: boolean;
        error?: string;
        payload?: ReviewScreenPayload;
      };
      if (!pageRes.ok || !pageData.ok || !pageData.payload) {
        return Response.json(
          { error: pageData.error ?? 'Forbidden' },
          { status: pageRes.status || 403 },
        );
      }

      let hydratedPayload = pageData.payload;
      if (env.REVIEW_DRAFT) {
        const draftStub = getReviewDraftDO(env, tenant.orgId, tenant.userId);
        const draftRes = await draftStub.fetch(
          'https://ledger-desk.internal/internal/draft/get',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              month: hydratedPayload.month,
            }),
          },
        );
        if (draftRes.ok) {
          const draft = (await draftRes.json()) as MonthlyReviewDraft;
          hydratedPayload = attachDraftToReviewPayload(hydratedPayload, draft);
        }
      }

      const html = renderSignedApprovalHtmlPage({
        data: hydratedPayload,
        approvalId,
        token,
      });
      return new Response(html, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store, private',
          'referrer-policy': 'no-referrer',
          'x-frame-options': 'DENY',
          'x-content-type-options': 'nosniff',
          'content-security-policy':
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self';",
        },
      });
    }

    // =========================================================================
    // Step 20: WhatsApp Business Cloud API Channel (/channels/whatsapp)
    // =========================================================================
    if (url.pathname === '/channels/whatsapp') {
      if (request.method === 'GET') {
        return handleWhatsappWebhookVerify(request, env);
      }
      if (request.method === 'POST') {
        return handleWhatsappWebhookPost(request, env);
      }
      return new Response('Method Not Allowed', { status: 405 });
    }

// =========================================================================
    // Step 33: Platform-Admin-Gated Scheduled Data Retention Runner
    // =========================================================================
    if (
      url.pathname === '/internal/admin/retention/run' &&
      request.method === 'POST'
    ) {
      const authErr = authorizeDeletionAdmin(request, env);
      if (authErr) return authErr;
      let rawBody: unknown;
      try {
        rawBody = await request.json();
      } catch {
        return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
      }
      const parsed = RunRetentionRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return Response.json(
          { error: 'Invalid retention run body', details: parsed.error.flatten() },
          { status: 400 },
        );
      }
      const nowIso = parsed.data.nowIso ?? new Date().toISOString();
      const cancelledSet = new Set(parsed.data.cancelledOrgIds ?? []);
      const runs: unknown[] = [];

      for (const orgId of parsed.data.orgIds) {
        const extraDeletedCounts: Record<string, number> = {};

        // 1. Purge expired WhatsApp link codes (>1d) & processed messages (>30d) in AuthDoorDO
        const authPurgeRes = await getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/org/retention-purge',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ orgId, nowIso }),
          },
        );
        if (authPurgeRes.ok) {
          const authData = (await authPurgeRes.json()) as {
            deletedCounts?: Record<string, number>;
          };
          Object.assign(extraDeletedCounts, authData.deletedCounts ?? {});
        }

        // 2. Purge expired routing events (>90d) in PlatformControlDO
        if (env.PLATFORM_CONTROL) {
          const platRes = await getPlatformControl(env, orgId).fetch(
            'https://ledger-desk.internal/internal/retention-purge',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ orgId, nowIso }),
            },
          );
          if (platRes.ok) {
            const platData = (await platRes.json()) as {
              deletedCounts?: Record<string, number>;
            };
            Object.assign(extraDeletedCounts, platData.deletedCounts ?? {});
          }
        }

        // 3. Purge expired DO operational logs (>90d) & record immutable retention proof + audit event
        const runRes = await getOrgProcessStore(env, orgId).fetch(
          'https://ledger-desk.internal/internal/security/retention/run',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId,
              nowIso,
              cancelledPastGrace: cancelledSet.has(orgId),
              extraDeletedCounts,
            }),
          },
        );
        if (runRes.ok) {
          runs.push(await runRes.json());
        }
      }

      return Response.json({ executedAt: nowIso, runs });
    }

    // =========================================================================
    // Step 20: Customer Door (/api/v1/*) — Strictly Better Auth + Single Tenant
    // Module + Live DB Membership Re-Check + Single Role Contract Table.
    // ZERO x-test-auth-* bypass headers accepted anywhere under /api/v1/*.
    // =========================================================================
    if (url.pathname.startsWith('/api/v1/')) {
      const startedAtMs = Date.now();
      const traceCtx = resolveTraceContext(request);
      const correlationId = traceCtx.correlationId;

      // Step 29: Public OpenAPI 3.1 contract generated from single tool layer (zero tenant data)
      if (url.pathname === '/api/v1/openapi.json' && request.method === 'GET') {
        return withCorrelationHeader(
          Response.json(
            buildLedgerDeskOpenApiDocument(env.BETTER_AUTH_BASE_URL),
          ),
          correlationId,
        );
      }

      // Step 35 Phase 3: Dedicated Production-Enabled Platform-Admin Global Stop Switch
      // Outside ENABLE_LEGACY_TEST_ROUTES; strictly gated by PLATFORM_ADMIN_SECRET (never tenant roles).
      // Requires explicit `confirmGlobalStop: true` + `reason`, records append-only audit in
      // GlobalCoordinatorDO (`_global_audit_log`) + OTel span, and updates `/status` automatically.
      if (
        url.pathname === '/api/v1/admin/coordinator/global/stop' &&
        request.method === 'POST'
      ) {
        const authErr = authorizeDeletionAdmin(request, env);
        if (authErr) return withTraceHeaders(authErr, correlationId, traceCtx);
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return withTraceHeaders(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
            traceCtx,
          );
        }
        const stopped =
          typeof rawBody.stopped === 'boolean' ? rawBody.stopped : null;
        const reason =
          typeof rawBody.reason === 'string' ? rawBody.reason.trim() : '';
        const confirmed = rawBody.confirmGlobalStop === true;
        if (stopped === null || !confirmed || reason.length < 5) {
          return withTraceHeaders(
            Response.json(
              {
                error:
                  'Global stop requires boolean `stopped`, `confirmGlobalStop: true`, and a non-empty `reason` (min 5 chars).',
              },
              { status: 400 },
            ),
            correlationId,
            traceCtx,
          );
        }
        const stopRes = await getGlobalCoordinator(env).fetch(
          'https://ledger-desk.internal/stop',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-correlation-id': correlationId,
              traceparent: traceCtx.traceparent,
            },
            body: JSON.stringify({ stopped, reason }),
          },
        );
        emitOtelSpanLog({
          name: 'admin.global_coordinator.stop',
          component: 'http',
          action: stopped ? 'admin.global_stop' : 'admin.global_resume',
          correlationId,
          traceId: traceCtx.traceId,
          startMs: startedAtMs,
          durationMs: Date.now() - startedAtMs,
          status: stopRes.ok ? 'ok' : 'error',
          attributes: { 'http.status_code': stopRes.status },
        });
        return withTraceHeaders(stopRes, correlationId, traceCtx);
      }

      // Step 48: Audited Service Identity Monday Weekly GTM Content + Pipeline Report Cron Endpoint
      // Strictly gated by PLATFORM_ADMIN_SECRET (fails closed 403 on missing/invalid secret).
      if (
        url.pathname === '/api/v1/admin/gtm/cron/weekly-run' &&
        request.method === 'POST'
      ) {
        let expectedAdminSecret: string;
        try {
          expectedAdminSecret = requireRuntimeSecret(
            env,
            'PLATFORM_ADMIN_SECRET',
          );
        } catch (err) {
          if (err instanceof MissingSecretError) {
            return withTraceHeaders(
              missingSecretResponse(),
              correlationId,
              traceCtx,
            );
          }
          throw err;
        }
        const providedSecret =
          request.headers.get('x-platform-admin-secret')?.trim() ?? '';
        if (
          !providedSecret ||
          !timingSafeSecretEqual(providedSecret, expectedAdminSecret)
        ) {
          return withTraceHeaders(
            Response.json(
              { error: 'Forbidden: valid x-platform-admin-secret required.' },
              { status: 403 },
            ),
            correlationId,
            traceCtx,
          );
        }
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return withTraceHeaders(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
            traceCtx,
          );
        }
        const parsed = AdminGtmWeeklyCronRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return withTraceHeaders(
            Response.json(
              {
                error: 'Invalid GTM weekly cron-run payload.',
                details: parsed.error.flatten(),
              },
              { status: 400 },
            ),
            correlationId,
            traceCtx,
          );
        }
        const generatedAt = parsed.data.generatedAt ?? new Date().toISOString();
        const isoWeek = parsed.data.isoWeek ?? isoWeekFromDate(new Date());
        const doRes = await getPlatformControl(env, parsed.data.orgId).fetch(
          'https://ledger-desk.internal/gtm/cron/weekly-run',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: parsed.data.orgId,
              isoWeek,
              generatedAt,
              datasetLabel: 'SYNTHETIC',
            }),
          },
        );
        return withTraceHeaders(doRes, correlationId, traceCtx);
      }

      // Step 42: Audited Service Identity Monday Weekly Metrics Brief Cron Endpoint
      // Strictly gated by PLATFORM_ADMIN_SECRET (rejects unauthenticated & tenant roles).
      if (
        url.pathname === '/api/v1/admin/operations/weekly-brief/cron-run' &&
        request.method === 'POST'
      ) {
        const authErr = authorizeDeletionAdmin(request, env);
        if (authErr) return withTraceHeaders(authErr, correlationId, traceCtx);
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return withTraceHeaders(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
            traceCtx,
          );
        }
        const parsed = AdminCronWeeklyBriefRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return withTraceHeaders(
            Response.json(
              {
                error: 'Invalid weekly brief cron-run payload.',
                details: parsed.error.flatten(),
              },
              { status: 400 },
            ),
            correlationId,
            traceCtx,
          );
        }
        const generatedAt = parsed.data.generatedAt ?? new Date().toISOString();
        const results: Array<{
          orgId: string;
          briefId: string;
          isoWeek: string;
          duplicate: boolean;
          deliveryMode: string;
          hydratedFromDo: boolean;
          hydratedFromPriorWeek: boolean;
          biggestMover: unknown;
          summary: unknown;
          alerts: unknown;
        }> = [];

        for (const orgId of parsed.data.orgIds) {
          const doRes = await getPlatformControl(env, orgId).fetch(
            'https://ledger-desk.internal/operations/weekly-brief/cron-hydrate',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                orgId,
                isoWeek: parsed.data.isoWeek,
                generatedAt,
                datasetLabel: parsed.data.datasetLabel,
              }),
            },
          );
          if (!doRes.ok) {
            return withTraceHeaders(doRes, correlationId, traceCtx);
          }
          const brief = (await doRes.json()) as {
            orgId: string;
            briefId: string;
            isoWeek: string;
            duplicate: boolean;
            deliveryMode: string;
            hydratedFromDo: boolean;
            hydratedFromPriorWeek: boolean;
            biggestMover: unknown;
            summary: unknown;
            alerts: unknown;
          };
          results.push({
            orgId: brief.orgId,
            briefId: brief.briefId,
            isoWeek: brief.isoWeek,
            duplicate: brief.duplicate,
            deliveryMode: brief.deliveryMode,
            hydratedFromDo: brief.hydratedFromDo,
            hydratedFromPriorWeek: brief.hydratedFromPriorWeek,
            biggestMover: brief.biggestMover,
            summary: brief.summary,
            alerts: brief.alerts,
          });
        }

        return withTraceHeaders(
          Response.json({
            cronExpression: MONDAY_BRIEF_CRON_EXPRESSION,
            isoWeek: parsed.data.isoWeek,
            processedCount: results.length,
            results,
          }),
          correlationId,
          traceCtx,
        );
      }

      // Step 46: Internal Operations Workers Control Plane (`org_ledger_desk_internal` ONLY)
      // Strictly gated by PLATFORM_ADMIN_SECRET (unauthenticated -> 401; customer session/bearer -> 403).
      if (url.pathname.startsWith('/api/v1/admin/internal-ops/')) {
        const providedSecret =
          request.headers.get('x-platform-admin-secret')?.trim() ?? '';
        let expectedAdminSecret: string;
        try {
          expectedAdminSecret = requireRuntimeSecret(
            env,
            'PLATFORM_ADMIN_SECRET',
          );
        } catch (err) {
          if (err instanceof MissingSecretError) {
            return withTraceHeaders(
              missingSecretResponse(),
              correlationId,
              traceCtx,
            );
          }
          throw err;
        }
        if (
          !providedSecret ||
          !timingSafeSecretEqual(providedSecret, expectedAdminSecret)
        ) {
          const hasTenantCreds =
            Boolean(request.headers.get('cookie')?.trim()) ||
            Boolean(request.headers.get('authorization')?.trim());
          return withTraceHeaders(
            Response.json(
              {
                error: hasTenantCreds
                  ? 'Forbidden: customer tenant credentials cannot access internal operations control plane.'
                  : 'Unauthorized: valid x-platform-admin-secret required.',
              },
              { status: hasTenantCreds ? 403 : 401 },
            ),
            correlationId,
            traceCtx,
          );
        }

        let approvalSigningSecret: string;
        try {
          approvalSigningSecret = requireRuntimeSecret(
            env,
            'APPROVAL_SIGNING_SECRET',
          );
        } catch (err) {
          if (err instanceof MissingSecretError) {
            return withTraceHeaders(
              missingSecretResponse(),
              correlationId,
              traceCtx,
            );
          }
          throw err;
        }

        const testNowHeader = isTestFlagEnabled(env, 'ALLOW_TEST_CLOCK_HEADER')
          ? request.headers.get('x-test-now-iso')?.trim()
          : undefined;
        const nowIso =
          testNowHeader && Number.isFinite(Date.parse(testNowHeader))
            ? new Date(Date.parse(testNowHeader)).toISOString()
            : new Date().toISOString();

        const internalDo = getPlatformControl(env, INTERNAL_TENANT_ORG_ID);

        if (
          url.pathname === '/api/v1/admin/internal-ops/bootstrap' &&
          request.method === 'POST'
        ) {
          const res = await internalDo.fetch(
            'https://ledger-desk.internal/internal-ops/bootstrap',
            { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        if (
          url.pathname === '/api/v1/admin/internal-ops/workers' &&
          request.method === 'GET'
        ) {
          const res = await internalDo.fetch(
            'https://ledger-desk.internal/internal-ops/workers',
            { method: 'GET' },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        if (
          url.pathname === '/api/v1/admin/internal-ops/support-triage' &&
          request.method === 'POST'
        ) {
          let payload: Record<string, unknown>;
          try {
            payload = (await request.json()) as Record<string, unknown>;
          } catch {
            return withTraceHeaders(
              Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
              correlationId,
              traceCtx,
            );
          }
          const res = await internalDo.fetch(
            'https://ledger-desk.internal/internal-ops/support-triage',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                payload,
                signingSecret: approvalSigningSecret,
                nowIso,
              }),
            },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        if (
          url.pathname === '/api/v1/admin/internal-ops/renewal-tracker' &&
          request.method === 'POST'
        ) {
          let payload: Record<string, unknown>;
          try {
            payload = (await request.json()) as Record<string, unknown>;
          } catch {
            return withTraceHeaders(
              Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
              correlationId,
              traceCtx,
            );
          }
          const res = await internalDo.fetch(
            'https://ledger-desk.internal/internal-ops/renewal-tracker',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                payload,
                signingSecret: approvalSigningSecret,
                nowIso,
              }),
            },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        if (
          url.pathname === '/api/v1/admin/internal-ops/escalations' &&
          request.method === 'GET'
        ) {
          const res = await internalDo.fetch(
            'https://ledger-desk.internal/internal-ops/escalations',
            { method: 'GET' },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        const escResolveMatch = url.pathname.match(
          /^\/api\/v1\/admin\/internal-ops\/escalations\/([a-zA-Z0-9_-]+)\/resolve$/,
        );
        if (escResolveMatch && request.method === 'POST') {
          let payload: Record<string, unknown>;
          try {
            payload = (await request.json()) as Record<string, unknown>;
          } catch {
            return withTraceHeaders(
              Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
              correlationId,
              traceCtx,
            );
          }
          const res = await internalDo.fetch(
            `https://ledger-desk.internal/internal-ops/escalations/${escResolveMatch[1]}/resolve`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                payload,
                signingSecret: approvalSigningSecret,
                nowIso,
              }),
            },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        const escReissueMatch = url.pathname.match(
          /^\/api\/v1\/admin\/internal-ops\/escalations\/([a-zA-Z0-9_-]+)\/reissue$/,
        );
        if (escReissueMatch && request.method === 'POST') {
          const res = await internalDo.fetch(
            `https://ledger-desk.internal/internal-ops/escalations/${escReissueMatch[1]}/reissue`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                signingSecret: approvalSigningSecret,
                nowIso,
              }),
            },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        if (
          url.pathname === '/api/v1/admin/internal-ops/week-away-rehearsal' &&
          request.method === 'POST'
        ) {
          let rawBody: Record<string, unknown> = {};
          try {
            rawBody = (await request.json()) as Record<string, unknown>;
          } catch {
            rawBody = {};
          }
          const res = await internalDo.fetch(
            'https://ledger-desk.internal/internal-ops/week-away-rehearsal',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                startDate: rawBody.startDate,
                signingSecret: approvalSigningSecret,
              }),
            },
          );
          return withTraceHeaders(res, correlationId, traceCtx);
        }

        return withTraceHeaders(
          Response.json({ error: 'Not Found' }, { status: 404 }),
          correlationId,
          traceCtx,
        );
      }

      // Step 43: Audited Platform-Admin Memory Approval (never called by DreamWorkflow)
      if (
        url.pathname === '/api/v1/admin/learning/memory/approve' &&
        request.method === 'POST'
      ) {
        const authErr = authorizeDeletionAdmin(request, env);
        if (authErr) return withTraceHeaders(authErr, correlationId, traceCtx);
        let rawBody: unknown;
        try {
          rawBody = await request.json();
        } catch {
          return withTraceHeaders(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
            traceCtx,
          );
        }
        const parsed = ApproveMemoryRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return withTraceHeaders(
            Response.json(
              {
                error: 'Invalid memory approve payload.',
                details: parsed.error.flatten(),
              },
              { status: 400 },
            ),
            correlationId,
            traceCtx,
          );
        }
        const doRes = await getPlatformControl(env, parsed.data.orgId).fetch(
          'https://ledger-desk.internal/learning/memory/approve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(parsed.data),
          },
        );
        return withTraceHeaders(doRes, correlationId, traceCtx);
      }

      // Step 44: Founder-Only Shared-Layer Release Endpoint (zero tenant memory permitted)
      if (
        url.pathname === '/api/v1/admin/learning/releases/shared' &&
        request.method === 'POST'
      ) {
        const authErr = authorizeDeletionAdmin(request, env);
        if (authErr) return withTraceHeaders(authErr, correlationId, traceCtx);
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return withTraceHeaders(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
            traceCtx,
          );
        }
        const doRes = await getPlatformControl(env, 'shared-layer').fetch(
          'https://ledger-desk.internal/learning/releases/create',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...rawBody,
              scope: 'shared',
              orgId: null,
            }),
          },
        );
        return withTraceHeaders(doRes, correlationId, traceCtx);
      }

      // Step 43: Audited Weekly Dream Cron Endpoint (candidates only; memory byte-for-byte unchanged)
      if (
        url.pathname === '/api/v1/admin/learning/dream/cron-run' &&
        request.method === 'POST'
      ) {
        const authErr = authorizeDeletionAdmin(request, env);
        if (authErr) return withTraceHeaders(authErr, correlationId, traceCtx);
        let rawBody: unknown;
        try {
          rawBody = await request.json();
        } catch {
          return withTraceHeaders(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
            traceCtx,
          );
        }
        const parsed = AdminDreamCronRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return withTraceHeaders(
            Response.json(
              {
                error: 'Invalid dream cron-run payload.',
                details: parsed.error.flatten(),
              },
              { status: 400 },
            ),
            correlationId,
            traceCtx,
          );
        }
        const qual = runDreamModelQualifyingEval();
        const proposerModel =
          parsed.data.proposerModel ?? qual.selectedCheapestQualifyingModel;

        const runs: Array<Record<string, unknown>> = [];
        const ksorDraftsStaged: Array<Record<string, unknown>> = [];

        for (const orgId of parsed.data.orgIds) {
          const doRes = await getPlatformControl(env, orgId).fetch(
            'https://ledger-desk.internal/learning/dream/run',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                orgId,
                isoWeek: parsed.data.isoWeek,
                periodMonth: parsed.data.periodMonth,
                proposerModel,
              }),
            },
          );
          if (!doRes.ok) {
            return withTraceHeaders(doRes, correlationId, traceCtx);
          }
          runs.push((await doRes.json()) as Record<string, unknown>);
        }

        if (parsed.data.includeSsorKsorDraftScan && parsed.data.orgIds[0]) {
          const draftRes = await getPlatformControl(
            env,
            parsed.data.orgIds[0],
          ).fetch('https://ledger-desk.internal/learning/ksor-draft/stage', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: parsed.data.orgIds[0],
              isoWeek: parsed.data.isoWeek,
              proposalSlug: 'draft-split-supplier-challan-reconciliation',
              title: 'Split Supplier Delivery Challan Reconciliation',
              procedureSummary:
                'When a single supplier order arrives split across two consecutive challans within 48 hours, tie both challans to one voucher before human:expert ACCA sign-off.',
              sourceMatterIds: ['mat_ssor_01', 'mat_ssor_02', 'mat_ssor_03'],
              proposedByWorker: 'dream-workflow',
            }),
          });
          if (draftRes.ok) {
            ksorDraftsStaged.push(
              (await draftRes.json()) as Record<string, unknown>,
            );
          }
        }

        return withTraceHeaders(
          Response.json({
            cronExpression: WEEKLY_DREAM_CRON_EXPRESSION,
            isoWeek: parsed.data.isoWeek,
            proposerModel,
            judgeModel: qual.pairedIndependentJudgeModel,
            runs,
            ksorDraftsStaged,
          }),
          correlationId,
          traceCtx,
        );
      }

      // Step 30: Platform-Admin-Gated Deletion & Append-Only Erasure Endpoints (constant-time secret)
      if (
        url.pathname === '/api/v1/admin/delete-conversation' &&
        request.method === 'POST'
      ) {
        const authErr = authorizeDeletionAdmin(request, env);
        if (authErr) return withCorrelationHeader(authErr, correlationId);
        let rawBody: unknown;
        try {
          rawBody = await request.json();
        } catch {
          return withCorrelationHeader(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
          );
        }
        const parsed = DeleteConversationRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return withCorrelationHeader(
            Response.json(
              { error: 'Invalid delete-conversation body', details: parsed.error.flatten() },
              { status: 400 },
            ),
            correlationId,
          );
        }
        const proof = await executeWorkerConversationDeletion({
          env,
          ...parsed.data,
        });
        await getOrgProcessStore(env, parsed.data.orgId).fetch(
          'https://ledger-desk.internal/internal/security/audit-log/append',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: parsed.data.orgId,
              actorUserId: parsed.data.requestedBy,
              actorRole: 'platform_admin',
              action: 'deletion_executed',
              targetType: 'conversation',
              targetId: parsed.data.conversationId,
              outcome: 'completed',
              summary: `Conversation deletion executed (${proof.erasureRecordId})`,
              metadata: {
                erasureRecordId: proof.erasureRecordId,
                lineageId: proof.lineageId,
              },
            }),
          },
        );
        return withCorrelationHeader(Response.json(proof, { status: 200 }), correlationId);
      }

      if (
        url.pathname === '/api/v1/admin/delete-company' &&
        request.method === 'POST'
      ) {
        const authErr = authorizeDeletionAdmin(request, env);
        if (authErr) return withCorrelationHeader(authErr, correlationId);
        let rawBody: unknown;
        try {
          rawBody = await request.json();
        } catch {
          return withCorrelationHeader(
            Response.json({ error: 'Invalid JSON body.' }, { status: 400 }),
            correlationId,
          );
        }
        const parsed = DeleteCompanyRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return withCorrelationHeader(
            Response.json(
              { error: 'Invalid delete-company body', details: parsed.error.flatten() },
              { status: 400 },
            ),
            correlationId,
          );
        }
        const proof = await executeWorkerCompanyDeletion({
          env,
          ...parsed.data,
        });
        await getOrgProcessStore(env, parsed.data.orgId).fetch(
          'https://ledger-desk.internal/internal/security/audit-log/append',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: parsed.data.orgId,
              actorUserId: parsed.data.requestedBy,
              actorRole: 'platform_admin',
              action: 'deletion_executed',
              targetType: 'company',
              targetId: parsed.data.orgId,
              outcome: 'completed',
              summary: `Company deletion executed (${proof.erasureRecordId})`,
              metadata: {
                erasureRecordId: proof.erasureRecordId,
                lineageId: proof.lineageId,
              },
            }),
          },
        );
        return withCorrelationHeader(Response.json(proof, { status: 200 }), correlationId);
      }

      let apiKeyRateLimit:
        | import('./api/rate-limiter.js').RateLimitCheckResult
        | undefined;
      const v1Response = await (async (): Promise<Response> => {
      // Support both Better Auth sessions and hashed company API keys (`Authorization: Bearer ld_live_...`)
      const bearerApiKey = extractBearerApiKey(request);
      let tenant: {
        readonly userId: string;
        readonly orgId: string;
        readonly orgName?: string;
        readonly role: 'owner' | 'reviewer' | 'viewer';
        readonly email?: string;
      };

      if (bearerApiKey) {
        const keyRes = await resolveBearerApiKeyTenant(bearerApiKey, env);
        if (!keyRes.ok) {
          return keyRes.response;
        }
        tenant = keyRes.tenant;
        apiKeyRateLimit = keyRes.apiKey.rateLimit;
        const scopeCheck = checkApiKeyScopeForV1Path(
          keyRes.apiKey.scopes,
          request.method,
          url.pathname,
        );
        if (!scopeCheck.allowed) {
          return attachRateLimitHeaders(
            Response.json({ error: scopeCheck.reason }, { status: 403 }),
            apiKeyRateLimit,
          );
        }
      } else {
        const tenantRes = await resolveTenantContext(request, env);
        if (!tenantRes.ok) {
          return Response.json(
            { error: tenantRes.error },
            { status: tenantRes.status },
          );
        }
        tenant = tenantRes.context;
      }

      // Step 29: Control Plane, Model Router, API Keys & Outbound Webhooks routes
      const step29Res = await handleStep29V1Routes({
        request,
        url,
        env,
        tenant,
        correlationId,
      });
      if (step29Res) {
        return step29Res;
      }

      // =========================================================================
      // Step 37: Tenant-Scoped Billing, Metering, Payment Settlement & Disputes
      // =========================================================================
      if (url.pathname === '/api/v1/billing/status' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/billing/account?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      if (url.pathname === '/api/v1/billing/status' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may update billing settings.' },
            { status: 403 },
          );
        }
        const parsed = UpdateBillingStatusInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid billing status body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/billing/update',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              patch: parsed.data,
            }),
          },
        );
      }

      if (
        url.pathname === '/api/v1/billing/meter/close' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            { error: 'Forbidden: metering close outcomes requires owner or reviewer role.' },
            { status: 403 },
          );
        }
        const parsed = MeterCloseOutcomeInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid meter close body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/billing/meter-close',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              ...parsed.data,
            }),
          },
        );
      }

      if (
        url.pathname === '/api/v1/billing/pay/complete' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may settle billing invoices.' },
            { status: 403 },
          );
        }
        const parsed = CompletePaymentInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid payment settlement body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/billing/pay-complete',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              ...parsed.data,
            }),
          },
        );
      }

      if (
        url.pathname === '/api/v1/billing/invoices' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/billing/invoices?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      if (
        url.pathname === '/api/v1/billing/disputes' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may open a billing dispute.' },
            { status: 403 },
          );
        }
        const parsed = OpenDisputeInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid dispute body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/billing/disputes/open',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              openedByUserId: tenant.userId,
              ...parsed.data,
            }),
          },
        );
      }

      const resolveDispMatch = url.pathname.match(
        /^\/api\/v1\/billing\/disputes\/([^/]+)\/resolve$/,
      );
      if (resolveDispMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            { error: 'Forbidden: resolving disputes requires owner or reviewer role.' },
            { status: 403 },
          );
        }
        const parsed = ResolveDisputeInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid dispute resolution body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/billing/disputes/resolve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              disputeId: decodeURIComponent(resolveDispMatch[1]),
              resolvedByUserId: tenant.userId,
              ...parsed.data,
            }),
          },
        );
      }

      // POST /api/v1/documents — Step 32 shop policy/ruling ingest via DocumentIngestWorkflow (owner & reviewer only)
      if (url.pathname === '/api/v1/documents' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'documents:ingest');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const paidCheck = await enforceTenantPaidAccess({
          env,
          orgId: tenant.orgId,
          action: 'documents:ingest',
          requestOrigin: url.origin,
        });
        if (!paidCheck.allowed) {
          return Response.json(
            {
              error: paidCheck.decision.reason,
              reasonCode: paidCheck.decision.reasonCode,
              effectiveStatus: paidCheck.decision.effectiveStatus,
              paymentUrl: paidCheck.paymentUrl,
              elicitation: paidCheck.elicitation.elicitation,
            },
            { status: 402 },
          );
        }
        const docName =
          typeof rawBody.docName === 'string' ? rawBody.docName.trim() : '';
        const title =
          typeof rawBody.title === 'string' ? rawBody.title.trim() : '';
        const content =
          typeof rawBody.content === 'string' ? rawBody.content : '';
        if (!docName || !title || !content.trim()) {
          return Response.json(
            { error: 'Invalid document body: docName, title, and content are required.' },
            { status: 400 },
          );
        }
        if (!env.DOCUMENT_INGEST_WORKFLOW) {
          return Response.json(
            { error: 'DocumentIngestWorkflow binding is not configured.' },
            { status: 503 },
          );
        }
        const rawKey = `${tenant.orgId}:${docName}:${content.length}`;
        const digest = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(rawKey),
        );
        const hash12 = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .slice(0, 12);
        const instanceId = `company--${tenant.orgId.replace(/[^a-zA-Z0-9_-]/g, '_')}--doc--${hash12}`;
        const wf = await env.DOCUMENT_INGEST_WORKFLOW.create({
          id: instanceId,
          params: {
            orgId: tenant.orgId,
            userId: tenant.userId,
            docName,
            title,
            content,
            correlationId,
          },
        });
        return Response.json(
          {
            status: 'accepted',
            workflowInstanceId: wf.id,
            orgId: tenant.orgId,
            docName,
            privacyFlowId: 'FLOW-13',
          },
          { status: 202 },
        );
      }

      // POST /api/v1/imports/records — Native-First governed existing-records import (owner only)
      if (
        url.pathname === '/api/v1/imports/records' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'records:import');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const paidCheck = await enforceTenantPaidAccess({
          env,
          orgId: tenant.orgId,
          action: 'records:import',
          requestOrigin: url.origin,
        });
        if (!paidCheck.allowed) {
          return Response.json(
            {
              error: paidCheck.decision.reason,
              reasonCode: paidCheck.decision.reasonCode,
              effectiveStatus: paidCheck.decision.effectiveStatus,
              paymentUrl: paidCheck.paymentUrl,
              elicitation: paidCheck.elicitation.elicitation,
            },
            { status: 402 },
          );
        }
        const parsed = PublicImportRecordsRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid import body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/v1/imports/records',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-correlation-id': correlationId,
            },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              role: tenant.role,
              correlationId,
              payload: parsed.data,
            }),
          },
        );
      }

      // POST /api/v1/feedback — Zero-PII structured pilot feedback intake (owner & reviewer only)
      if (url.pathname === '/api/v1/feedback' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: feedback intake is restricted to company owner and ACCA reviewer.',
            },
            { status: 403 },
          );
        }
        const parsed = PublicCreateFeedbackRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid feedback body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const pii = detectContactPii(parsed.data.description);
        if (pii.hasPii) {
          return Response.json({ error: pii.reason }, { status: 400 });
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/feedback/create',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-correlation-id': correlationId,
            },
            body: JSON.stringify({
              orgId: tenant.orgId,
              kind: parsed.data.kind,
              correlationId: parsed.data.correlationId ?? correlationId,
              description: parsed.data.description,
            }),
          },
        );
      }

      // GET /api/v1/feedback — Company-scoped structured feedback list (owner & reviewer only; viewer -> 403)
      if (url.pathname === '/api/v1/feedback' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: feedback intake is restricted to company owner and ACCA reviewer.',
            },
            { status: 403 },
          );
        }
        const qs = new URLSearchParams({ orgId: tenant.orgId });
        const filterKind = url.searchParams.get('kind')?.trim();
        if (filterKind) {
          const validKind = FeedbackKindSchema.safeParse(filterKind);
          if (!validKind.success) {
            return Response.json(
              { error: 'Invalid feedback kind filter.' },
              { status: 400 },
            );
          }
          qs.set('kind', validKind.data);
        }
        const filterCorrId = url.searchParams.get('correlationId')?.trim();
        if (filterCorrId) qs.set('correlationId', filterCorrId);
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/feedback/list?${qs.toString()}`,
          { method: 'GET' },
        );
      }

      // GET /api/v1/usage — company-scoped usage rows (owner & reviewer only; viewer -> 403)
      if (url.pathname === '/api/v1/usage' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: usage telemetry is restricted to company owner and ACCA reviewer.',
            },
            { status: 403 },
          );
        }
        const qs = new URLSearchParams({ orgId: tenant.orgId });
        const filterCorrId = url.searchParams.get('correlationId')?.trim();
        const filterJobId = url.searchParams.get('jobId')?.trim();
        if (filterCorrId) qs.set('correlationId', filterCorrId);
        if (filterJobId) qs.set('jobId', filterJobId);
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/usage/list?${qs.toString()}`,
          { method: 'GET' },
        );
      }

      // =========================================================================
      // Step 41: Approval-Gated Scheduled Outreach Drafter & Funnel/CAC Endpoints
      // (`/api/v1/channel/*`)
      // =========================================================================

      // POST /api/v1/channel/outreach/prospects — OWNER ONLY; zero-PII anonymized tracker intake
      if (
        url.pathname === '/api/v1/channel/outreach/prospects' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: channel outreach tracker writes are restricted to the company owner.',
            },
            { status: 403 },
          );
        }
        const validated = validateAnonymizedProspect(rawBody);
        if (!validated.ok) {
          return Response.json({ error: validated.error }, { status: 400 });
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/channel/prospects',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...validated.data,
              orgId: tenant.orgId,
            }),
          },
        );
      }

      // GET /api/v1/channel/outreach/prospects — company-scoped anonymized tracker list
      if (
        url.pathname === '/api/v1/channel/outreach/prospects' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: channel outreach tracker is restricted to owner and reviewer.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/channel/prospects?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      // PATCH /api/v1/channel/outreach/prospects/:prospectId/status — OWNER ONLY
      const prospectStatusMatch = url.pathname.match(
        /^\/api\/v1\/channel\/outreach\/prospects\/([^/]+)\/status$/,
      );
      if (prospectStatusMatch?.[1] && request.method === 'PATCH') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: prospect status updates require owner role.' },
            { status: 403 },
          );
        }
        const prospectId = decodeURIComponent(prospectStatusMatch[1]);
        const idCheck = ProspectIdSchema.safeParse(prospectId);
        if (!idCheck.success) {
          return Response.json({ error: 'Invalid prospectId.' }, { status: 400 });
        }
        const parsed = UpdateProspectStatusSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid status body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        if (parsed.data.notes) {
          const pii = detectOutreachPii(parsed.data.notes);
          if (pii.hasPii) {
            return Response.json({ error: pii.reason }, { status: 400 });
          }
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/channel/prospects/status',
          {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
              prospectId: idCheck.data,
            }),
          },
        );
      }

      // POST /api/v1/channel/outreach/cron/draft — OWNER ONLY; idempotent draft-only batch
      if (
        url.pathname === '/api/v1/channel/outreach/cron/draft' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: drafting outreach batches requires owner role.' },
            { status: 403 },
          );
        }
        const parsed = CronDraftRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid cron draft body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/channel/cron/draft',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
            }),
          },
        );
      }

      // POST /api/v1/channel/outreach/batches/:batchId/approve — OWNER ONLY
      const batchApproveMatch = url.pathname.match(
        /^\/api\/v1\/channel\/outreach\/batches\/([^/]+)\/approve$/,
      );
      if (batchApproveMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: approving outreach batches is restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        const parsed = ApproveOutreachBatchSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid approval body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const batchId = decodeURIComponent(batchApproveMatch[1]);
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/channel/batches/approve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
              batchId,
              userId: tenant.userId,
            }),
          },
        );
      }

      // POST /api/v1/channel/outreach/batches/:batchId/send — OWNER ONLY; fails closed if unapproved
      const batchSendMatch = url.pathname.match(
        /^\/api\/v1\/channel\/outreach\/batches\/([^/]+)\/send$/,
      );
      if (batchSendMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown> = {};
        try {
          const text = await request.text();
          if (text.trim()) {
            rawBody = JSON.parse(text) as Record<string, unknown>;
          }
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: dispatching outreach batches is restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        const parsed = SendOutreachBatchSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid send body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const batchId = decodeURIComponent(batchSendMatch[1]);
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/channel/batches/send',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
              batchId,
            }),
          },
        );
      }

      // POST /api/v1/channel/funnel/compute — Deterministic Funnel & CAC-by-Channel math
      if (
        url.pathname === '/api/v1/channel/funnel/compute' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            { error: 'Forbidden: funnel/CAC computation requires owner or reviewer role.' },
            { status: 403 },
          );
        }
        const parsed = ChannelFunnelInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid funnel input', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return Response.json(computeChannelFunnelAndCac(parsed.data));
      }

      // POST /api/v1/channel/funnel/compute-two-tier — Two-Tier Partner Firm -> End-Shop Funnel & Full-Loaded CAC (Phase 3 Q2 Option C)
      if (
        url.pathname === '/api/v1/channel/funnel/compute-two-tier' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            { error: 'Forbidden: funnel/CAC computation requires owner or reviewer role.' },
            { status: 403 },
          );
        }
        const parsed = TwoTierPartnerFunnelInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid two-tier funnel input',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        return Response.json(computeTwoTierPartnerFunnel(parsed.data));
      }

      // =========================================================================
      // Step 48: Go-to-Market Multi-Segment Outreach, Brand-Voice Content &
      // Weekly Pipeline-by-Segment/Stage + CAC-vs-Step-41 Endpoints (`/api/v1/gtm/*`)
      // =========================================================================

      // POST /api/v1/gtm/deals — OWNER ONLY; zero-PII & anti-expansion spend lock
      if (url.pathname === '/api/v1/gtm/deals' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may create GTM deals.' },
            { status: 403 },
          );
        }
        const validated = validateAnonymizedGtmDeal(rawBody);
        if (!validated.ok) {
          return Response.json(
            { code: validated.code, error: validated.error },
            { status: validated.status },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/deals',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              ...validated.data,
            }),
          },
        );
      }

      // GET /api/v1/gtm/deals — company-scoped anonymized deal list
      if (url.pathname === '/api/v1/gtm/deals' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/gtm/deals?orgId=${encodeURIComponent(tenant.orgId)}`,
        );
      }

      // PATCH /api/v1/gtm/deals/:dealId/stage — OWNER ONLY; mandatory disqualificationReason on disqualified
      const gtmDealStageMatch = url.pathname.match(
        /^\/api\/v1\/gtm\/deals\/([^/]+)\/stage$/,
      );
      if (gtmDealStageMatch?.[1] && request.method === 'PATCH') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may update GTM deal stage.' },
            { status: 403 },
          );
        }
        const validated = validateGtmDealStageUpdate(rawBody);
        if (!validated.ok) {
          return Response.json(
            { code: validated.code, error: validated.error },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/deals/stage',
          {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              dealId: decodeURIComponent(gtmDealStageMatch[1]),
              ...validated.data,
            }),
          },
        );
      }

      // POST /api/v1/gtm/outreach/cron/draft — OWNER ONLY; draft-only batch (sentCount === 0)
      if (
        url.pathname === '/api/v1/gtm/outreach/cron/draft' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may draft GTM outreach.' },
            { status: 403 },
          );
        }
        const parsed = GtmOutreachCronDraftRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid GTM outreach draft payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/outreach/cron/draft',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              isoDate: parsed.data.isoDate,
              segmentId: parsed.data.segmentId,
            }),
          },
        );
      }

      // POST /api/v1/gtm/outreach/batches/:batchId/approve — OWNER ONLY
      const gtmOutreachApproveMatch = url.pathname.match(
        /^\/api\/v1\/gtm\/outreach\/batches\/([^/]+)\/approve$/,
      );
      if (gtmOutreachApproveMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may approve GTM outreach.' },
            { status: 403 },
          );
        }
        const parsed = ApproveGtmOutreachBatchSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid approval payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/outreach/batches/approve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              batchId: decodeURIComponent(gtmOutreachApproveMatch[1]),
              userId: tenant.userId,
              ...parsed.data,
            }),
          },
        );
      }

      // POST /api/v1/gtm/outreach/batches/:batchId/send — OWNER ONLY; fails closed 409 if unapproved
      const gtmOutreachSendMatch = url.pathname.match(
        /^\/api\/v1\/gtm\/outreach\/batches\/([^/]+)\/send$/,
      );
      if (gtmOutreachSendMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown> = {};
        try {
          const txt = await request.text();
          if (txt.trim()) rawBody = JSON.parse(txt) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may send GTM outreach.' },
            { status: 403 },
          );
        }
        const parsed = SendGtmOutreachBatchSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid send payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/outreach/batches/send',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              batchId: decodeURIComponent(gtmOutreachSendMatch[1]),
              dryRun: parsed.data.dryRun,
            }),
          },
        );
      }

      // POST /api/v1/gtm/content/cron/draft — OWNER ONLY; draft-only weekly brand-voice content
      if (
        url.pathname === '/api/v1/gtm/content/cron/draft' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown> = {};
        try {
          const txt = await request.text();
          if (txt.trim()) rawBody = JSON.parse(txt) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may draft weekly content.' },
            { status: 403 },
          );
        }
        const parsed = GtmContentCronDraftRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid content draft payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const isoWeek = parsed.data.isoWeek ?? isoWeekFromDate(new Date());
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/content/cron/draft',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              isoWeek,
              generatedAt: new Date().toISOString(),
            }),
          },
        );
      }

      // POST /api/v1/gtm/content/audit — Brand-voice & claim-proof audit gate
      if (
        url.pathname === '/api/v1/gtm/content/audit' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = BrandVoiceAuditInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid brand-voice audit payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const audit = auditBrandVoiceCopy(parsed.data);
        if (!audit.ok) {
          return Response.json(audit, { status: 400 });
        }
        return Response.json(audit);
      }

      // POST /api/v1/gtm/content/batches/:batchId/approve — OWNER ONLY
      const gtmContentApproveMatch = url.pathname.match(
        /^\/api\/v1\/gtm\/content\/batches\/([^/]+)\/approve$/,
      );
      if (gtmContentApproveMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may approve weekly content.' },
            { status: 403 },
          );
        }
        const parsed = ApproveGtmContentBatchSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid content approval payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/content/batches/approve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              batchId: decodeURIComponent(gtmContentApproveMatch[1]),
              userId: tenant.userId,
              ...parsed.data,
            }),
          },
        );
      }

      // POST /api/v1/gtm/content/batches/:batchId/publish — OWNER ONLY; fails closed 409 if unapproved
      const gtmContentPublishMatch = url.pathname.match(
        /^\/api\/v1\/gtm\/content\/batches\/([^/]+)\/publish$/,
      );
      if (gtmContentPublishMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown> = {};
        try {
          const txt = await request.text();
          if (txt.trim()) rawBody = JSON.parse(txt) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may publish weekly content.' },
            { status: 403 },
          );
        }
        const parsed = PublishGtmContentBatchSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid publish payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/content/batches/publish',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              batchId: decodeURIComponent(gtmContentPublishMatch[1]),
              dryRun: parsed.data.dryRun,
            }),
          },
        );
      }

      // POST /api/v1/gtm/pipeline-report/run — Weekly pipeline-by-segment/stage & CAC vs Step 41
      if (
        url.pathname === '/api/v1/gtm/pipeline-report/run' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown> = {};
        try {
          const txt = await request.text();
          if (txt.trim()) rawBody = JSON.parse(txt) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            { error: 'Forbidden: running GTM pipeline reports requires owner or reviewer role.' },
            { status: 403 },
          );
        }
        const parsed = RunGtmPipelineReportRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid pipeline report payload.', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const isoWeek = parsed.data.isoWeek ?? isoWeekFromDate(new Date());
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/gtm/pipeline-report/run',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              isoWeek,
              generatedAt: new Date().toISOString(),
              datasetLabel: parsed.data.datasetLabel,
              step41BaselineCacPkr: parsed.data.step41BaselineCacPkr,
              channelCosts: parsed.data.channelCosts,
            }),
          },
        );
      }

      // GET /api/v1/gtm/pipeline-report/latest — Latest stored weekly GTM pipeline report
      if (
        url.pathname === '/api/v1/gtm/pipeline-report/latest' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/gtm/pipeline-report/latest?orgId=${encodeURIComponent(tenant.orgId)}`,
        );
      }

      // =========================================================================
      // Step 42: Founder Operating System — Scheduled Weekly Metrics Brief
      // (`/api/v1/operations/weekly-brief*`)
      // =========================================================================

      // POST /api/v1/operations/weekly-brief/generate — OWNER ONLY; replay-safe per ISO week, zero PII
      if (
        url.pathname === '/api/v1/operations/weekly-brief/generate' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: only company owner may generate weekly metrics briefs.',
            },
            { status: 403 },
          );
        }
        const parsed = GenerateWeeklyBriefRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid or PII-containing weekly metrics brief payload.',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/operations/weekly-brief/generate',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
            }),
          },
        );
      }

      // GET /api/v1/operations/weekly-brief/latest — company-scoped latest zero-PII brief
      if (
        url.pathname === '/api/v1/operations/weekly-brief/latest' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: reading weekly metrics briefs requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/operations/weekly-brief/latest?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      // GET /api/v1/operations/weekly-brief — company-scoped list of zero-PII weekly briefs
      if (
        url.pathname === '/api/v1/operations/weekly-brief' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: listing weekly metrics briefs requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        const isoWeekParam = url.searchParams.get('isoWeek');
        const qs = new URLSearchParams({ orgId: tenant.orgId });
        if (isoWeekParam) qs.set('isoWeek', isoWeekParam);
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/operations/weekly-brief/list?${qs.toString()}`,
          { method: 'GET' },
        );
      }

      // =========================================================================
      // Step 43: The Worker That Learns (`/api/v1/learning/*`)
      // =========================================================================

      // POST /api/v1/learning/experience — owner/reviewer only; FLOW-15 masked before storage
      if (
        url.pathname === '/api/v1/learning/experience' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: recording assignment experience requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        const parsed = RecordExperienceInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid experience payload.',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/experience/record',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
              correlationId: parsed.data.correlationId ?? correlationId,
            }),
          },
        );
      }

      // POST /api/v1/learning/memory/search — tenant-scoped pre-filtered vector search
      if (
        url.pathname === '/api/v1/learning/memory/search' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = MemorySearchRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid memory search payload.',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/memory/search',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
            }),
          },
        );
      }

      // POST /api/v1/learning/dream/run — owner-triggered Dream (candidates only; memory unchanged)
      if (
        url.pathname === '/api/v1/learning/dream/run' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may trigger a Dream run.' },
            { status: 403 },
          );
        }
        const isoWeek =
          typeof rawBody.isoWeek === 'string' && /^\d{4}-W\d{2}$/.test(rawBody.isoWeek)
            ? rawBody.isoWeek
            : isoWeekFromDate(new Date());
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/dream/run',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              isoWeek,
            }),
          },
        );
      }

      // POST /api/v1/learning/gate/evaluate — sequential evaluation gate (code checks -> held-out -> independent judge)
      if (
        url.pathname === '/api/v1/learning/gate/evaluate' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: evaluating learning candidates requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        const parsed = GateEvaluateRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid gate evaluation payload.',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        const gateRes = evaluateCandidateWithGate({
          candidate: {
            candidateId: parsed.data.candidateId,
            orgId: tenant.orgId,
            topic: parsed.data.topic,
            proposedLessonText: parsed.data.proposedLessonText,
            scope: parsed.data.scope,
            proposerModel: parsed.data.proposerModel,
            provenanceExperienceIds: parsed.data.provenanceExperienceIds,
            distinctTransactionCount: parsed.data.distinctTransactionCount,
            distinctPeriodCount: parsed.data.distinctPeriodCount,
            evidenceSources: parsed.data.evidenceSources,
          },
          judgeModel: parsed.data.judgeModel,
          heldOutCases: parsed.data.heldOutCases.map((ho) => ({
            ...ho,
            orgId: ho.orgId ?? tenant.orgId,
          })),
        });
        return Response.json(gateRes, { status: gateRes.passed ? 200 : 422 });
      }

      // =========================================================================
      // Step 44: Immutable Releases, 10% Canary Rollout, Rollback, Learning Budgets
      // & Zero-Model Typed Tool (`/api/v1/learning/{releases,canary,budget}*`,
      // `/api/v1/tools/parse-statement`)
      // =========================================================================

      // Immutability wall: reject PUT / PATCH / DELETE on any release resource
      if (
        url.pathname.startsWith('/api/v1/learning/releases/') &&
        (request.method === 'PUT' ||
          request.method === 'PATCH' ||
          request.method === 'DELETE')
      ) {
        return Response.json(
          {
            error:
              'RELEASE_IMMUTABLE: worker releases are immutable once created; create a new numbered release or use POST /api/v1/learning/releases/rollback.',
          },
          { status: 405 },
        );
      }

      // POST /api/v1/learning/releases — owner/reviewer only; creates immutable numbered release
      if (
        url.pathname === '/api/v1/learning/releases' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: creating immutable worker releases requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/releases/create',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...rawBody,
              scope: 'company',
              orgId: tenant.orgId,
              approvedBy: `user:${tenant.userId}:${tenant.role}`,
            }),
          },
        );
      }

      // GET /api/v1/learning/releases — list immutable company releases + rollout pointers
      if (
        url.pathname === '/api/v1/learning/releases' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/learning/releases/list?orgId=${encodeURIComponent(tenant.orgId)}`,
        );
      }

      // POST /api/v1/learning/canary/route — deterministic 10% single-company assignment routing
      if (
        url.pathname === '/api/v1/learning/canary/route' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/canary/route',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              assignmentId: String(rawBody.assignmentId ?? ''),
            }),
          },
        );
      }

      // POST /api/v1/learning/canary/observe — Step 44 Phase 3 Q3 unattended `< 1 sec` observation-triggered auto-rollback
      if (
        url.pathname === '/api/v1/learning/canary/observe' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: recording canary observations requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/canary/observe',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...rawBody,
              orgId: tenant.orgId,
            }),
          },
        );
      }

      // POST /api/v1/learning/canary/evaluate — auto-rollback on privacy/safety/autonomy/>20% cost regression, or promote when >=10 healthy samples
      if (
        url.pathname === '/api/v1/learning/canary/evaluate' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: evaluating canary health requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/canary/evaluate',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...rawBody,
              orgId: tenant.orgId,
            }),
          },
        );
      }

      // POST /api/v1/learning/releases/rollback — one-command manual rollback without mutating manifests
      if (
        url.pathname === '/api/v1/learning/releases/rollback' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: rolling back a release requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/releases/rollback',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              initiatedBy: `user:${tenant.userId}:${tenant.role}`,
              reason:
                typeof rawBody.reason === 'string'
                  ? rawBody.reason
                  : 'One-command manual rollback',
            }),
          },
        );
      }

      // GET /api/v1/learning/budget — inspect per-company $1.00/mo learning budget & dry-streak status
      if (
        url.pathname === '/api/v1/learning/budget' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const periodMonth =
          url.searchParams.get('periodMonth') ??
          new Date().toISOString().slice(0, 7);
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/learning/budget/status?orgId=${encodeURIComponent(tenant.orgId)}&periodMonth=${encodeURIComponent(periodMonth)}`,
        );
      }

      // POST /api/v1/learning/budget/record — record dreaming/gating spend & passed candidates
      if (
        url.pathname === '/api/v1/learning/budget/record' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: updating learning budget requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/budget/record',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...rawBody,
              orgId: tenant.orgId,
            }),
          },
        );
      }

      // POST /api/v1/learning/budget/resume — explicit founder reset or >=3 fresh new-period human corrections
      if (
        url.pathname === '/api/v1/learning/budget/resume' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: only company owner may resume a paused learning budget.',
            },
            { status: 403 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/learning/budget/resume',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...rawBody,
              orgId: tenant.orgId,
              resetBy: `user:${tenant.userId}:owner`,
            }),
          },
        );
      }

      // POST /api/v1/tools/parse-statement — zero-model typed tool (`modelCalls === 0`)
      if (
        url.pathname === '/api/v1/tools/parse-statement' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: statement normalization requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }
        const parsed = ParseStatementInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid statement parser payload.',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        const result = await parseBankEasypaisaStatement(parsed.data);
        return Response.json({
          orgId: tenant.orgId,
          ...result,
        });
      }

      // =========================================================================
      // Step 45: Your Moat — External QBO DSoR Adapter, 24h Mirror Staleness,
      // Deep Accountant Pack Export & Platform Cut-Off Rehearsal (`/api/v1/*`)
      // =========================================================================

      // PUT/GET /api/v1/settings/dsor-adapter — per-company adapter selection (`native-neon` | `fake` | `qbo`)
      if (
        url.pathname === '/api/v1/settings/dsor-adapter' &&
        (request.method === 'PUT' || request.method === 'GET')
      ) {
        if (request.method === 'GET') {
          const spoof = detectCrossTenantSpoof({
            request,
            verifiedOrgId: tenant.orgId,
          });
          if (spoof.spoofed) {
            return Response.json({ error: spoof.reason }, { status: 403 });
          }
          return getPlatformControl(env, tenant.orgId).fetch(
            `https://ledger-desk.internal/moat/dsor-adapter?orgId=${encodeURIComponent(tenant.orgId)}`,
            { method: 'GET' },
          );
        }
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may switch the DSoR adapter.' },
            { status: 403 },
          );
        }
        const adapterParsed = z
          .object({ adapterKind: z.enum(['native-neon', 'fake', 'qbo']) })
          .strict()
          .safeParse(rawBody);
        if (!adapterParsed.success) {
          return Response.json(
            { error: 'Invalid adapterKind.', details: adapterParsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/moat/dsor-adapter',
          {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              adapterKind: adapterParsed.data.adapterKind,
            }),
          },
        );
      }

      // POST/GET /api/v1/connectors/qbo/oauth — per-company encrypted QBO OAuth token vault (`org:<orgId>:qbo`)
      if (
        url.pathname === '/api/v1/connectors/qbo/oauth' &&
        (request.method === 'POST' || request.method === 'GET')
      ) {
        if (request.method === 'GET') {
          const spoof = detectCrossTenantSpoof({
            request,
            verifiedOrgId: tenant.orgId,
          });
          if (spoof.spoofed) {
            return Response.json({ error: spoof.reason }, { status: 403 });
          }
          if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
            return Response.json(
              { error: 'Forbidden: inspecting QBO connector requires owner or reviewer role.' },
              { status: 403 },
            );
          }
          return getPlatformControl(env, tenant.orgId).fetch(
            `https://ledger-desk.internal/moat/qbo/oauth?orgId=${encodeURIComponent(tenant.orgId)}`,
            { method: 'GET' },
          );
        }
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may connect QuickBooks Online OAuth tokens.' },
            { status: 403 },
          );
        }
        const qboParsed = z
          .object({
            realmId: z.string().trim().min(1).max(128),
            accessToken: z.string().min(4).max(4096),
            refreshToken: z.string().min(4).max(4096),
            expiresAt: z.string().datetime(),
          })
          .strict()
          .safeParse(rawBody);
        if (!qboParsed.success) {
          return Response.json(
            { error: 'Invalid QBO OAuth payload.', details: qboParsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/moat/qbo/oauth',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              ...qboParsed.data,
            }),
          },
        );
      }

      // GET /api/v1/integrations/accountant/close-packs/:month — versioned `2026-12` scoped export
      // Phase 3 Q2/Q3 Option C: computes LIVE exact-PKR totals from OrgProcessStoreDO entries
      // and surfaces `1h` active-close `mirrorFreshness` for `qbo` companies.
      const acctPackMatch = url.pathname.match(
        /^\/api\/v1\/integrations\/accountant\/close-packs\/([^/]+)$/,
      );
      if (acctPackMatch && request.method === 'GET') {
        const month = acctPackMatch[1] ?? '';
        if (!/^\d{4}-\d{2}$/.test(month)) {
          return Response.json(
            { error: 'Invalid month format; expected YYYY-MM.' },
            { status: 400 },
          );
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: accountant close-pack export requires owner or reviewer role.',
            },
            { status: 403 },
          );
        }

        const [packRes, entriesRes] = await Promise.all([
          getPlatformControl(env, tenant.orgId).fetch(
            `https://ledger-desk.internal/moat/accountant/close-pack?orgId=${encodeURIComponent(tenant.orgId)}&month=${encodeURIComponent(month)}`,
            { method: 'GET' },
          ),
          getOrgProcessStore(env, tenant.orgId).fetch(
            `https://ledger-desk.internal/v1/expenses?orgId=${encodeURIComponent(tenant.orgId)}&role=${encodeURIComponent(tenant.role)}&month=${encodeURIComponent(month)}`,
            { method: 'GET' },
          ),
        ]);

        const basePack = (await packRes.json()) as Record<string, unknown>;
        const entriesBody = entriesRes.ok
          ? ((await entriesRes.json()) as {
              entries?: Array<{
                entryId: string;
                direction: 'in' | 'out';
                amountPkr: string;
                status: string;
              }>;
            })
          : { entries: [] };

        const entries = entriesBody.entries ?? [];
        let cashInMinor = 0n;
        let cashOutMinor = 0n;
        let suspenseCount = 0;

        for (const e of entries) {
          if (e.status === 'suspense') suspenseCount += 1;
          if (e.status === 'excluded_duplicate') continue;
          try {
            const parsedMoney = parseExactMoney(e.amountPkr, 'PKR');
            if (e.direction === 'in') {
              cashInMinor += parsedMoney.minorUnits;
            } else {
              cashOutMinor += parsedMoney.minorUnits;
            }
          } catch {
            // Skip non-parseable legacy fixture amounts
          }
        }

        const netMinor = cashInMinor - cashOutMinor;
        const netSign = netMinor < 0n ? '-' : '';
        const absNet = netMinor < 0n ? -netMinor : netMinor;

        const snapshotInput = [
          tenant.orgId,
          month,
          String(basePack.adapterKind ?? 'native-neon'),
          ...entries
            .map((e) => `${e.entryId}:${e.direction}:${e.amountPkr}:${e.status}`)
            .sort(),
        ].join('|');
        const hashBuf = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(snapshotInput),
        );
        const snapshotHash = Array.from(new Uint8Array(hashBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

        return Response.json(
          {
            ...basePack,
            ledgerSnapshotHash: `sha256_${snapshotHash.slice(0, 32)}`,
            totals: {
              currency: 'PKR',
              cashInPkr: formatExactMinorUnits(cashInMinor),
              cashOutPkr: formatExactMinorUnits(cashOutMinor),
              netCashFlowPkr: `${netSign}${formatExactMinorUnits(absNet)}`,
              suspenseCount,
              entryCount: entries.length,
            },
          },
          {
            headers: {
              'x-ledgerdesk-api-version': '2026-12',
              'cache-control': 'private, no-store',
            },
          },
        );
      }

      // POST /api/v1/search — Phase 3 Q3 Option C: tenant-scoped search surfacing
      // `1h` active-close vs `24h` off-close `mirrorFreshness` for `qbo` companies.
      if (url.pathname === '/api/v1/search' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'books:read');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const searchParsed = z
          .object({
            query: z.string().trim().min(1).max(500),
            activeClose: z.boolean().optional().default(false),
            topK: z.number().int().min(1).max(20).optional().default(5),
          })
          .strict()
          .safeParse(rawBody);
        if (!searchParsed.success) {
          return Response.json(
            { error: 'Invalid search payload.', details: searchParsed.error.flatten() },
            { status: 400 },
          );
        }

        const mirrorRes = await getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/moat/mirror/status?orgId=${encodeURIComponent(tenant.orgId)}&activeClose=${searchParsed.data.activeClose ? 'true' : 'false'}`,
          { method: 'GET' },
        );
        const mirrorData = (await mirrorRes.json()) as {
          adapterKind: string;
          stale: boolean;
          activeClose: boolean;
          limitHours: number;
          lastSyncedAt: string | null;
          ageHours: number | null;
          warning?: string;
        };

        const terms = searchParsed.data.query
          .toLowerCase()
          .split(/\s+/)
          .filter((t) => t.length >= 2);
        const ksorHits = KSOR_ADMITTED_RULES.filter((r) =>
          terms.some((t) => r.path.toLowerCase().includes(t)),
        )
          .slice(0, searchParsed.data.topK)
          .map((r) => ({
            source: 'ksor',
            docPath: r.path,
            versionSha256: r.sha256,
          }));

        return Response.json(
          {
            orgId: tenant.orgId,
            query: searchParsed.data.query,
            adapterKind: mirrorData.adapterKind,
            mirrorFreshness:
              mirrorData.adapterKind === 'qbo'
                ? {
                    stale: mirrorData.stale,
                    activeClose: mirrorData.activeClose,
                    limitHours: mirrorData.limitHours,
                    lastSyncedAt: mirrorData.lastSyncedAt,
                    ageHours: mirrorData.ageHours,
                    ...(mirrorData.warning ? { warning: mirrorData.warning } : {}),
                  }
                : {
                    stale: false,
                    activeClose: searchParsed.data.activeClose,
                    limitHours: searchParsed.data.activeClose ? 1 : 24,
                    lastSyncedAt: new Date().toISOString(),
                    ageHours: 0,
                  },
            results: ksorHits,
          },
          {
            headers: { 'cache-control': 'private, no-store' },
          },
        );
      }

      // GET /api/v1/dsor/mirror/status & POST /api/v1/dsor/mirror/refresh — 1h active-close / 24h off-close staleness guard
      if (
        url.pathname === '/api/v1/dsor/mirror/status' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const activeClose = url.searchParams.get('activeClose') === 'true';
        return getPlatformControl(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/moat/mirror/status?orgId=${encodeURIComponent(tenant.orgId)}&activeClose=${activeClose ? 'true' : 'false'}`,
          { method: 'GET' },
        );
      }

      if (
        url.pathname === '/api/v1/dsor/mirror/refresh' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            { error: 'Forbidden: mirror refresh requires owner or reviewer role.' },
            { status: 403 },
          );
        }
        const refreshParsed = z
          .object({
            source: z.enum(['webhook_change_feed', 'nightly_sync', 'manual_refresh']),
            lastSyncedAt: z.string().datetime().optional(),
            mirroredRecordCount: z.number().int().nonnegative().optional(),
          })
          .strict()
          .safeParse(rawBody);
        if (!refreshParsed.success) {
          return Response.json(
            { error: 'Invalid mirror refresh payload.', details: refreshParsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/moat/mirror/refresh',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              ...refreshParsed.data,
            }),
          },
        );
      }

      // PUT/GET /api/v1/settings/channel-cutoff — platform cut-off rehearsal switch
      if (
        url.pathname === '/api/v1/settings/channel-cutoff' &&
        (request.method === 'PUT' || request.method === 'GET')
      ) {
        if (request.method === 'GET') {
          const spoof = detectCrossTenantSpoof({
            request,
            verifiedOrgId: tenant.orgId,
          });
          if (spoof.spoofed) {
            return Response.json({ error: spoof.reason }, { status: 403 });
          }
          return getPlatformControl(env, tenant.orgId).fetch(
            `https://ledger-desk.internal/moat/channel-cutoff?orgId=${encodeURIComponent(tenant.orgId)}`,
            { method: 'GET' },
          );
        }
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: only company owner may toggle channel cut-off rehearsal state.' },
            { status: 403 },
          );
        }
        const cutoffParsed = z
          .object({
            platform: z.enum(['whatsapp', 'mcp_directory', 'qbo']),
            disabled: z.boolean(),
            reason: z.string().trim().max(300).optional(),
          })
          .strict()
          .safeParse(rawBody);
        if (!cutoffParsed.success) {
          return Response.json(
            { error: 'Invalid channel cutoff payload.', details: cutoffParsed.error.flatten() },
            { status: 400 },
          );
        }
        return getPlatformControl(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/moat/channel-cutoff',
          {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              ...cutoffParsed.data,
            }),
          },
        );
      }

      // =========================================================================
      // Step 33: Owner-Only Security Audit Log, Data Export, Monthly Access Reviews
      // & Data Retention Policy Endpoints (`/api/v1/security/*`)
      // =========================================================================

      // GET /api/v1/security/audit-log — OWNER ONLY; surfaces securityEvents beside DSoR decisions
      if (
        url.pathname === '/api/v1/security/audit-log' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: security audit log is restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/security/audit-log?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      // POST /api/v1/security/exports — OWNER ONLY; governed export logged to security_audit_logs
      if (
        url.pathname === '/api/v1/security/exports' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown> = {};
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            { error: 'Forbidden: data exports are restricted strictly to the company owner.' },
            { status: 403 },
          );
        }
        const parsed = DataExportRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid export request', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const exportId = `exp_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
        const qs = new URLSearchParams({
          orgId: tenant.orgId,
          role: tenant.role,
        });
        if (parsed.data.month) qs.set('month', parsed.data.month);
        const expRes = await getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/v1/expenses?${qs.toString()}`,
          { method: 'GET' },
        );
        const expData = expRes.ok ? await expRes.json() : { entries: [] };

        await getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/security/audit-log/append',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              actorUserId: tenant.userId,
              actorRole: 'owner',
              action: 'data_export',
              targetType: 'export',
              targetId: exportId,
              outcome: 'completed',
              summary: `Owner exported company records (${parsed.data.format})`,
              metadata: {
                format: parsed.data.format,
                ...(parsed.data.month ? { month: parsed.data.month } : {}),
              },
            }),
          },
        );
        return Response.json({
          exportId,
          orgId: tenant.orgId,
          format: parsed.data.format,
          exportedAt: new Date().toISOString(),
          data: expData,
        });
      }

      // GET /api/v1/security/access-reviews — OWNER ONLY; flags unconfirmed reviews >14d overdue
      if (
        url.pathname === '/api/v1/security/access-reviews' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: monthly access reviews are restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        const qs = new URLSearchParams({ orgId: tenant.orgId });
        const asOf = url.searchParams.get('asOf')?.trim();
        if (asOf) qs.set('asOf', asOf);
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/security/access-reviews?${qs.toString()}`,
          { method: 'GET' },
        );
      }

      // POST /api/v1/security/access-reviews/generate — OWNER ONLY; snapshots members, WhatsApp, API keys, connectors
      if (
        url.pathname === '/api/v1/security/access-reviews/generate' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown> = {};
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          rawBody = {};
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: generating monthly access reviews is restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        const parsed = GenerateAccessReviewRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid access review generate request', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const nowIso = parsed.data.nowIso ?? new Date().toISOString();
        const reviewMonth = parsed.data.reviewMonth ?? nowIso.slice(0, 7);

        // Assemble full Decision 3 access inventory strictly for tenant.orgId
        const invRes = await getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/org/access-inventory',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ orgId: tenant.orgId }),
          },
        );
        const invData = invRes.ok
          ? ((await invRes.json()) as {
              members?: AccessReviewMemberItem[];
              whatsappLinks?: AccessReviewWhatsappItem[];
            })
          : {};

        let apiKeys: AccessReviewApiKeyItem[] = [];
        if (env.API_KEY_DIRECTORY) {
          const keyListRes = await getApiKeyDirectory(env).fetch(
            `https://ledger-desk.internal/keys/list?orgId=${encodeURIComponent(tenant.orgId)}`,
            { method: 'GET' },
          );
          if (keyListRes.ok) {
            const kd = (await keyListRes.json()) as {
              keys?: Array<{
                keyId: string;
                name: string;
                keyPrefix: string;
                role: string;
                scopes: string[];
                createdAt: string;
                revokedAt: string | null;
              }>;
            };
            apiKeys = (kd.keys ?? [])
              .filter((k) => !k.revokedAt)
              .map((k) => ({
                keyId: k.keyId,
                name: k.name,
                keyPrefix: k.keyPrefix,
                role: k.role,
                scopes: k.scopes,
                active: true,
                createdAt: k.createdAt,
              }));
          }
        }

        let connectors: AccessReviewConnectorItem[] = [];
        if (env.PLATFORM_CONTROL) {
          const connListRes = await getPlatformControl(env, tenant.orgId).fetch(
            `https://ledger-desk.internal/connectors/list?orgId=${encodeURIComponent(tenant.orgId)}`,
            { method: 'GET' },
          );
          if (connListRes.ok) {
            const cd = (await connListRes.json()) as {
              connectors?: Array<{
                connectorId: string;
                connectorKind: string;
                label: string;
                accountRef: string;
                active: boolean;
                createdAt: string;
              }>;
            };
            connectors = (cd.connectors ?? [])
              .filter((c) => c.active)
              .map((c) => ({
                connectorId: c.connectorId,
                connectorKind: c.connectorKind,
                label: c.label,
                accountRef: c.accountRef,
                active: c.active,
                createdAt: c.createdAt,
              }));
          }
        }

        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/security/access-reviews/generate',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              reviewMonth,
              nowIso,
              members: invData.members ?? [],
              whatsappLinks: invData.whatsappLinks ?? [],
              apiKeys,
              connectors,
            }),
          },
        );
      }

      // POST /api/v1/security/access-reviews/:reviewId/confirm — OWNER ONLY
      const confirmReviewMatch = url.pathname.match(
        /^\/api\/v1\/security\/access-reviews\/([^/]+)\/confirm$/,
      );
      if (confirmReviewMatch?.[1] && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: confirming a monthly access review is restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        const parsed = ConfirmAccessReviewRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid confirmation body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const reviewId = decodeURIComponent(confirmReviewMatch[1]);
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/security/access-reviews/confirm',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              reviewId,
              ownerUserId: tenant.userId,
              note: parsed.data.note,
              ...(parsed.data.nowIso ? { nowIso: parsed.data.nowIso } : {}),
            }),
          },
        );
      }

      // GET /api/v1/security/retention/policy — OWNER ONLY; exposes code-enforced retention schedule & runs
      if (
        url.pathname === '/api/v1/security/retention/policy' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: data retention policy & run history are restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        const runsRes = await getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/security/retention/runs?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
        const runsData = runsRes.ok
          ? ((await runsRes.json()) as { runs?: unknown[] })
          : { runs: [] };
        return Response.json({
          orgId: tenant.orgId,
          policy: RETENTION_POLICY_BY_CLASS,
          runs: runsData.runs ?? [],
        });
      }

      // =========================================================================
      // Step 39: Skills over MCP Management & Connector Access Policies (`/api/v1/skills/*`, `/api/v1/settings/connector-access`)
      // =========================================================================

      // GET /api/v1/skills/shared — owner & reviewer view shared skill versions + ksorBuildMatched drift flag
      if (url.pathname === '/api/v1/skills/shared' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: shared skill management is restricted to owner and reviewer roles.',
            },
            { status: 403 },
          );
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/skills/shared',
          { method: 'GET' },
        );
      }

      // POST /api/v1/skills/shared/drafts — verified ACCA reviewer (`human:expert`) ONLY
      if (
        url.pathname === '/api/v1/skills/shared/drafts' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: only a platform-verified ACCA reviewer (human:expert) may draft shared skills.',
            },
            { status: 403 },
          );
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/skills/shared/drafts',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              actorUserId: tenant.userId,
              actorRole: tenant.role,
              ...(tenant.email ? { actorEmail: tenant.email } : {}),
              summary: rawBody.summary,
            }),
          },
        );
      }

      // POST /api/v1/skills/shared/:version/approve — verified ACCA reviewer (`human:expert`) ONLY
      const sharedApproveMatch = url.pathname.match(
        /^\/api\/v1\/skills\/shared\/(\d+)\/approve$/,
      );
      if (sharedApproveMatch && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: only a platform-verified ACCA reviewer (human:expert) may approve shared skills.',
            },
            { status: 403 },
          );
        }
        const version = Number.parseInt(sharedApproveMatch[1]!, 10);
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/skills/shared/approve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              actorUserId: tenant.userId,
              actorRole: tenant.role,
              ...(tenant.email ? { actorEmail: tenant.email } : {}),
              version,
              approvalNote: rawBody.approvalNote,
            }),
          },
        );
      }

      // GET /api/v1/skills/company — owner & reviewer inspect this company's playbook versions
      if (url.pathname === '/api/v1/skills/company' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: company skill settings are restricted to owner and reviewer roles.',
            },
            { status: 403 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/skills/company?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      // PUT /api/v1/skills/company/settings — OWNER ONLY; creates a new `draft` version (never auto-approves)
      if (
        url.pathname === '/api/v1/skills/company/settings' &&
        request.method === 'PUT'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: only the company owner may edit per-company skill settings.',
            },
            { status: 403 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/skills/company/settings',
          {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              actorUserId: tenant.userId,
              settings: rawBody,
            }),
          },
        );
      }

      // POST /api/v1/skills/company/:version/approve — OWNER ONLY
      const companyApproveMatch = url.pathname.match(
        /^\/api\/v1\/skills\/company\/(\d+)\/approve$/,
      );
      if (companyApproveMatch && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: only the company owner may approve per-company skill versions.',
            },
            { status: 403 },
          );
        }
        const version = Number.parseInt(companyApproveMatch[1]!, 10);
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/skills/company/approve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              actorUserId: tenant.userId,
              version,
              approvalNote: rawBody.approvalNote,
            }),
          },
        );
      }

      // GET /api/v1/settings/connector-access — OWNER ONLY
      if (
        url.pathname === '/api/v1/settings/connector-access' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: MCP connector access policy is restricted strictly to the company owner.',
            },
            { status: 403 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/skills/connector-access?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      // PUT /api/v1/settings/connector-access — OWNER ONLY
      if (
        url.pathname === '/api/v1/settings/connector-access' &&
        request.method === 'PUT'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner') {
          return Response.json(
            {
              error:
                'Forbidden: only the company owner may modify MCP connector access rules.',
            },
            { status: 403 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/internal/skills/connector-access',
          {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              actorUserId: tenant.userId,
              policy: rawBody,
            }),
          },
        );
      }

      // GET /api/v1/me — verified caller identity, company, and live DB role
      if (url.pathname === '/api/v1/me' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        return Response.json({
          userId: tenant.userId,
          orgId: tenant.orgId,
          role: tenant.role,
          ...(tenant.email ? { email: tenant.email } : {}),
        });
      }

      // Step 47: Enterprise Single Sign-On (OIDC & SAML 2.0) Provider Management (`owner` only)
      if (
        url.pathname === '/api/v1/enterprise/sso/providers' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        return getAuthDoor(env).fetch(
          `https://ledger-desk.internal/internal/sso/providers?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      if (
        url.pathname === '/api/v1/enterprise/sso/providers' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const parsed = RegisterSsoProviderRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid SSO provider payload.',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/sso/providers',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              ...parsed.data,
              organizationId: tenant.orgId,
              actorUserId: tenant.userId,
            }),
          },
        );
      }

      // Step 47 Phase 3 Option C: Owner DNS TXT domain-ownership verification for SSO provider
      const verifySsoDomainMatch = url.pathname.match(
        /^\/api\/v1\/enterprise\/sso\/providers\/([a-zA-Z0-9_-]{3,64})\/verify-domain$/,
      );
      if (verifySsoDomainMatch && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'settings:manage');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const parsed = VerifySsoDomainRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            {
              error: 'Invalid SSO domain verification payload.',
              details: parsed.error.flatten(),
            },
            { status: 400 },
          );
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/sso/verify-domain',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              organizationId: tenant.orgId,
              actorUserId: tenant.userId,
              providerId: verifySsoDomainMatch[1],
              verificationToken: parsed.data.verificationToken,
            }),
          },
        );
      }

      // GET /api/v1/mcp/audit-logs — safe correlation-ID MCP call logs (ZERO record contents; owner & reviewer only)
      if (
        url.pathname === '/api/v1/mcp/audit-logs' &&
        request.method === 'GET'
      ) {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        if (tenant.role !== 'owner' && tenant.role !== 'reviewer') {
          return Response.json(
            {
              error:
                'Forbidden: MCP audit logs are restricted to company owner and ACCA reviewer.',
            },
            { status: 403 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/internal/mcp/audit-logs?orgId=${encodeURIComponent(tenant.orgId)}`,
          { method: 'GET' },
        );
      }

      // GET /api/v1/books/summary?month=YYYY-MM (owner, reviewer, viewer)
      if (url.pathname === '/api/v1/books/summary' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'books:read');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const month = url.searchParams.get('month') ?? '2026-11';
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/v1/books/summary',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              role: tenant.role,
              month,
            }),
          },
        );
      }

      // POST /api/v1/books/ask (owner, reviewer, viewer)
      if (url.pathname === '/api/v1/books/ask' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
          freeTextFields: [
            typeof rawBody.question === 'string' ? rawBody.question : undefined,
          ],
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicAskBooksRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid request body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const perm = assertRoleCanPerform(tenant.role, 'books:read');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/v1/books/ask',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-correlation-id': correlationId,
            },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              role: tenant.role,
              month: parsed.data.month,
              question: parsed.data.question,
              correlationId,
            }),
          },
        );
      }

      // GET /api/v1/expenses?month=YYYY-MM (owner, reviewer, viewer — own org only)
      if (url.pathname === '/api/v1/expenses' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'books:read');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const month = url.searchParams.get('month');
        const qs = new URLSearchParams({
          orgId: tenant.orgId,
          role: tenant.role,
        });
        if (month) qs.set('month', month);
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/v1/expenses?${qs.toString()}`,
          { method: 'GET' },
        );
      }

      // Step 30: Tenant-Scoped R2 Receipt Retrieval (blocks cross-org keys & path traversal)
      if (url.pathname === '/api/v1/receipts' && request.method === 'GET') {
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const perm = assertRoleCanPerform(tenant.role, 'books:read');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const rawKey = url.searchParams.get('key') ?? '';
        const keyCheck = assertR2KeyBelongsToOrg(rawKey, tenant.orgId);
        if (!keyCheck.ok) {
          return Response.json({ error: keyCheck.reason }, { status: 403 });
        }
        if (!env.RECEIPTS_BUCKET) {
          return Response.json(
            { error: 'RECEIPTS_BUCKET binding is not configured.' },
            { status: 500 },
          );
        }
        const obj = await env.RECEIPTS_BUCKET.get(keyCheck.key);
        if (!obj) {
          return Response.json({ error: 'Receipt not found.' }, { status: 404 });
        }
        return new Response(await obj.arrayBuffer(), {
          status: 200,
          headers: {
            'content-type':
              obj.httpMetadata?.contentType ?? 'application/octet-stream',
            'cache-control': 'no-store, private',
            'x-content-type-options': 'nosniff',
          },
        });
      }

      // POST /api/v1/expenses (owner only — viewer & reviewer refused in code)
      if (url.pathname === '/api/v1/expenses' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const att = rawBody.attachment as
          | { extractedText?: string; contentBase64?: string }
          | undefined;
        let decodedAttText: string | undefined;
        if (typeof att?.contentBase64 === 'string') {
          try {
            decodedAttText = atob(att.contentBase64);
          } catch {
            decodedAttText = undefined;
          }
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
          freeTextFields: [
            typeof rawBody.note === 'string' ? rawBody.note : undefined,
            typeof rawBody.supplier === 'string' ? rawBody.supplier : undefined,
            att?.extractedText,
            decodedAttText,
          ],
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicRecordExpenseRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid expense body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const perm = assertRoleCanPerform(tenant.role, 'expense:record');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const paidCheck = await enforceTenantPaidAccess({
          env,
          orgId: tenant.orgId,
          action: 'expense:record',
          requestOrigin: url.origin,
        });
        if (!paidCheck.allowed) {
          return Response.json(
            {
              error: paidCheck.decision.reason,
              reasonCode: paidCheck.decision.reasonCode,
              effectiveStatus: paidCheck.decision.effectiveStatus,
              paymentUrl: paidCheck.paymentUrl,
              elicitation: paidCheck.elicitation.elicitation,
            },
            { status: 402 },
          );
        }
        if (parsed.data.attachment) {
          const check = validateReceiptAttachment(parsed.data.attachment, {
            allowSyntheticReceiptBytes: isTestFlagEnabled(
              env,
              'ALLOW_SYNTHETIC_RECEIPT_BYTES',
            ),
          });
          if (!check.ok) {
            return Response.json({ error: check.reason }, { status: 400 });
          }
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/v1/expenses',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-correlation-id': correlationId,
            },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
              userId: tenant.userId,
              role: tenant.role,
              correlationId,
            }),
          },
        );
      }

      // POST /api/v1/closes/start (owner only; strict schema strips simulation flags)
      if (url.pathname === '/api/v1/closes/start' && request.method === 'POST') {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicStartCloseRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid close start body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const perm = assertRoleCanPerform(tenant.role, 'close:start');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }

        const paidCheck = await enforceTenantPaidAccess({
          env,
          orgId: tenant.orgId,
          action: 'close:start',
          requestOrigin: url.origin,
        });
        if (!paidCheck.allowed) {
          return Response.json(
            {
              error: paidCheck.decision.reason,
              reasonCode: paidCheck.decision.reasonCode,
              effectiveStatus: paidCheck.decision.effectiveStatus,
              paymentUrl: paidCheck.paymentUrl,
              elicitation: paidCheck.elicitation.elicitation,
            },
            { status: 402 },
          );
        }

        // Step 37 Phase 1A Q2: Explicit Starter -> Growth pre-close confirmation gate
        const tierGate = evaluateCloseTierGate({
          currentPlan: paidCheck.account.planCode,
          transactionCount: parsed.data.statementBatch.rows.length,
          accountCount: parsed.data.accountCount ?? 1,
          growthUpgradeConfirmed: parsed.data.confirmGrowthTier === true,
        });
        if (!tierGate.allowed) {
          return Response.json(
            {
              error: tierGate.message,
              requiredAction: tierGate.requiredAction,
              effectivePlan: tierGate.effectivePlan,
              quotedPricePkr: tierGate.quotedPricePkr,
              options: tierGate.options,
            },
            { status: 402 },
          );
        }

        const workflowId = `company:${tenant.orgId}:close:${parsed.data.month}`;
        const globalCheck = await getGlobalCoordinator(env).fetch(
          'https://ledger-desk.internal/check-and-reserve',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ estimatedCostMinor: '0' }),
          },
        );
        if (!globalCheck.ok) return globalCheck;

        const lockCheck = await getCompanyCoordinator(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/lock/acquire',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-coord-org-id': tenant.orgId,
            },
            body: JSON.stringify({
              orgId: tenant.orgId,
              period: parsed.data.month,
              workflowId,
            }),
          },
        );
        if (!lockCheck.ok) return lockCheck;

        return getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/workflow/start',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-correlation-id': correlationId,
            },
            body: JSON.stringify({
              ...parsed.data,
              orgId: tenant.orgId,
              userId: tenant.userId,
              role: tenant.role,
              correlationId,
            }),
          },
        );
      }

      // GET /api/v1/closes/:workflowId (own org only; cross-tenant -> 403)
      const v1CloseMatch = url.pathname.match(/^\/api\/v1\/closes\/([^/]+)$/);
      if (v1CloseMatch?.[1] && request.method === 'GET') {
        const perm = assertRoleCanPerform(tenant.role, 'books:read');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const workflowInstanceId = decodeURIComponent(v1CloseMatch[1]);
        if (!workflowBelongsToOrg(workflowInstanceId, tenant.orgId)) {
          return Response.json(
            { error: 'Cross-tenant close read rejected.' },
            { status: 403 },
          );
        }
        return getOrgProcessStore(env, tenant.orgId).fetch(
          `https://ledger-desk.internal/workflow/status?workflowInstanceId=${encodeURIComponent(workflowInstanceId)}`,
          { method: 'GET' },
        );
      }

      // POST /api/v1/approvals/:approvalId/respond (named reviewer signed in to right org)
      const v1ApprovalMatch = url.pathname.match(
        /^\/api\/v1\/approvals\/([^/]+)\/respond$/,
      );
      if (v1ApprovalMatch?.[1] && request.method === 'POST') {
        // Step 35 Phase 3: Fail closed with HTTP 503 + zero-PII maintenance notice while GlobalCoordinatorDO is halted
        if (env.GLOBAL_COORDINATOR) {
          const gRes = await getGlobalCoordinator(env).fetch(
            'https://ledger-desk.internal/status',
            {
              method: 'GET',
              headers: {
                'x-correlation-id': correlationId,
                traceparent: traceCtx.traceparent,
              },
            },
          );
          if (gRes.ok) {
            const gState = (await gRes.json()) as { stopped?: boolean };
            if (gState.stopped) {
              return Response.json(
                {
                  error:
                    'Ledger Desk is temporarily paused for incident recovery; your approval link remains valid — please retry after /status clears.',
                  statusCode: 'GLOBAL_STOP_ACTIVE',
                  statusPage: '/status',
                },
                {
                  status: 503,
                  headers: { 'retry-after': '300' },
                },
              );
            }
          }
        }
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = ApprovalRespondRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid approval body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const approvalId = decodeURIComponent(v1ApprovalMatch[1]);
        const appRes = await getOrgProcessStore(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/v1/approvals/respond',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-correlation-id': correlationId,
            },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              role: tenant.role,
              approvalId,
              token: parsed.data.token,
              decision: parsed.data.decision,
              ...(parsed.data.note !== undefined ? { note: parsed.data.note } : {}),
            }),
          },
        );
        if (appRes.ok) {
          await getOrgProcessStore(env, tenant.orgId).fetch(
            'https://ledger-desk.internal/internal/security/audit-log/append',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                orgId: tenant.orgId,
                actorUserId: tenant.userId,
                actorRole: tenant.role,
                action: 'approval_decided',
                targetType: 'approval',
                targetId: approvalId,
                outcome: 'completed',
                summary: `Signed approval link decided (${parsed.data.decision})`,
                metadata: { decision: parsed.data.decision },
              }),
            },
          );
        }
        return appRes;
      }

      // POST /api/v1/worker/messages (tenant-bound conversation; rejects cross-company docs & sim flags)
      if (
        url.pathname === '/api/v1/worker/messages' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const att = rawBody.attachment as
          | { extractedText?: string; contentBase64?: string }
          | undefined;
        const expIn = rawBody.expenseInput as { note?: string } | undefined;
        let decodedAttText: string | undefined;
        if (typeof att?.contentBase64 === 'string') {
          try {
            decodedAttText = atob(att.contentBase64);
          } catch {
            decodedAttText = undefined;
          }
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
          freeTextFields: [
            typeof rawBody.message === 'string' ? rawBody.message : undefined,
            att?.extractedText,
            decodedAttText,
            expIn?.note,
          ],
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicWorkerMessageRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid worker message body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }

        // Enforce role table in code before delegating to conversation DO
        const action = parsed.data.statementBatch
          ? 'close:start'
          : parsed.data.expenseInput || parsed.data.attachment
            ? 'expense:record'
            : 'books:read';
        const perm = assertRoleCanPerform(tenant.role, action);
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const paidCheck = await enforceTenantPaidAccess({
          env,
          orgId: tenant.orgId,
          action,
          requestOrigin: url.origin,
        });
        if (!paidCheck.allowed) {
          return Response.json(
            {
              error: paidCheck.decision.reason,
              reasonCode: paidCheck.decision.reasonCode,
              effectiveStatus: paidCheck.decision.effectiveStatus,
              paymentUrl: paidCheck.paymentUrl,
              elicitation: paidCheck.elicitation.elicitation,
            },
            { status: 402 },
          );
        }
        if (parsed.data.attachment) {
          const check = validateReceiptAttachment(parsed.data.attachment, {
            allowSyntheticReceiptBytes: isTestFlagEnabled(
              env,
              'ALLOW_SYNTHETIC_RECEIPT_BYTES',
            ),
          });
          if (!check.ok) {
            return Response.json({ error: check.reason }, { status: 400 });
          }
        }

        const doName = `company:${tenant.orgId}:conversation:${parsed.data.conversationId}`;
        const stub = env.PI_WORKER.get(env.PI_WORKER.idFromName(doName));
        return stub.fetch('https://ledger-desk.internal/conversation/message', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-verified-tenant-source': 'better-auth',
            'x-test-auth-user': tenant.userId,
            'x-test-auth-org': tenant.orgId,
            'x-test-auth-role': tenant.role,
            'x-do-name': doName,
            'x-conversation-id': parsed.data.conversationId,
            'x-correlation-id': correlationId,
          },
          body: JSON.stringify({
            requestId: parsed.data.requestId,
            month: parsed.data.month,
            message: parsed.data.message,
            ...(parsed.data.attachment
              ? { attachment: parsed.data.attachment }
              : {}),
            ...(parsed.data.expenseInput
              ? { expenseInput: parsed.data.expenseInput }
              : {}),
            ...(parsed.data.statementBatch
              ? { statementBatch: parsed.data.statementBatch }
              : {}),
          }),
        });
      }

      // POST /api/v1/coordinator/stop (owner only)
      if (
        url.pathname === '/api/v1/coordinator/stop' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicCoordinatorStopRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid coordinator stop body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const perm = assertRoleCanPerform(tenant.role, 'coordinator:stop');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        const stopRes = await getCompanyCoordinator(env, tenant.orgId).fetch(
          'https://ledger-desk.internal/stop',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-coord-org-id': tenant.orgId,
            },
            body: JSON.stringify({
              stopped: parsed.data.stopped,
              orgId: tenant.orgId,
            }),
          },
        );
        if (stopRes.ok) {
          await getOrgProcessStore(env, tenant.orgId).fetch(
            'https://ledger-desk.internal/internal/security/audit-log/append',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                orgId: tenant.orgId,
                actorUserId: tenant.userId,
                actorRole: tenant.role,
                action: 'admin_action',
                targetType: 'stop_switch',
                targetId: `company:${tenant.orgId}:coordinator`,
                outcome: 'completed',
                summary: `Company stop switch set to ${parsed.data.stopped ? 'stopped' : 'active'}`,
                metadata: { stopped: parsed.data.stopped },
              }),
            },
          );
        }
        return stopRes;
      }

      // POST /api/v1/channels/whatsapp/link-code (generate 10-min one-time linking code)
      if (
        url.pathname === '/api/v1/channels/whatsapp/link-code' &&
        request.method === 'POST'
      ) {
        const perm = assertRoleCanPerform(tenant.role, 'whatsapp:link');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/whatsapp/link-code',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
            }),
          },
        );
      }

      // POST /api/v1/channels/whatsapp/link (confirm one-time code -> link 1 phone to 1 member)
      if (
        url.pathname === '/api/v1/channels/whatsapp/link' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicWhatsappLinkConfirmSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid WhatsApp link body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        const perm = assertRoleCanPerform(tenant.role, 'whatsapp:link');
        if (!perm.allowed) {
          return Response.json({ error: perm.reason }, { status: 403 });
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/whatsapp/link',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              phoneNumber: parsed.data.phoneNumber,
              code: parsed.data.code,
              optedIn: parsed.data.optedIn,
            }),
          },
        );
      }

      // POST /api/v1/channels/whatsapp/outbound-policy (24h customer-service window vs template check)
      if (
        url.pathname === '/api/v1/channels/whatsapp/outbound-policy' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicWhatsappOutboundPolicySchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid outbound policy body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/whatsapp/outbound-policy',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              phoneNumber: parsed.data.phoneNumber,
              ...(parsed.data.nowMs !== undefined ? { nowMs: parsed.data.nowMs } : {}),
            }),
          },
        );
      }

      // POST /api/v1/channels/whatsapp/unlink (immediately revoke lost or SIM-swapped phone — SEC-07)
      if (
        url.pathname === '/api/v1/channels/whatsapp/unlink' &&
        request.method === 'POST'
      ) {
        let rawBody: Record<string, unknown>;
        try {
          rawBody = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }
        const spoof = detectCrossTenantSpoof({
          request,
          verifiedOrgId: tenant.orgId,
          body: rawBody,
        });
        if (spoof.spoofed) {
          return Response.json({ error: spoof.reason }, { status: 403 });
        }
        const parsed = PublicWhatsappUnlinkSchema.safeParse(rawBody);
        if (!parsed.success) {
          return Response.json(
            { error: 'Invalid WhatsApp unlink body', details: parsed.error.flatten() },
            { status: 400 },
          );
        }
        return getAuthDoor(env).fetch(
          'https://ledger-desk.internal/internal/whatsapp/unlink',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: tenant.orgId,
              userId: tenant.userId,
              role: tenant.role,
              phoneNumber: parsed.data.phoneNumber,
            }),
          },
        );
      }

      return Response.json({ error: 'Not Found' }, { status: 404 });
      })();
      const responseWithLimits = apiKeyRateLimit
        ? attachRateLimitHeaders(v1Response, apiKeyRateLimit)
        : v1Response;
      emitOtelSpanLog({
        name: 'http.api_v1',
        component: 'http',
        action: `${request.method} ${url.pathname}`,
        correlationId,
        traceId: traceCtx.traceId,
        ...(traceCtx.parentSpanId ? { parentSpanId: traceCtx.parentSpanId } : {}),
        startMs: startedAtMs,
        durationMs: Date.now() - startedAtMs,
        status: responseWithLimits.status >= 500 ? 'error' : 'ok',
        attributes: { 'http.status_code': responseWithLimits.status },
      });
      return withTraceHeaders(responseWithLimits, correlationId, traceCtx);
    }

    // =========================================================================
    // Signed Bank/Wallet Webhook (Edge HMAC <1 ms -> Outbox + Queue + Accept-Once)
    // Kept active for webhooks, with fail-closed secret loading (SEC-14) and
    // test-only simulation flag rejection in non-test environments (SEC-01).
    // =========================================================================
    if (
      url.pathname === '/worker/webhooks/bank-feed' &&
      request.method === 'POST'
    ) {
      const rawBody = await request.text();
      const sigHeader = request.headers.get('x-webhook-signature');

      let parsedBody: { orgId?: string; simulateDropQueueSend?: unknown };
      try {
        parsedBody = JSON.parse(rawBody) as {
          orgId?: string;
          simulateDropQueueSend?: unknown;
        };
      } catch {
        return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
      }
      const orgId = parsedBody.orgId?.trim();
      if (!orgId) {
        return Response.json(
          { error: 'Webhook payload missing orgId' },
          { status: 400 },
        );
      }

      // Step 30: Prefer per-company connector secret stored in PlatformControlDO for THIS orgId.
      // If the company has registered its own bank_feed connector, ONLY that company's secret is accepted.
      let perCompanyVerified = false;
      if (env.PLATFORM_CONTROL) {
        const checkRes = await getPlatformControl(env, orgId).fetch(
          'https://ledger-desk.internal/connectors/verify-webhook-hmac',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId,
              rawBody,
              signatureHeader: sigHeader,
            }),
          },
        );
        if (checkRes.ok) {
          const checkData = (await checkRes.json()) as {
            hasPerCompanyConnector?: boolean;
            valid?: boolean;
          };
          if (checkData.hasPerCompanyConnector) {
            if (!checkData.valid) {
              return Response.json(
                {
                  error:
                    'Invalid webhook HMAC-SHA256 signature for this company connector.',
                },
                { status: 401 },
              );
            }
            perCompanyVerified = true;
          }
        }
      }

      if (!perCompanyVerified) {
        let secret: string;
        try {
          secret = requireRuntimeSecret(env, 'WEBHOOK_SIGNING_SECRET');
        } catch (err) {
          if (err instanceof MissingSecretError) return missingSecretResponse();
          throw err;
        }
        const validSig = await verifyWebhookSignature(
          rawBody,
          sigHeader,
          secret,
        );
        if (!validSig) {
          return Response.json(
            { error: 'Invalid or missing webhook HMAC-SHA256 signature.' },
            { status: 401 },
          );
        }
      }

      if (
        'simulateDropQueueSend' in parsedBody &&
        parsedBody.simulateDropQueueSend !== undefined &&
        !isTestFlagEnabled(env, 'ENABLE_LEGACY_TEST_ROUTES')
      ) {
        return Response.json(
          { error: 'Test-only simulation flags are rejected.' },
          { status: 400 },
        );
      }

      return getOrgProcessStore(env, orgId).fetch(
        'https://ledger-desk.internal/webhook/ingest',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: rawBody,
        },
      );
    }

    // =========================================================================
    // Step 24 (SEC-01): Legacy Step 16/18/19 Test-Harness Routes
    // Fail CLOSED (404) unless explicit test-only binding ENABLE_LEGACY_TEST_ROUTES === 'true'.
    // NEVER enabled in wrangler.jsonc or deployed staging/production Workers.
    // =========================================================================
    if (!isTestFlagEnabled(env, 'ENABLE_LEGACY_TEST_ROUTES')) {
      return new Response('Not Found', { status: 404 });
    }

    // Step 16 comparison endpoints (preserved for local Vitest regression only)
    if (url.pathname === '/pi/ask') {
      return routeStep16Ask(env.PI_WORKER, request);
    }
    if (url.pathname === '/sdk/ask') {
      return routeStep16Ask(env.SDK_WORKER, request);
    }

    // Step 18: Admitted-only KSoR rules endpoint (drafts are NEVER admitted)
    if (url.pathname === '/worker/ksor/rules' && request.method === 'GET') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      return Response.json({
        buildId: KSOR_BUILD_ID,
        draftsAdmitted: KSOR_DRAFTS_ADMITTED,
        rules: KSOR_ADMITTED_RULES.map((r) => ({
          path: r.path,
          status: r.status,
          sha256: r.sha256,
        })),
      });
    }

    // Step 18: Conversation messages -> DO named company:<companyId>:conversation:<conversationId>
    const msgMatch = url.pathname.match(
      /^\/worker\/conversations\/([^/]+)\/messages$/,
    );
    if (msgMatch?.[1] && request.method === 'POST') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const conversationId = decodeURIComponent(msgMatch[1]);
      const doName = `company:${auth.orgId}:conversation:${conversationId}`;
      const stub = env.PI_WORKER.get(env.PI_WORKER.idFromName(doName));
      return stub.fetch('https://ledger-desk.internal/conversation/message', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-test-auth-user': auth.userId,
          'x-test-auth-org': auth.orgId,
          'x-test-auth-role': auth.role,
          'x-do-name': doName,
          'x-conversation-id': conversationId,
        },
        body: await request.text(),
      });
    }

    // Step 18: Conversation state -> same DO
    const stateMatch = url.pathname.match(
      /^\/worker\/conversations\/([^/]+)\/state$/,
    );
    if (stateMatch?.[1] && request.method === 'GET') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const conversationId = decodeURIComponent(stateMatch[1]);
      const doName = `company:${auth.orgId}:conversation:${conversationId}`;
      const stub = env.PI_WORKER.get(env.PI_WORKER.idFromName(doName));
      return stub.fetch('https://ledger-desk.internal/conversation/state', {
        method: 'GET',
        headers: {
          'x-test-auth-user': auth.userId,
          'x-test-auth-org': auth.orgId,
          'x-test-auth-role': auth.role,
          'x-do-name': doName,
          'x-conversation-id': conversationId,
        },
      });
    }

    // Step 18: Signed expiring approval link response
    const approvalMatch = url.pathname.match(
      /^\/worker\/approvals\/([^/]+)\/respond$/,
    );
    if (approvalMatch?.[1] && request.method === 'POST') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const approvalId = decodeURIComponent(approvalMatch[1]);
      const rawText = await request.text();
      const parsed = ApprovalRespondRequestSchema.safeParse(
        JSON.parse(rawText),
      );
      if (!parsed.success) {
        return Response.json(
          { error: 'Invalid approval body', details: parsed.error.flatten() },
          { status: 400 },
        );
      }

      let secret: string;
      try {
        secret = requireRuntimeSecret(env, 'APPROVAL_SIGNING_SECRET');
      } catch (err) {
        if (err instanceof MissingSecretError) return missingSecretResponse();
        throw err;
      }
      const verified = await verifyApprovalToken(parsed.data.token, secret);
      if (!verified.ok) {
        return Response.json(
          { error: verified.reason },
          { status: verified.code === 'expired' ? 410 : 403 },
        );
      }
      if (
        verified.payload.approvalId !== approvalId ||
        verified.payload.orgId !== auth.orgId
      ) {
        return Response.json(
          { error: 'Approval token orgId or approvalId mismatch.' },
          { status: 403 },
        );
      }

      const doName = `company:${verified.payload.orgId}:conversation:${verified.payload.conversationId}`;
      const stub = env.PI_WORKER.get(env.PI_WORKER.idFromName(doName));
      return stub.fetch('https://ledger-desk.internal/approval/respond', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-test-auth-user': auth.userId,
          'x-test-auth-org': auth.orgId,
          'x-test-auth-role': auth.role,
          'x-approval-id': approvalId,
        },
        body: rawText,
      });
    }

    // Step 18: Org-scoped DSoR audit listing
    if (url.pathname === '/worker/dsor/audit' && request.method === 'GET') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const auditDoName = `company:${auth.orgId}:audit`;
      const stub = env.PI_WORKER.get(env.PI_WORKER.idFromName(auditDoName));
      return stub.fetch('https://ledger-desk.internal/audit', {
        method: 'GET',
        headers: {
          'x-test-auth-user': auth.userId,
          'x-test-auth-org': auth.orgId,
          'x-test-auth-role': auth.role,
        },
      });
    }

    // =========================================================================
    // Step 19: MonthlyClose Cloudflare Workflow, SSoR Case File, Signed Webhook,
    // Transactional Outbox + Queue, Thin Cron Dispatcher & Hybrid Coordinators
    // =========================================================================

    // 1. Start MonthlyClose Workflow (checks Global + Company Coordinator DOs first)
    if (
      url.pathname === '/worker/workflows/monthly-close/start' &&
      request.method === 'POST'
    ) {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const body = (await request.json()) as {
        month?: string;
        requestId?: string;
        statementBatch?: unknown;
        reviewTimeoutMs?: number;
        simulateCrashBeforeStartRecorded?: boolean;
      };
      const month = String(body.month ?? '');
      const workflowId = `company:${auth.orgId}:close:${month}`;

      // Check tenant-free Global Coordinator first (emergency stop & daily spend ceiling)
      const globalCheck = await getGlobalCoordinator(env).fetch(
        'https://ledger-desk.internal/check-and-reserve',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ estimatedCostMinor: '0' }),
        },
      );
      if (!globalCheck.ok) return globalCheck;

      // Check per-company Coordinator DO (stop switch & (companyId, period) lock)
      const lockCheck = await getCompanyCoordinator(env, auth.orgId).fetch(
        'https://ledger-desk.internal/lock/acquire',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-coord-org-id': auth.orgId,
          },
          body: JSON.stringify({
            orgId: auth.orgId,
            period: month,
            workflowId,
          }),
        },
      );
      if (!lockCheck.ok) return lockCheck;

      return getOrgProcessStore(env, auth.orgId).fetch(
        'https://ledger-desk.internal/workflow/start',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ...body,
            orgId: auth.orgId,
            userId: auth.userId,
            role: auth.role,
          }),
        },
      );
    }

    // 2. Workflow events: owner-review / acca-review / timeout
    const wfEventMatch = url.pathname.match(
      /^\/worker\/workflows\/monthly-close\/([^/]+)\/events\/(owner-review|acca-review|timeout)$/,
    );
    if (wfEventMatch?.[1] && wfEventMatch[2] && request.method === 'POST') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const workflowInstanceId = decodeURIComponent(wfEventMatch[1]);
      const eventKind = wfEventMatch[2];

      // Tenant isolation rail: Company B can NEVER signal Company A's workflow
      if (!workflowBelongsToOrg(workflowInstanceId, auth.orgId)) {
        return Response.json(
          { error: 'Cross-tenant workflow event rejected.' },
          { status: 403 },
        );
      }

      const raw = (await request.json()) as Record<string, unknown>;
      return getOrgProcessStore(env, auth.orgId).fetch(
        `https://ledger-desk.internal/workflow/${eventKind}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            ...raw,
            orgId: auth.orgId,
            userId: auth.userId,
            role: auth.role,
            workflowInstanceId,
          }),
        },
      );
    }

    // 3. Get Workflow status (tenant-scoped)
    const wfStatusMatch = url.pathname.match(
      /^\/worker\/workflows\/monthly-close\/([^/]+)$/,
    );
    if (wfStatusMatch?.[1] && request.method === 'GET') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const workflowInstanceId = decodeURIComponent(wfStatusMatch[1]);

      if (!workflowBelongsToOrg(workflowInstanceId, auth.orgId)) {
        return Response.json(
          { error: 'Cross-tenant workflow read rejected.' },
          { status: 403 },
        );
      }

      return getOrgProcessStore(env, auth.orgId).fetch(
        `https://ledger-desk.internal/workflow/status?workflowInstanceId=${encodeURIComponent(workflowInstanceId)}`,
        { method: 'GET' },
      );
    }

    // 4. Signed bank/wallet webhook handled above (before legacy gate)

    // 5. Thin Cron first-working-day dispatcher & orphan outbox sweeper
    if (url.pathname === '/worker/cron/dispatch' && request.method === 'POST') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const body = (await request.json()) as {
        isoDate?: string;
        sweepOrphanedOutbox?: boolean;
      };
      const isoDate = body.isoDate ?? new Date().toISOString().slice(0, 10);
      const { isFirstWorkingDay, targetCloseMonth } =
        evaluateFirstWorkingDay(isoDate);

      const dispatchedWorkflowIds: string[] = [];
      if (isFirstWorkingDay) {
        const wfId = `company:${auth.orgId}:close:${targetCloseMonth}`;
        if (env.EVENTS_QUEUE) {
          await env.EVENTS_QUEUE.send({
            orgId: auth.orgId,
            eventId: `cron:${wfId}`,
            eventType: 'monthly_close.scheduled',
            workflowInstanceId: wfId,
          });
        }
        dispatchedWorkflowIds.push(wfId);
      }

      let sweptOrphanCount = 0;
      if (body.sweepOrphanedOutbox) {
        const sweepRes = await getOrgProcessStore(env, auth.orgId).fetch(
          'https://ledger-desk.internal/outbox/sweep',
          { method: 'POST' },
        );
        if (sweepRes.ok) {
          const swept = (await sweepRes.json()) as { sweptOrphanCount?: number };
          sweptOrphanCount = swept.sweptOrphanCount ?? 0;
        }
      }

      return Response.json({
        isoDate,
        isFirstWorkingDay,
        targetCloseMonth,
        dispatchedWorkflowIds,
        sweptOrphanCount,
      });
    }

    // 6. Hybrid Coordinator DO endpoints (Company + Tenant-Free Global)
    if (
      url.pathname === '/worker/coordinator/step/begin' &&
      request.method === 'POST'
    ) {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const body = (await request.json()) as {
        period?: string;
        stepId?: string;
        estimatedCostMinor?: string;
      };

      const globalRes = await getGlobalCoordinator(env).fetch(
        'https://ledger-desk.internal/check-and-reserve',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            estimatedCostMinor: body.estimatedCostMinor ?? '0',
          }),
        },
      );
      if (!globalRes.ok) return globalRes;

      return getCompanyCoordinator(env, auth.orgId).fetch(
        'https://ledger-desk.internal/step/begin',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-coord-org-id': auth.orgId,
          },
          body: JSON.stringify({ ...body, orgId: auth.orgId }),
        },
      );
    }

    if (
      url.pathname === '/worker/coordinator/step/finish' &&
      request.method === 'POST'
    ) {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const body = (await request.json()) as Record<string, unknown>;
      return getCompanyCoordinator(env, auth.orgId).fetch(
        'https://ledger-desk.internal/step/finish',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-coord-org-id': auth.orgId,
          },
          body: JSON.stringify({ ...body, orgId: auth.orgId }),
        },
      );
    }

    if (
      url.pathname === '/worker/coordinator/stop' &&
      request.method === 'POST'
    ) {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      if (auth.role === 'staff') {
        return Response.json(
          { error: 'Forbidden: only owner or reviewer:expert may toggle company stop switch.' },
          { status: 403 },
        );
      }
      const body = (await request.json()) as Record<string, unknown>;
      return getCompanyCoordinator(env, auth.orgId).fetch(
        'https://ledger-desk.internal/stop',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-coord-org-id': auth.orgId,
          },
          body: JSON.stringify({ ...body, orgId: auth.orgId }),
        },
      );
    }

    if (
      url.pathname === '/worker/coordinator/global/stop' &&
      request.method === 'POST'
    ) {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      if (auth.role === 'staff') {
        return Response.json(
          { error: 'Forbidden: only owner or reviewer:expert may toggle global emergency stop.' },
          { status: 403 },
        );
      }
      const body = (await request.json()) as Record<string, unknown>;
      return getGlobalCoordinator(env).fetch(
        'https://ledger-desk.internal/stop',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ stopped: Boolean(body.stopped) }),
        },
      );
    }

    // 7. SSoR inbound untrusted email/WhatsApp message -> always origin='reported'
    const inboundMatch = url.pathname.match(
      /^\/worker\/matters\/([^/]+)\/inbound-message$/,
    );
    if (inboundMatch?.[1] && request.method === 'POST') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const month = decodeURIComponent(inboundMatch[1]);
      const body = (await request.json()) as Record<string, unknown>;
      return getOrgProcessStore(env, auth.orgId).fetch(
        'https://ledger-desk.internal/matter/inbound-message',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...body, orgId: auth.orgId, month }),
        },
      );
    }

    // 8. Brand-new conversation resumes matter strictly from SSoR case file (zero chat history)
    const resumeMatch = url.pathname.match(
      /^\/worker\/conversations\/([^/]+)\/resume-matter\/([^/]+)$/,
    );
    if (resumeMatch?.[1] && resumeMatch[2] && request.method === 'GET') {
      const auth = extractVerifiedHeaders(request);
      if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const month = decodeURIComponent(resumeMatch[2]);
      return getOrgProcessStore(env, auth.orgId).fetch(
        `https://ledger-desk.internal/matter/resume?orgId=${encodeURIComponent(auth.orgId)}&month=${encodeURIComponent(month)}`,
        { method: 'GET' },
      );
    }

    return new Response('Not Found', { status: 404 });
  },

  /**
   * Cloudflare Queue accept-once consumer (Option 1 — Outbox + Queue + Cron Sweeper).
   */
  async queue(batch: MessageBatch<unknown>, env: Env): Promise<void> {
    for (const msg of batch.messages) {
      const body = msg.body as QueueEventMessage | undefined;
      if (
        body?.kind === 'mcp_lifecycle_event' &&
        body.orgId &&
        body.event
      ) {
        await getOrgProcessStore(env, body.orgId).fetch(
          'https://ledger-desk.internal/internal/events/deliver',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: body.orgId,
              event: body.event,
            }),
          },
        );
      } else if (
        body?.orgId &&
        body?.eventId &&
        body.eventType === 'bank_feed.received'
      ) {
        await getOrgProcessStore(env, body.orgId).fetch(
          'https://ledger-desk.internal/outbox/consume',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: body.orgId,
              eventId: body.eventId,
            }),
          },
        );
      } else if (
        body?.kind === 'outbound_webhook' &&
        body.orgId &&
        body.deliveryId
      ) {
        const deliverRes = await getPlatformControl(env, body.orgId).fetch(
          'https://ledger-desk.internal/webhooks/deliver-queued',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              orgId: body.orgId,
              deliveryId: body.deliveryId,
            }),
          },
        );
        if (!deliverRes.ok) {
          msg.retry();
          continue;
        }
      }
      msg.ack();
    }
  },

  /**
   * Thin Cloudflare Cron Trigger dispatcher:
   * - Sweeps orphaned outbox rows (crash recovery between DB commit and QUEUE.send)
   * - Runs daily scheduled data retention purge per company (Step 33 Decision 4 TTLs)
   * - On the first working day of the month, enqueues per-company MonthlyClose triggers AND
   *   generates the monthly access review report for each company's owner (Step 33 Decision 3)
   */
  async scheduled(
    controller: ScheduledController,
    env: Env,
  ): Promise<void> {
    const scheduledDate = new Date(controller.scheduledTime);
    const nowIso = scheduledDate.toISOString();
    const isoDate = nowIso.slice(0, 10);
    const reviewMonth = nowIso.slice(0, 7);
    const orgIds = ['org_synth_alpha', 'org_synth_beta'];

    // Step 42 & Step 48: Dedicated Monday 08:00 PKT ("0 3 * * 1" UTC) Weekly Metrics Brief
    // + Weekly GTM Brand-Voice Content Draft (pending_approval) & Pipeline/CAC Report Cron
    if (controller.cron === MONDAY_BRIEF_CRON_EXPRESSION) {
      const isoWeek = isoWeekFromDate(scheduledDate);
      if (env.PLATFORM_CONTROL) {
        await Promise.all(
          orgIds.map(async (orgId) => {
            await getPlatformControl(env, orgId).fetch(
              'https://ledger-desk.internal/operations/weekly-brief/cron-hydrate',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  orgId,
                  isoWeek,
                  generatedAt: nowIso,
                  datasetLabel: 'SYNTHETIC',
                }),
              },
            );
            await getPlatformControl(env, orgId).fetch(
              'https://ledger-desk.internal/gtm/cron/weekly-run',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  orgId,
                  isoWeek,
                  generatedAt: nowIso,
                  datasetLabel: 'SYNTHETIC',
                }),
              },
            );
          }),
        );
      }
      return;
    }

    // Step 43: Weekly Sunday 06:00 PKT ("0 1 * * 0" UTC) Dream Workflow Cron
    // Runs on cheapest qualifying model; writes ONLY candidates, leaving memory unchanged.
    if (controller.cron === WEEKLY_DREAM_CRON_EXPRESSION) {
      const isoWeek = isoWeekFromDate(scheduledDate);
      const qual = runDreamModelQualifyingEval();
      await Promise.all(
        orgIds.map(async (orgId) => {
          if (env.DREAM_WORKFLOW) {
            await env.DREAM_WORKFLOW.create({
              id: `company--${orgId}--dream--${isoWeek}`,
              params: {
                orgId,
                isoWeek,
                proposerModel: qual.selectedCheapestQualifyingModel,
              },
            });
          } else if (env.PLATFORM_CONTROL) {
            await getPlatformControl(env, orgId).fetch(
              'https://ledger-desk.internal/learning/dream/run',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  orgId,
                  isoWeek,
                  proposerModel: qual.selectedCheapestQualifyingModel,
                }),
              },
            );
          }
        }),
      );
      return;
    }

    const { isFirstWorkingDay, targetCloseMonth } =
      evaluateFirstWorkingDay(isoDate);
    const batchSize = 5; // Step 35: bounded parallel fan-out so 20+ shops never serialize in Cron

    for (let start = 0; start < orgIds.length; start += batchSize) {
      const slice = orgIds.slice(start, start + batchSize);
      const queuedCloses: MessageSendRequest<unknown>[] = [];

      await Promise.all(
        slice.map(async (orgId) => {
          await getOrgProcessStore(env, orgId).fetch(
            'https://ledger-desk.internal/outbox/sweep',
            { method: 'POST' },
          );

          // Step 33: Daily scheduled retention sweep (preserves 6-year statutory append-only tables)
          await getAuthDoor(env).fetch(
            'https://ledger-desk.internal/internal/org/retention-purge',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ orgId, nowIso }),
            },
          );
          if (env.PLATFORM_CONTROL) {
            await getPlatformControl(env, orgId).fetch(
              'https://ledger-desk.internal/internal/retention-purge',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ orgId, nowIso }),
              },
            );
            // Step 41: Daily scheduled outreach batch drafter (draft-only in pending_approval;
            // NEVER sends automatically without explicit founder approval)
            await getPlatformControl(env, orgId).fetch(
              'https://ledger-desk.internal/channel/cron/draft',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  orgId,
                  isoDate,
                  channel: 'acca_partner_referrals',
                }),
              },
            );
            // Step 48: Daily scheduled GTM multi-segment outreach drafter (draft-only in
            // pending_approval for Segment B active_first; zero automatic sends)
            await getPlatformControl(env, orgId).fetch(
              'https://ledger-desk.internal/gtm/cron/daily-outreach',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  orgId,
                  isoDate,
                  segmentId: 'seg_pk_acca_practices',
                }),
              },
            );
          }
          await getOrgProcessStore(env, orgId).fetch(
            'https://ledger-desk.internal/internal/security/retention/run',
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ orgId, nowIso }),
            },
          );

          if (isFirstWorkingDay && env.EVENTS_QUEUE) {
            // Step 37: Server-side paid check on Cron kick-offs (unpaid/past_due orgs skipped)
            const cronPaidCheck = await enforceTenantPaidAccess({
              env,
              orgId,
              action: 'cron:start_close',
            });
            if (cronPaidCheck.allowed) {
              const wfId = `company:${orgId}:close:${targetCloseMonth}`;
              queuedCloses.push({
                body: {
                  orgId,
                  eventId: `cron:${wfId}`,
                  eventType: 'monthly_close.scheduled',
                  workflowInstanceId: wfId,
                },
              });
            }

            // Step 33: Monthly access review generation on first working day of the month
            const invRes = await getAuthDoor(env).fetch(
              'https://ledger-desk.internal/internal/org/access-inventory',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ orgId }),
              },
            );
            const invData = invRes.ok
              ? ((await invRes.json()) as {
                  members?: AccessReviewMemberItem[];
                  whatsappLinks?: AccessReviewWhatsappItem[];
                })
              : {};
            await getOrgProcessStore(env, orgId).fetch(
              'https://ledger-desk.internal/internal/security/access-reviews/generate',
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  orgId,
                  reviewMonth,
                  nowIso,
                  members: invData.members ?? [],
                  whatsappLinks: invData.whatsappLinks ?? [],
                  apiKeys: [],
                  connectors: [],
                }),
              },
            );
          }
        }),
      );

      if (queuedCloses.length > 0 && env.EVENTS_QUEUE) {
        await env.EVENTS_QUEUE.sendBatch(queuedCloses);
      }
    }

    // Step 47: Nightly deterministic sandbox reset (`0 4 * * *` -> `org_ledger_desk_sandbox` ONLY)
    await getOrgProcessStore(env, SANDBOX_TENANT_ORG_ID).fetch(
      'https://ledger-desk.internal/internal/sandbox/reset',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId: SANDBOX_TENANT_ORG_ID,
          triggeredBy: `cron:${SANDBOX_RESET_CRON_EXPRESSION}`,
        }),
      },
    );
  },
} satisfies ExportedHandler<Env>;
