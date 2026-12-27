/**
 * Step 25: Correlation ID generation, strict validation, response echoing,
 * and metadata-only structured logging (ZERO PII / ZERO record contents).
 */

import { sanitizeStructuredLogEntry } from '../privacy/index.js';

export const CORRELATION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Generates a fresh server-side correlation ID (`corr_<16 hex chars>`).
 */
export function generateCorrelationId(): string {
  return `corr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

/**
 * Validates an optional incoming `x-correlation-id` header or string.
 * Accepts ONLY strings strictly matching `^[a-zA-Z0-9_-]{8,64}$` for trace joining;
 * never trusted for auth or tenant identity. Malformed/missing values get a fresh `corr_<id>`.
 */
export function resolveCorrelationId(
  source?: Request | Headers | string | null,
): string {
  let raw: string | null | undefined;
  if (typeof source === 'string') {
    raw = source;
  } else if (source && typeof source === 'object') {
    if ('headers' in source && source.headers instanceof Headers) {
      raw = source.headers.get('x-correlation-id');
    } else if ('get' in source && typeof source.get === 'function') {
      raw = source.get('x-correlation-id');
    }
  }
  const trimmed = raw?.trim();
  if (trimmed && CORRELATION_ID_REGEX.test(trimmed)) {
    return trimmed;
  }
  return generateCorrelationId();
}

/**
 * Clones a Response and attaches the `x-correlation-id` header.
 */
export function withCorrelationHeader(
  response: Response,
  correlationId: string,
): Response {
  const headers = new Headers(response.headers);
  headers.set('x-correlation-id', correlationId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export interface StructuredMetadataLog {
  readonly correlationId: string;
  readonly orgId: string;
  readonly component: 'http' | 'worker' | 'workflow' | 'mcp' | 'queue' | 'whatsapp';
  readonly action: string;
  readonly outcome: string;
  readonly jobId?: string;
  readonly durationMs?: number;
}

/**
 * Emits a single-line JSON structured log carrying ONLY safe operational metadata.
 * Never accepts or logs receipt text, supplier names, phone numbers, or customer amounts.
 */
export function logStructuredMetadata(entry: StructuredMetadataLog): void {
  const safePayload = sanitizeStructuredLogEntry({
    ts: new Date().toISOString(),
    correlationId: entry.correlationId,
    orgId: entry.orgId,
    component: entry.component,
    action: entry.action,
    outcome: entry.outcome,
    ...(entry.jobId ? { jobId: entry.jobId } : {}),
    ...(entry.durationMs !== undefined ? { durationMs: entry.durationMs } : {}),
  });
  console.log(JSON.stringify(safePayload));
}
