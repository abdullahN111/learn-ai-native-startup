/**
 * Step 29: AI Gateway Model Registry & Policy-Safe Model Router (`src/router/index.ts`).
 *
 * Enforces `venture/product/docs/platform-policy.md` §2 strictly in code:
 * - Every model call targets Cloudflare AI Gateway (`https://gateway.ai.cloudflare.com/v1/...`).
 * - Routes by `(activity, dataClass, placeholderRedacted)` and checks token limits + availability.
 * - `personal` data is strictly blocked from Workers AI open-weight & Free-Tier models EVEN ON FALLBACK.
 * - `customer-financial` allows Workers AI open-weight models ONLY when `placeholderRedacted === true`.
 * - Fail closed: if no allowed model is available, refuses with `POLICY_FALLBACK_DENIED` (HTTP 503).
 */

import { USD_TO_PKR } from '../usage/types.js';
import { buildAiGatewayTraceHeaders } from '../observability/otel.js';
import type {
  DataClass,
  FallbackAttempt,
  ModelActivity,
  RoutingDecision,
} from '../platform/types.js';

export type ModelProviderKind =
  | 'google-ai-studio'
  | 'anthropic'
  | 'workers-ai'
  | 'google-free';

export interface RegisteredModel {
  readonly modelId: string;
  readonly provider: ModelProviderKind;
  readonly inputUsdPer1M: number;
  readonly outputUsdPer1M: number;
  readonly maxTokensPerRequest: number;
  readonly allowedDataClasses: readonly DataClass[];
  /** When true, `customer-financial` requires `placeholderRedacted === true`. */
  readonly requiresPlaceholderRedactionForFinancial: boolean;
  readonly openWeight: boolean;
  readonly enabledForProductionRouting: boolean;
}

export const MODEL_REGISTRY: readonly RegisteredModel[] = [
  {
    modelId: 'gemini-3.5-flash-lite',
    provider: 'google-ai-studio',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    maxTokensPerRequest: 32_000,
    allowedDataClasses: ['public', 'customer-financial', 'personal'],
    requiresPlaceholderRedactionForFinancial: false,
    openWeight: false,
    enabledForProductionRouting: true,
  },
  {
    modelId: 'gemini-3-flash-preview',
    provider: 'google-ai-studio',
    inputUsdPer1M: 0.5,
    outputUsdPer1M: 3.0,
    maxTokensPerRequest: 32_000,
    allowedDataClasses: ['public', 'customer-financial', 'personal'],
    requiresPlaceholderRedactionForFinancial: false,
    openWeight: false,
    enabledForProductionRouting: true,
  },
  {
    modelId: 'claude-haiku-4-5',
    provider: 'anthropic',
    inputUsdPer1M: 1.0,
    outputUsdPer1M: 5.0,
    maxTokensPerRequest: 32_000,
    allowedDataClasses: ['public', 'customer-financial', 'personal'],
    requiresPlaceholderRedactionForFinancial: false,
    openWeight: false,
    enabledForProductionRouting: true,
  },
  {
    modelId: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    provider: 'workers-ai',
    inputUsdPer1M: 0.293,
    outputUsdPer1M: 2.253,
    maxTokensPerRequest: 16_000,
    // Tightened post-co-founder challenge (2026-12-25): Workers AI restricted strictly
    // to `public` & synthetic evals until Step 31 adds deterministic server-side redaction.
    allowedDataClasses: ['public'],
    requiresPlaceholderRedactionForFinancial: true,
    openWeight: true,
    enabledForProductionRouting: true,
  },
  {
    modelId: '@cf/qwen/qwen2.5-72b-instruct',
    provider: 'workers-ai',
    inputUsdPer1M: 0.051,
    outputUsdPer1M: 0.34,
    maxTokensPerRequest: 16_000,
    allowedDataClasses: ['public'],
    requiresPlaceholderRedactionForFinancial: true,
    openWeight: true,
    enabledForProductionRouting: true,
  },
  {
    // Negative-test sentinel: Free Tier permits product-improvement training; NEVER allowed for customer data
    modelId: 'google-free/gemini-flash-free',
    provider: 'google-free',
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
    maxTokensPerRequest: 8_000,
    allowedDataClasses: ['public'],
    requiresPlaceholderRedactionForFinancial: true,
    openWeight: false,
    enabledForProductionRouting: false,
  },
];

const MODEL_BY_ID = new Map<string, RegisteredModel>(
  MODEL_REGISTRY.map((m) => [m.modelId, m]),
);

export const ACTIVITY_ROUTE_CHAINS: Readonly<
  Record<ModelActivity, readonly string[]>
> = {
  categorize_lines: [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'claude-haiku-4-5',
    '@cf/qwen/qwen2.5-72b-instruct',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    'google-free/gemini-flash-free',
  ],
  close_draft: [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'claude-haiku-4-5',
    'google-free/gemini-flash-free',
  ],
  owner_qa: [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'claude-haiku-4-5',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    'google-free/gemini-flash-free',
  ],
  internal_support_triage: [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'claude-haiku-4-5',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  ],
  internal_renewal_tracking: [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'claude-haiku-4-5',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  ],
};

export interface AiGatewayConfig {
  readonly accountId?: string | undefined;
  readonly gatewayId?: string | undefined;
}

export function buildAiGatewayUrl(params: {
  readonly provider: ModelProviderKind;
  readonly modelId: string;
  readonly gateway?: AiGatewayConfig | undefined;
}): string {
  const accountId =
    params.gateway?.accountId?.trim() || 'ledger-desk-local-account';
  const gatewayId =
    params.gateway?.gatewayId?.trim() || 'ledger-desk-ai-gateway';
  const safeProvider = encodeURIComponent(params.provider);
  if (params.provider === 'workers-ai') {
    return `https://gateway.ai.cloudflare.com/v1/${encodeURIComponent(accountId)}/${encodeURIComponent(gatewayId)}/${safeProvider}/${params.modelId}`;
  }
  return `https://gateway.ai.cloudflare.com/v1/${encodeURIComponent(accountId)}/${encodeURIComponent(gatewayId)}/${safeProvider}`;
}

export function checkModelPolicyEligibility(
  model: RegisteredModel,
  dataClass: DataClass,
  placeholderRedacted: boolean,
): { readonly allowed: true } | { readonly allowed: false; readonly reason: string } {
  if (!model.enabledForProductionRouting) {
    return {
      allowed: false,
      reason: `provider_disabled_for_production:${model.provider}`,
    };
  }
  if (dataClass === 'personal') {
    if (model.openWeight || model.provider === 'workers-ai' || model.provider === 'google-free') {
      return {
        allowed: false,
        reason: `data_class_personal_forbids_${model.provider}`,
      };
    }
  }
  if (!model.allowedDataClasses.includes(dataClass)) {
    return {
      allowed: false,
      reason: `data_class_${dataClass}_not_allowed_on_${model.modelId}`,
    };
  }
  if (
    dataClass === 'customer-financial' &&
    model.requiresPlaceholderRedactionForFinancial &&
    !placeholderRedacted
  ) {
    return {
      allowed: false,
      reason: `unredacted_customer_financial_forbids_${model.provider}`,
    };
  }
  return { allowed: true };
}

export function estimateModelCallCost(
  model: RegisteredModel,
  inputTokens: number,
  outputTokens: number,
): { readonly costUsd: number; readonly costPkr: number } {
  const usd =
    (inputTokens / 1_000_000) * model.inputUsdPer1M +
    (outputTokens / 1_000_000) * model.outputUsdPer1M;
  const costUsd = Number(usd.toFixed(6));
  const costPkr = Number((costUsd * USD_TO_PKR).toFixed(4));
  return { costUsd, costPkr };
}

export type RouteModelResult =
  | {
      readonly ok: true;
      readonly decision: RoutingDecision;
      readonly usedFallback: boolean;
      readonly primaryModelId: string;
    }
  | {
      readonly ok: false;
      readonly status: 503;
      readonly code: 'POLICY_FALLBACK_DENIED';
      readonly primaryModelId: string;
      readonly fallbacksAttempted: readonly FallbackAttempt[];
      readonly error: string;
    };

export function routeModelRequest(params: {
  readonly activity: ModelActivity;
  readonly dataClass: DataClass;
  readonly placeholderRedacted: boolean;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly unavailableModels?: readonly string[] | undefined;
  readonly preferWorkersAiForRedactedCategorize?: boolean | undefined;
  readonly gateway?: AiGatewayConfig | undefined;
}): RouteModelResult {
  const unavailable = new Set(params.unavailableModels ?? []);
  const baseChain = [...ACTIVITY_ROUTE_CHAINS[params.activity]];

  if (
    params.preferWorkersAiForRedactedCategorize &&
    params.activity === 'categorize_lines' &&
    params.placeholderRedacted
  ) {
    const qwen = '@cf/qwen/qwen2.5-72b-instruct';
    const filtered = baseChain.filter((id) => id !== qwen);
    baseChain.splice(0, baseChain.length, qwen, ...filtered);
  }

  const primaryModelId = baseChain[0] ?? 'gemini-3.5-flash-lite';
  const fallbacksAttempted: FallbackAttempt[] = [];

  for (let i = 0; i < baseChain.length; i++) {
    const modelId = baseChain[i]!;
    const model = MODEL_BY_ID.get(modelId);
    if (!model) {
      fallbacksAttempted.push({ modelId, reason: 'model_not_registered' });
      continue;
    }

    const eligibility = checkModelPolicyEligibility(
      model,
      params.dataClass,
      params.placeholderRedacted,
    );
    if (!eligibility.allowed) {
      fallbacksAttempted.push({ modelId, reason: eligibility.reason });
      continue;
    }

    if (params.inputTokens + params.outputTokens > model.maxTokensPerRequest) {
      fallbacksAttempted.push({
        modelId,
        reason: `token_limit_exceeded:${model.maxTokensPerRequest}`,
      });
      continue;
    }

    if (unavailable.has(modelId)) {
      fallbacksAttempted.push({ modelId, reason: 'model_unavailable' });
      continue;
    }

    const { costUsd, costPkr } = estimateModelCallCost(
      model,
      params.inputTokens,
      params.outputTokens,
    );
    const gatewayUrl = buildAiGatewayUrl({
      provider: model.provider,
      modelId: model.modelId,
      gateway: params.gateway,
    });

    return {
      ok: true,
      primaryModelId,
      usedFallback: i > 0,
      decision: {
        selectedModel: model.modelId,
        provider: model.provider,
        gatewayUrl,
        fallbacksAttempted,
        costUsd,
        costPkr,
        inputTokens: params.inputTokens,
        outputTokens: params.outputTokens,
      },
    };
  }

  return {
    ok: false,
    status: 503,
    code: 'POLICY_FALLBACK_DENIED',
    primaryModelId,
    fallbacksAttempted,
    error: `Fail-closed policy refusal: no allowed model is available for activity "${params.activity}" and data class "${params.dataClass}" (placeholderRedacted=${String(params.placeholderRedacted)}). Disallowed fallbacks were never used.`,
  };
}

/**
 * Workers AI via Cloudflare AI Gateway request builder (used by live Promptfoo trial
 * once the $0.00 live-LLM freeze lifts; never invoked during recorded-mode tests).
 */
export function buildWorkersAiGatewayRequest(params: {
  readonly modelId: string;
  readonly systemPrompt: string;
  readonly userPrompt: string;
  readonly accountId: string;
  readonly gatewayId: string;
  readonly apiToken: string;
  readonly orgId?: string | undefined;
  readonly correlationId?: string | undefined;
  readonly dataClass?: DataClass | undefined;
}): { readonly url: string; readonly init: RequestInit } {
  const url = buildAiGatewayUrl({
    provider: 'workers-ai',
    modelId: params.modelId,
    gateway: { accountId: params.accountId, gatewayId: params.gatewayId },
  });
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    authorization: `Bearer ${params.apiToken}`,
    ...(params.correlationId
      ? buildAiGatewayTraceHeaders({
          correlationId: params.correlationId,
          orgId: params.orgId,
          dataClass: params.dataClass,
        })
      : {}),
  };
  if (!params.correlationId && params.orgId) {
    headers['cf-aig-metadata'] = JSON.stringify({ orgId: params.orgId });
  }
  const effectiveDataClass = params.dataClass ?? 'customer-financial';
  if (effectiveDataClass !== 'public') {
    // Prevent AI Gateway response cache from ever serving non-public responses across tenants
    headers['cf-aig-skip-cache'] = 'true';
    // Step 31 (FLOW-06): disable raw payload retention in Cloudflare AI Gateway logs
    headers['cf-aig-collect-log-payload'] = 'false';
  }
  return {
    url,
    init: {
      method: 'POST',
      headers,
      body: JSON.stringify({
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
        temperature: 0,
        max_tokens: 1024,
      }),
    },
  };
}
