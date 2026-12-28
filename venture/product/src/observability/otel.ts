/**
 * Step 35: OpenTelemetry (OTLP/JSON + W3C Trace Context) Tracing & Correlation-ID
 * Propagation across Worker, Durable Objects, Workflows, MCP, and AI Gateway.
 *
 * Security & Privacy Rail:
 * - Every span attribute passes through explicit forbidden-key stripping +
 *   `sanitizeStructuredLogEntry()` so ZERO customer content, PII, amounts, or
 *   secrets ever enter traces or logs.
 * - `traceId` (32 lowercase hex) is deterministically derived from `correlationId`
 *   when no incoming W3C `traceparent` is supplied, joining every layer into ONE
 *   OpenTelemetry trace automatically.
 */

import { sanitizeStructuredLogEntry } from '../privacy/index.js';
import {
  resolveCorrelationId,
  withCorrelationHeader,
} from '../usage/correlation.js';

export type OtelComponent =
  | 'http'
  | 'worker'
  | 'durable_object'
  | 'workflow'
  | 'mcp'
  | 'ai_gateway'
  | 'queue'
  | 'dsor';

export interface ParsedTraceparent {
  readonly version: '00';
  readonly traceId: string;
  readonly spanId: string;
  readonly traceFlags: string;
}

export interface OtelAttributeValue {
  readonly stringValue?: string;
  readonly intValue?: string;
  readonly doubleValue?: number;
  readonly boolValue?: boolean;
}

export interface OtelKeyValue {
  readonly key: string;
  readonly value: OtelAttributeValue;
}

export interface OtelSpan {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  readonly kind: 1 | 2 | 3; // 1=INTERNAL, 2=SERVER, 3=CLIENT
  readonly startTimeUnixNano: string;
  readonly endTimeUnixNano: string;
  readonly attributes: readonly OtelKeyValue[];
  readonly status: {
    readonly code: 1 | 2; // 1=OK, 2=ERROR
    readonly message?: string;
  };
}

export interface OtelExportPayload {
  readonly resourceSpans: readonly [
    {
      readonly resource: {
        readonly attributes: readonly OtelKeyValue[];
      };
      readonly scopeSpans: readonly [
        {
          readonly scope: {
            readonly name: string;
            readonly version: string;
          };
          readonly spans: readonly OtelSpan[];
        },
      ];
    },
  ];
}

const TRACEPARENT_REGEX =
  /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;

const FORBIDDEN_ATTRIBUTE_KEY_REGEX =
  /(?:prompt|completion|receipt|supplier|counterparty|phone|mobile|email|cnic|iban|account|amount|pkr|note|memo|body|message|text|content|authorization|cookie|token|secret|password|key|address|name|answer)/i;

const ALLOWED_SAFE_KEY_EXCEPTIONS = new Set<string>([
  'service.name',
  'ledger_desk.correlation_id',
  'ledger_desk.org_id',
  'ledger_desk.component',
  'ledger_desk.action',
  'ledger_desk.job_id',
  'http.status_code',
  'safeHttpStatus',
]);

/**
 * Deterministic 128-bit (32 hex char) OTel `traceId` derived synchronously from `correlationId`
 * (using two 64-bit FNV-1a lanes so Workers/Node sync paths need zero async crypto awaits).
 */
export function deriveTraceIdFromCorrelationId(correlationId: string): string {
  const safe = resolveCorrelationId(correlationId);
  const fnv64 = (input: string, seed: bigint): string => {
    let hash = seed;
    const prime = 0x100000001b3n;
    const mask = 0xffffffffffffffffn;
    for (let i = 0; i < input.length; i++) {
      hash ^= BigInt(input.charCodeAt(i));
      hash = (hash * prime) & mask;
    }
    return hash.toString(16).padStart(16, '0');
  };
  const hi = fnv64(`ld:hi:${safe}`, 0xcbf29ce484222325n);
  const lo = fnv64(`ld:lo:${safe}`, 0x84222325cbf29ce4n);
  const combined = `${hi}${lo}`;
  // W3C Trace Context forbids all-zero traceId
  return combined === '0'.repeat(32)
    ? '1'.padStart(32, '0')
    : combined;
}

export function generateSpanId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hex === '0'.repeat(16) ? '0000000000000001' : hex;
}

export function formatTraceparent(
  traceId: string,
  spanId: string,
  sampled = true,
): string {
  return `00-${traceId.toLowerCase()}-${spanId.toLowerCase()}-${sampled ? '01' : '00'}`;
}

export function parseTraceparent(
  header: string | null | undefined,
): ParsedTraceparent | null {
  if (!header) return null;
  const match = header.trim().match(TRACEPARENT_REGEX);
  if (!match) return null;
  const traceId = match[1]!.toLowerCase();
  const spanId = match[2]!.toLowerCase();
  const traceFlags = match[3]!.toLowerCase();
  if (traceId === '0'.repeat(32) || spanId === '0'.repeat(16)) {
    return null;
  }
  return { version: '00', traceId, spanId, traceFlags };
}

export interface TraceContext {
  readonly correlationId: string;
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly traceparent: string;
}

/**
 * Resolves a joined trace context from an incoming Request/Headers or correlationId.
 * Always aligns `traceId` with `correlationId` unless a valid incoming `traceparent`
 * was provided without an explicit correlation override.
 */
export function resolveTraceContext(
  source?: Request | Headers | string | null,
): TraceContext {
  const correlationId = resolveCorrelationId(source);
  let incomingTraceparent: string | null = null;
  if (source && typeof source === 'object') {
    if ('headers' in source && source.headers instanceof Headers) {
      incomingTraceparent = source.headers.get('traceparent');
    } else if ('get' in source && typeof source.get === 'function') {
      incomingTraceparent = source.get('traceparent');
    }
  }
  const parsed = parseTraceparent(incomingTraceparent);
  const derivedTraceId = deriveTraceIdFromCorrelationId(correlationId);
  const traceId =
    parsed && !incomingExplicitCorrelationMismatch(source, parsed.traceId, derivedTraceId)
      ? parsed.traceId
      : derivedTraceId;
  const spanId = generateSpanId();
  return {
    correlationId,
    traceId,
    spanId,
    ...(parsed ? { parentSpanId: parsed.spanId } : {}),
    traceparent: formatTraceparent(traceId, spanId, true),
  };
}

function incomingExplicitCorrelationMismatch(
  source: Request | Headers | string | null | undefined,
  parsedTraceId: string,
  derivedTraceId: string,
): boolean {
  if (!source || typeof source === 'string') return false;
  const rawCorr =
    'headers' in source && source.headers instanceof Headers
      ? source.headers.get('x-correlation-id')
      : 'get' in source && typeof source.get === 'function'
        ? source.get('x-correlation-id')
        : null;
  return Boolean(rawCorr?.trim()) && parsedTraceId !== derivedTraceId;
}

/**
 * Attaches both `x-correlation-id` and W3C `traceparent` to any HTTP Response.
 */
export function withTraceHeaders(
  response: Response,
  correlationId: string,
  traceContext?: TraceContext,
): Response {
  const base = withCorrelationHeader(response, correlationId);
  const ctx =
    traceContext ??
    resolveTraceContext(correlationId);
  const headers = new Headers(base.headers);
  headers.set('traceparent', ctx.traceparent);
  return new Response(base.body, {
    status: base.status,
    statusText: base.statusText,
    headers,
  });
}

function toSafeOtelAttribute(
  key: string,
  rawVal: unknown,
): OtelKeyValue | null {
  if (
    !ALLOWED_SAFE_KEY_EXCEPTIONS.has(key) &&
    FORBIDDEN_ATTRIBUTE_KEY_REGEX.test(key)
  ) {
    return null;
  }
  if (typeof rawVal === 'boolean') {
    return { key, value: { boolValue: rawVal } };
  }
  if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
    return Number.isInteger(rawVal)
      ? { key, value: { intValue: String(rawVal) } }
      : { key, value: { doubleValue: rawVal } };
  }
  if (typeof rawVal === 'string') {
    const sanitized = sanitizeStructuredLogEntry({ v: rawVal }).v;
    return {
      key,
      value: { stringValue: String(sanitized).slice(0, 128) },
    };
  }
  return null;
}

export interface CreateOtelSpanInput {
  readonly name: string;
  readonly component: OtelComponent;
  readonly action: string;
  readonly correlationId: string;
  readonly traceId?: string;
  readonly parentSpanId?: string;
  readonly orgId?: string;
  readonly jobId?: string;
  readonly startMs?: number;
  readonly durationMs?: number;
  readonly kind?: 1 | 2 | 3;
  readonly status?: 'ok' | 'error';
  readonly errorCode?: string;
  readonly attributes?: Record<string, unknown>;
}

/**
 * Creates a single OTLP/JSON span with hard zero-PII attribute scrubbing.
 */
export function createOtelSpan(input: CreateOtelSpanInput): OtelSpan {
  const correlationId = resolveCorrelationId(input.correlationId);
  const traceId = input.traceId ?? deriveTraceIdFromCorrelationId(correlationId);
  const spanId = generateSpanId();
  const startMs = input.startMs ?? Date.now();
  const durationMs = Math.max(0, input.durationMs ?? 0);
  const endMs = startMs + durationMs;

  const attrs: OtelKeyValue[] = [
    { key: 'ledger_desk.correlation_id', value: { stringValue: correlationId } },
    { key: 'ledger_desk.component', value: { stringValue: input.component } },
    { key: 'ledger_desk.action', value: { stringValue: input.action.slice(0, 128) } },
  ];
  if (input.orgId) {
    attrs.push({
      key: 'ledger_desk.org_id',
      value: { stringValue: input.orgId.slice(0, 64) },
    });
  }
  if (input.jobId) {
    attrs.push({
      key: 'ledger_desk.job_id',
      value: { stringValue: input.jobId.slice(0, 128) },
    });
  }
  if (input.attributes) {
    for (const [k, v] of Object.entries(input.attributes)) {
      const safeAttr = toSafeOtelAttribute(k, v);
      if (safeAttr) attrs.push(safeAttr);
    }
  }

  return {
    traceId,
    spanId,
    ...(input.parentSpanId ? { parentSpanId: input.parentSpanId } : {}),
    name: input.name.slice(0, 128),
    kind: input.kind ?? (input.component === 'http' || input.component === 'mcp' ? 2 : input.component === 'ai_gateway' ? 3 : 1),
    startTimeUnixNano: (BigInt(Math.trunc(startMs)) * 1_000_000n).toString(),
    endTimeUnixNano: (BigInt(Math.trunc(endMs)) * 1_000_000n).toString(),
    attributes: attrs,
    status:
      input.status === 'error'
        ? {
            code: 2,
            ...(input.errorCode ? { message: input.errorCode.slice(0, 64) } : {}),
          }
        : { code: 1 },
  };
}

/**
 * Wraps spans into a standard OpenTelemetry OTLP/JSON v1 `ExportTraceServiceRequest`
 * readable by any OTel collector (Grafana Tempo, Honeycomb, Datadog, Jaeger, Cloudflare OTel).
 */
export function buildOtelExportPayload(
  spans: readonly OtelSpan[],
  serviceName = 'ledger-desk-worker',
  serviceVersion = '0.1.0',
): OtelExportPayload {
  return {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: serviceName } },
            { key: 'service.version', value: { stringValue: serviceVersion } },
          ],
        },
        scopeSpans: [
          {
            scope: {
              name: 'ledger-desk.observability',
              version: '1.0.0',
            },
            spans,
          },
        ],
      },
    ],
  };
}

/**
 * Emits a single sanitized OpenTelemetry span log line joined by `correlationId` & `traceId`.
 * Never logs customer text, receipt strings, amounts, or secrets.
 */
export function emitOtelSpanLog(input: CreateOtelSpanInput): OtelSpan {
  const span = createOtelSpan(input);
  const safeLog = sanitizeStructuredLogEntry({
    type: 'otel_span',
    ts: new Date().toISOString(),
    traceId: span.traceId,
    spanId: span.spanId,
    ...(span.parentSpanId ? { parentSpanId: span.parentSpanId } : {}),
    correlationId: resolveCorrelationId(input.correlationId),
    component: input.component,
    name: span.name,
    action: input.action,
    ...(input.orgId ? { orgId: input.orgId } : {}),
    ...(input.jobId ? { jobId: input.jobId } : {}),
    durationMs: Math.max(0, input.durationMs ?? 0),
    status: input.status ?? 'ok',
  });
  console.log(JSON.stringify(safeLog));
  return span;
}

/**
 * Builds standard trace + privacy headers for any Cloudflare AI Gateway request.
 */
export function buildAiGatewayTraceHeaders(params: {
  readonly correlationId: string;
  readonly orgId?: string | undefined;
  readonly dataClass?: 'public' | 'customer-financial' | 'personal' | undefined;
}): Record<string, string> {
  const ctx = resolveTraceContext(params.correlationId);
  const headers: Record<string, string> = {
    'x-correlation-id': ctx.correlationId,
    traceparent: ctx.traceparent,
    'cf-aig-metadata': JSON.stringify({
      ...(params.orgId ? { orgId: params.orgId } : {}),
      correlationId: ctx.correlationId,
      traceId: ctx.traceId,
    }),
  };
  const effectiveDataClass = params.dataClass ?? 'customer-financial';
  if (effectiveDataClass !== 'public') {
    headers['cf-aig-skip-cache'] = 'true';
    headers['cf-aig-collect-log-payload'] = 'false';
  }
  return headers;
}
