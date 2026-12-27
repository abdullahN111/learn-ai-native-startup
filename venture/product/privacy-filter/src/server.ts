import http from 'node:http';
import {
  DEFAULT_CACHE_DIR,
  DEFAULT_DTYPE,
  DEFAULT_MODEL_ID,
  PrivacyFilterDetector,
} from './detector.js';
import { DetectRequestSchema, DetectResponseSchema } from './schema.js';

const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';
const MAX_BODY_BYTES = 256 * 1024; // 256 KB per detection request

const detector = new PrivacyFilterDetector({
  modelId: DEFAULT_MODEL_ID,
  dtype: DEFAULT_DTYPE,
  cacheDir: DEFAULT_CACHE_DIR,
  offlineOnly: process.env.PRIVACY_FILTER_OFFLINE === 'true',
});

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    const mem = process.memoryUsage();
    sendJson(res, 200, {
      status: detector.loaded ? 'ready' : 'warming',
      modelId: detector.modelId,
      dtype: detector.dtype,
      loaded: detector.loaded,
      coldStartMs: detector.coldStartMs,
      rssMiB: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
      heapUsedMiB: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/detect') {
    let rawBody: string;
    try {
      rawBody = await readBody(req);
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Request body exceeds 256 KB limit.' });
        return;
      }
      sendJson(res, 400, { error: 'Failed to read request body.' });
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON request body.' });
      return;
    }

    const parsedReq = DetectRequestSchema.safeParse(parsedJson);
    if (!parsedReq.success) {
      sendJson(res, 400, {
        error: 'Validation failed for DetectRequest.',
        issues: parsedReq.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }

    try {
      const result = await detector.detect({
        text: parsedReq.data.text,
        operatingPoint: parsedReq.data.operatingPoint,
        minScore: parsedReq.data.minScore,
      });
      // Validate response contract strictly with Zod before returning
      const validated = DetectResponseSchema.parse(result);
      sendJson(res, 200, validated);
    } catch (err) {
      // Never log raw customer text on error
      console.error(
        JSON.stringify({
          ts: new Date().toISOString(),
          component: 'privacy-filter',
          action: 'detect',
          outcome: 'error',
          message: err instanceof Error ? err.message : 'Unknown error',
        }),
      );
      sendJson(res, 503, { error: 'Privacy filter inference failed.' });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found. Use GET /health or POST /detect.' });
});

async function main(): Promise<void> {
  // Eagerly load weights on boot so cold-start timing is measurable and first /detect is fast
  await detector.ensureLoaded();
  const mem = process.memoryUsage();
  server.listen(PORT, HOST, () => {
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        component: 'privacy-filter',
        action: 'listen',
        host: HOST,
        port: PORT,
        modelId: detector.modelId,
        dtype: detector.dtype,
        coldStartMs: detector.coldStartMs,
        rssMiB: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
      }),
    );
  });
}

void main().catch((err) => {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      component: 'privacy-filter',
      action: 'boot_failed',
      message: err instanceof Error ? err.message : String(err),
    }),
  );
  process.exit(1);
});
