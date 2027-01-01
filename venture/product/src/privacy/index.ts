/**
 * Step 31: Central Privacy Filter Module (`venture/product/src/privacy/index.ts`).
 *
 * The ONLY module in `venture/product/src/` that calls the OpenAI Privacy Filter service
 * (Cloudflare Container `standard-1` in production/staging, local HTTP service in `$0.00` dev,
 * or injected recorded/test client in Vitest).
 *
 * Guarantees:
 * - Exposes `detect`, `mask`, `maskAndRestore` (`maskWithPlaceholders` + `restorePlaceholders`),
 *   and `enforceFlowPrivacy`.
 * - Applies each flow's founder-locked action, operating point, and fixed-format rules from
 *   `venture/product/docs/personal-data-flows.md` (`FLOW_POLICIES`).
 * - Fails CLOSED whenever the filter container is stopped, times out, returns non-200, or
 *   returns invalid JSON — NEVER forwards unfiltered text.
 * - Placeholder mappings carry `orgId` + `conversationId` + 14-day `expiresAt` TTL and live
 *   in Neon under Forced RLS (`010_step31_privacy_placeholders.sql`).
 */

import {
  FLOW_POLICIES,
  PLACEHOLDER_RETENTION_MS,
} from './policies.js';
import {
  detectFixedFormatSpans,
  mergeModelAndRuleSpans,
  normalizeAllCapsForDetection,
} from './rules.js';
import {
  FilterDetectResponseSchema,
  type DetectedSpan,
  type FailClosedAction,
  type FilterDetectResponse,
  type FlowAction,
  type FlowId,
  type OperatingPoint,
  type PrivacyFilterClient,
  type PrivacyLabel,
  type PrivacyPlaceholderRecord,
  type PrivacyPlaceholderStore,
} from './types.js';

export * from './types.js';
export * from './policies.js';
export * from './rules.js';
export * from './placeholder-store.js';

export class PrivacyFilterUnavailableError extends Error {
  readonly code = 'PRIVACY_FILTER_UNAVAILABLE' as const;
  readonly causeDetail: string;

  constructor(causeDetail: string) {
    super(`Privacy filter unavailable (fail-closed): ${causeDetail}`);
    this.name = 'PrivacyFilterUnavailableError';
    this.causeDetail = causeDetail;
  }
}

/**
 * HTTP client for the OpenAI Privacy Filter service (`venture/product/privacy-filter/`).
 * Fails closed on timeout, connection refused, non-200 status, or Zod schema mismatch.
 */
export function createHttpPrivacyFilterClient(options: {
  readonly baseUrl: string;
  readonly timeoutMs?: number | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
}): PrivacyFilterClient {
  const cleanBase = options.baseUrl.replace(/\/$/, '');
  const timeoutMs = options.timeoutMs ?? 8_000;
  const fetchFn = options.fetchImpl ?? fetch;

  return {
    async detect({ text, operatingPoint, minScore }) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchFn(`${cleanBase}/detect`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            text,
            operatingPoint,
            ...(minScore !== undefined ? { minScore } : {}),
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new PrivacyFilterUnavailableError(
            `HTTP ${res.status} from privacy filter service`,
          );
        }
        const json: unknown = await res.json();
        const parsed = FilterDetectResponseSchema.safeParse(json);
        if (!parsed.success) {
          throw new PrivacyFilterUnavailableError(
            'Privacy filter returned malformed response schema',
          );
        }
        return parsed.data;
      } catch (err) {
        if (err instanceof PrivacyFilterUnavailableError) throw err;
        throw new PrivacyFilterUnavailableError(
          err instanceof Error ? err.message : 'Network failure',
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * Client that simulates a stopped/unreachable container — proves fail-closed behavior in tests.
 */
export function createUnavailablePrivacyFilterClient(
  reason = 'ECONNREFUSED: privacy filter container stopped',
): PrivacyFilterClient {
  return {
    async detect() {
      throw new PrivacyFilterUnavailableError(reason);
    },
  };
}

/**
 * Core detection entrypoint: calls the filter service and (when enabled) merges
 * deterministic fixed-format rules for CNICs, PK mobiles, PK IBANs, accounts, and emails.
 */
export async function detect(params: {
  readonly text: string;
  readonly client: PrivacyFilterClient;
  readonly operatingPoint?: OperatingPoint | undefined;
  readonly useFixedFormatRules?: boolean | undefined;
  readonly minScore?: number | undefined;
}): Promise<{
  readonly spans: readonly DetectedSpan[];
  readonly modelResponse: FilterDetectResponse;
}> {
  const operatingPoint = params.operatingPoint ?? 'balanced';
  // REM-03: length-preserving ALL-CAPS bank-line Title-Case normalization before model NER
  const normalizedText = normalizeAllCapsForDetection(params.text);
  const rawModelResponse = await params.client.detect({
    text: normalizedText,
    operatingPoint,
    minScore: params.minScore,
  });

  // Remap detected span text strictly from original input so offsets & original casing stay exact
  const remappedModelSpans: DetectedSpan[] = rawModelResponse.spans.map((s) => ({
    ...s,
    text: params.text.slice(s.start, s.end),
  }));
  const modelResponse: FilterDetectResponse = {
    ...rawModelResponse,
    spans: remappedModelSpans,
  };

  if (params.useFixedFormatRules === false) {
    return { spans: modelResponse.spans, modelResponse };
  }

  const ruleSpans = detectFixedFormatSpans(params.text);
  const merged = mergeModelAndRuleSpans(modelResponse.spans, ruleSpans);
  return { spans: merged, modelResponse };
}

function formatCategoryMask(label: PrivacyLabel): string {
  return `[${label.toUpperCase()}]`;
}

/**
 * Replaces detected personal spans with category labels such as `[PRIVATE_PERSON]`.
 */
export function applyMaskToText(
  text: string,
  spans: readonly DetectedSpan[],
): string {
  if (spans.length === 0) return text;
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  let out = '';
  let cursor = 0;
  for (const span of sorted) {
    if (span.start < cursor) continue;
    out += text.slice(cursor, span.start);
    out += formatCategoryMask(span.label);
    cursor = span.end;
  }
  out += text.slice(cursor);
  return out;
}

export async function mask(params: {
  readonly text: string;
  readonly client: PrivacyFilterClient;
  readonly operatingPoint?: OperatingPoint | undefined;
  readonly useFixedFormatRules?: boolean | undefined;
}): Promise<{
  readonly maskedText: string;
  readonly spans: readonly DetectedSpan[];
}> {
  const { spans } = await detect({
    text: params.text,
    client: params.client,
    operatingPoint: params.operatingPoint,
    useFixedFormatRules: params.useFixedFormatRules,
  });
  return {
    maskedText: applyMaskToText(params.text, spans),
    spans,
  };
}

/**
 * Mask-and-restore helper:
 * 1. Replaces each unique `(label, originalValue)` span with a numbered placeholder
 *    such as `[PRIVATE_PERSON_1]`, `[ACCOUNT_NUMBER_1]`.
 * 2. Persists the tenant-scoped mapping in `store` with our founder-locked 14-day TTL.
 * 3. Returns a `restore(outputText)` function that puts real values back strictly in server code
 *    from our own tenant-scoped store — NEVER relying on the model.
 */
export async function maskAndRestore(params: {
  readonly orgId: string;
  readonly conversationId: string;
  readonly flowId: FlowId;
  readonly text: string;
  readonly client: PrivacyFilterClient;
  readonly store: PrivacyPlaceholderStore;
  readonly operatingPoint?: OperatingPoint | undefined;
  readonly useFixedFormatRules?: boolean | undefined;
  readonly nowMs?: number | undefined;
}): Promise<{
  readonly maskedText: string;
  readonly spans: readonly DetectedSpan[];
  readonly mappings: readonly PrivacyPlaceholderRecord[];
  readonly restore: (modelOutputText: string) => Promise<string>;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + PLACEHOLDER_RETENTION_MS).toISOString();

  const { spans } = await detect({
    text: params.text,
    client: params.client,
    operatingPoint: params.operatingPoint,
    useFixedFormatRules: params.useFixedFormatRules,
  });

  const existing = await params.store.listMappings(
    params.orgId,
    params.conversationId,
    createdAt,
  );
  const valueToPlaceholder = new Map<string, string>();
  const labelCounts = new Map<PrivacyLabel, number>();
  for (const m of existing) {
    valueToPlaceholder.set(`${m.label}::${m.originalValue}`, m.placeholder);
    labelCounts.set(m.label, (labelCounts.get(m.label) ?? 0) + 1);
  }

  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const newMappings: PrivacyPlaceholderRecord[] = [];
  let maskedText = '';
  let cursor = 0;

  for (const span of sorted) {
    if (span.start < cursor) continue;
    maskedText += params.text.slice(cursor, span.start);

    const lookupKey = `${span.label}::${span.text}`;
    let placeholder = valueToPlaceholder.get(lookupKey);
    if (!placeholder) {
      const nextNum = (labelCounts.get(span.label) ?? 0) + 1;
      labelCounts.set(span.label, nextNum);
      placeholder = `[${span.label.toUpperCase()}_${nextNum}]`;
      valueToPlaceholder.set(lookupKey, placeholder);
      newMappings.push({
        mappingId: `pmap_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        orgId: params.orgId,
        conversationId: params.conversationId,
        flowId: params.flowId,
        placeholder,
        label: span.label,
        originalValue: span.text,
        createdAt,
        expiresAt,
      });
    }

    maskedText += placeholder;
    cursor = span.end;
  }
  maskedText += params.text.slice(cursor);

  if (newMappings.length > 0) {
    await params.store.saveMappings(params.orgId, newMappings);
  }

  const restore = async (modelOutputText: string): Promise<string> => {
    return restorePlaceholdersFromStore({
      orgId: params.orgId,
      conversationId: params.conversationId,
      text: modelOutputText,
      store: params.store,
      nowIso: new Date(nowMs).toISOString(),
    });
  };

  return {
    maskedText,
    spans,
    mappings: newMappings,
    restore,
  };
}

export async function restorePlaceholdersFromStore(params: {
  readonly orgId: string;
  readonly conversationId: string;
  readonly text: string;
  readonly store: PrivacyPlaceholderStore;
  readonly nowIso?: string | undefined;
}): Promise<string> {
  const mappings = await params.store.listMappings(
    params.orgId,
    params.conversationId,
    params.nowIso,
  );
  let restored = params.text;
  for (const m of mappings) {
    if (restored.includes(m.placeholder)) {
      restored = restored.split(m.placeholder).join(m.originalValue);
    }
  }
  return restored;
}

export type EnforceFlowPrivacyResult =
  | {
      readonly allowed: true;
      readonly flowId: FlowId;
      readonly action: FlowAction;
      readonly text: string;
      readonly masked: boolean;
      readonly spans: readonly DetectedSpan[];
      readonly mappings: readonly PrivacyPlaceholderRecord[];
      readonly restore?: ((modelOutputText: string) => Promise<string>) | undefined;
    }
  | {
      readonly allowed: false;
      readonly flowId: FlowId;
      readonly action: FlowAction;
      readonly code: 'PRIVACY_FLOW_REFUSED' | 'PRIVACY_FILTER_UNAVAILABLE';
      readonly failClosedAction: FailClosedAction;
      readonly filterUnavailable: boolean;
      readonly reason: string;
      readonly spansDetected: number;
    };

/**
 * Enforces the founder-locked policy in `FLOW_POLICIES[flowId]`:
 * - `pass`: passes text through (for system-of-record intake into Neon DSoR + R2).
 * - `mask`: detects + masks spans with `[LABEL]`; fails closed if filter is down.
 * - `mask_and_restore`: detects + replaces spans with numbered placeholders stored under
 *   Forced RLS (14-day TTL) + returns `restore()`; fails closed if filter is down.
 * - `refuse`: refuses outright for `FLOW-02` (non-public Workers AI) or whenever any personal
 *   span is detected (`FLOW-07` webhooks/queues, `FLOW-12` evals); fails closed if filter is down.
 */
export async function enforceFlowPrivacy(params: {
  readonly flowId: FlowId;
  readonly orgId: string;
  readonly conversationId: string;
  readonly text: string;
  readonly client: PrivacyFilterClient;
  readonly store?: PrivacyPlaceholderStore | undefined;
  readonly isPublicSyntheticOnly?: boolean | undefined;
  readonly nowMs?: number | undefined;
}): Promise<EnforceFlowPrivacyResult> {
  const policy = FLOW_POLICIES[params.flowId];

  if (policy.action === 'pass') {
    return {
      allowed: true,
      flowId: params.flowId,
      action: 'pass',
      text: params.text,
      masked: false,
      spans: [],
      mappings: [],
    };
  }

  // FLOW-02 (Workers AI open-weight) is unconditionally refused for non-public customer text
  if (params.flowId === 'FLOW-02' && !params.isPublicSyntheticOnly) {
    return {
      allowed: false,
      flowId: params.flowId,
      action: 'refuse',
      code: 'PRIVACY_FLOW_REFUSED',
      failClosedAction: policy.failClosedAction,
      filterUnavailable: false,
      reason:
        'FLOW-02 refused: Workers AI open-weight models are restricted strictly to public/synthetic evals. Route to Paid Tier (FLOW-01 masked) or hold in Suspense.',
      spansDetected: 0,
    };
  }

  try {
    if (policy.action === 'refuse') {
      const { spans } = await detect({
        text: params.text,
        client: params.client,
        operatingPoint: policy.operatingPoint,
        useFixedFormatRules: policy.useFixedFormatRules,
      });
      if (spans.length > 0) {
        return {
          allowed: false,
          flowId: params.flowId,
          action: 'refuse',
          code: 'PRIVACY_FLOW_REFUSED',
          failClosedAction: policy.failClosedAction,
          filterUnavailable: false,
          reason: `${params.flowId} refused: detected ${spans.length} personal-data span(s) on a metadata-only / synthetic-only flow.`,
          spansDetected: spans.length,
        };
      }
      return {
        allowed: true,
        flowId: params.flowId,
        action: 'refuse',
        text: params.text,
        masked: false,
        spans: [],
        mappings: [],
      };
    }

    if (policy.action === 'mask') {
      const res = await mask({
        text: params.text,
        client: params.client,
        operatingPoint: policy.operatingPoint,
        useFixedFormatRules: policy.useFixedFormatRules,
      });
      return {
        allowed: true,
        flowId: params.flowId,
        action: 'mask',
        text: res.maskedText,
        masked: res.spans.length > 0,
        spans: res.spans,
        mappings: [],
      };
    }

    // `mask_and_restore`
    if (!params.store) {
      return {
        allowed: false,
        flowId: params.flowId,
        action: policy.action,
        code: 'PRIVACY_FILTER_UNAVAILABLE',
        failClosedAction: policy.failClosedAction,
        filterUnavailable: true,
        reason: `Fail-closed (${policy.failClosedAction}): placeholder mapping store is required for ${params.flowId}.`,
        spansDetected: 0,
      };
    }
    const res = await maskAndRestore({
      orgId: params.orgId,
      conversationId: params.conversationId,
      flowId: params.flowId,
      text: params.text,
      client: params.client,
      store: params.store,
      operatingPoint: policy.operatingPoint,
      useFixedFormatRules: policy.useFixedFormatRules,
      nowMs: params.nowMs,
    });
    return {
      allowed: true,
      flowId: params.flowId,
      action: 'mask_and_restore',
      text: res.maskedText,
      masked: res.spans.length > 0,
      spans: res.spans,
      mappings: res.mappings,
      restore: res.restore,
    };
  } catch (err) {
    const detail =
      err instanceof Error ? err.message : 'Privacy filter unreachable';
    return {
      allowed: false,
      flowId: params.flowId,
      action: policy.action,
      code: 'PRIVACY_FILTER_UNAVAILABLE',
      failClosedAction: policy.failClosedAction,
      filterUnavailable: true,
      reason: `Fail-closed (${policy.failClosedAction}) on ${params.flowId}: ${detail}. Never sending unfiltered text.`,
      spansDetected: 0,
    };
  }
}

/**
 * FLOW-05 hard guard for structured operational logs & OpenTelemetry traces:
 * strips any unexpected free-text keys and applies fixed-format scrubbing to
 * short operational strings so canaries NEVER leak into stdout/Tail logs.
 */
const SAFE_LOG_KEYS = new Set([
  'ts',
  'correlationId',
  'orgId',
  'component',
  'action',
  'outcome',
  'jobId',
  'durationMs',
  'flowId',
  'privacyAction',
  'spansMasked',
]);

export function sanitizeStructuredLogEntry(
  raw: Record<string, unknown>,
): Record<string, string | number | boolean> {
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!SAFE_LOG_KEYS.has(key)) continue;
    if (typeof val === 'number' || typeof val === 'boolean') {
      safe[key] = val;
    } else if (typeof val === 'string') {
      const spans = detectFixedFormatSpans(val);
      safe[key] = spans.length > 0 ? applyMaskToText(val, spans) : val;
    }
  }
  return safe;
}
