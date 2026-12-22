import {
  ApprovalRespondRequestSchema,
  AskRequestSchema,
  type Env,
} from './contracts.js';
import { verifyApprovalToken } from './approvals/signed-links.js';
import {
  KSOR_ADMITTED_RULES,
  KSOR_BUILD_ID,
  KSOR_DRAFTS_ADMITTED,
} from './ksor/admitted-rules.js';
import { PiLedgerWorker } from './pi-worker.js';
import { SdkLedgerWorker } from './sdk-worker.js';

export { PiLedgerWorker, SdkLedgerWorker };

const DEFAULT_DEV_APPROVAL_SECRET =
  'ledger-desk-step18-local-dev-approval-signing-secret-do-not-use-in-prod';

function extractVerifiedHeaders(request: Request): {
  userId: string;
  orgId: string;
  role: string;
} | null {
  const userId = request.headers.get('x-test-auth-user')?.trim();
  const orgId = request.headers.get('x-test-auth-org')?.trim();
  const role = request.headers.get('x-test-auth-role')?.trim();
  if (!userId || !orgId || !role) return null;
  return { userId, orgId, role };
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
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Step 16 comparison endpoints (preserved)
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

      const secret =
        env.APPROVAL_SIGNING_SECRET?.trim() || DEFAULT_DEV_APPROVAL_SECRET;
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

    return new Response('Not Found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
