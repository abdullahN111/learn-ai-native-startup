import { AskRequestSchema, type Env } from './contracts.js';
import { PiLedgerWorker } from './pi-worker.js';
import { SdkLedgerWorker } from './sdk-worker.js';

export { PiLedgerWorker, SdkLedgerWorker };

async function routeToDurableObject(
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

    if (url.pathname === '/pi/ask') {
      return routeToDurableObject(env.PI_WORKER, request);
    }
    if (url.pathname === '/sdk/ask') {
      return routeToDurableObject(env.SDK_WORKER, request);
    }

    return new Response('Not Found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
