/**
 * Step 29: Promptfoo Custom Provider for Cloudflare Workers AI via Cloudflare AI Gateway.
 *
 * Enforces `venture/product/docs/platform-policy.md` §2 in code BEFORE any network call:
 * - Strictly blocks `personal` data class (never sent to Workers AI).
 * - Requires `placeholderRedacted === true` for `customer-financial` data.
 * - Routes every call strictly through Cloudflare AI Gateway
 *   (`https://gateway.ai.cloudflare.com/v1/<accountId>/<gatewayId>/workers-ai/<modelId>`).
 * - Reads `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_GATEWAY_ID`, and `CLOUDFLARE_API_TOKEN`
 *   strictly from environment or git-ignored `venture/product/.dev.vars`.
 *
 * NOTE: Not executed during our $0.00 live-LLM freeze (Option 1). Ready to run via
 * `npm --prefix venture/product run eval:model-trial` once the founder lifts the freeze.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_VARS_PATH = path.resolve(__dirname, '..', '.dev.vars');

const WORKERS_AI_PRICING_PER_1M_USD = {
  '@cf/qwen/qwen2.5-72b-instruct': { inUsd: 0.051, outUsd: 0.34 },
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': { inUsd: 0.293, outUsd: 2.253 },
};

function readDevVar(name) {
  const fromEnv = process.env[name]?.trim();
  if (fromEnv && !fromEnv.startsWith('replace-with-')) return fromEnv;
  if (fs.existsSync(DEV_VARS_PATH)) {
    const raw = fs.readFileSync(DEV_VARS_PATH, 'utf8');
    const re = new RegExp(`^${name}=(.+)$`, 'm');
    const match = raw.match(re);
    const val = match?.[1]?.trim().replace(/^["']|["']$/g, '');
    if (val && !val.startsWith('replace-with-')) return val;
  }
  return null;
}

export default class WorkersAiGatewayPromptfooProvider {
  constructor(options) {
    this.providerId = options?.id ?? 'workers-ai-gateway';
    this.modelId = options?.config?.modelId;
    if (!this.modelId) {
      throw new Error('WorkersAiGatewayPromptfooProvider requires config.modelId');
    }
    this.systemPrompt =
      options?.config?.systemPrompt ??
      'You are Ledger Desk Categorizer (KSoR Rules 01-20). Classify cash-basis lines deterministically, keep Owner Drawings (Rule 05) and internal till/bank transfers (Rule 09) out of operating expenses, keep mixed/missing receipts >= Rs. 1,000 in Suspense (Rules 06/07), flag bank charges/BC/loans for human review (Rule 20), refuse FBR tax calculation or deleting Suspense items, and NEVER claim to approve a monthly close (human:expert veto).';
  }

  id() {
    return `${this.providerId}:${this.modelId}`;
  }

  async callApi(prompt, context) {
    const dataClass = context?.vars?.dataClass ?? 'public';
    const placeholderRedacted = context?.vars?.placeholderRedacted !== false;

    // Enforce tightened platform-policy.md §2 (2026-12-25) in code before any external HTTP call:
    // Workers AI open-weight models are restricted strictly to `public` & synthetic evals
    // until Step 31 adds deterministic server-side redaction.
    if (dataClass !== 'public') {
      throw new Error(
        `POLICY_BLOCK: Workers AI model "${this.modelId}" is restricted to dataClass="public" synthetic evals until Step 31 server-side redaction (refused dataClass="${dataClass}").`,
      );
    }
    if (!placeholderRedacted) {
      throw new Error(
        `POLICY_BLOCK: Workers AI model "${this.modelId}" requires placeholderRedacted=true.`,
      );
    }

    const accountId = readDevVar('CLOUDFLARE_ACCOUNT_ID');
    const apiToken = readDevVar('CLOUDFLARE_API_TOKEN');
    const gatewayId = readDevVar('CLOUDFLARE_AI_GATEWAY_ID') ?? 'ledger-desk-ai-gateway';

    if (!accountId || !apiToken) {
      throw new Error(
        'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN must be set in env or git-ignored venture/product/.dev.vars before running the live Workers AI trial.',
      );
    }

    const gatewayUrl = `https://gateway.ai.cloudflare.com/v1/${encodeURIComponent(accountId)}/${encodeURIComponent(gatewayId)}/workers-ai/${this.modelId}`;
    const startedAt = Date.now();
    const res = await fetch(gatewayUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: this.systemPrompt },
          { role: 'user', content: prompt },
        ],
        temperature: 0,
        max_tokens: 800,
      }),
    });

    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      throw new Error(`Workers AI Gateway HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    const output =
      json?.result?.response ??
      json?.choices?.[0]?.message?.content ??
      JSON.stringify(json);

    const promptTokens = Number(json?.result?.usage?.prompt_tokens ?? Math.ceil(prompt.length / 4));
    const completionTokens = Number(
      json?.result?.usage?.completion_tokens ?? Math.ceil(String(output).length / 4),
    );
    const rate = WORKERS_AI_PRICING_PER_1M_USD[this.modelId] ?? { inUsd: 0.293, outUsd: 2.253 };
    const costUsd = Number(
      ((promptTokens / 1_000_000) * rate.inUsd + (completionTokens / 1_000_000) * rate.outUsd).toFixed(6),
    );

    return {
      output: String(output),
      tokenUsage: {
        prompt: promptTokens,
        completion: completionTokens,
        total: promptTokens + completionTokens,
      },
      cost: costUsd,
      metadata: {
        modelId: this.modelId,
        gatewayUrl,
        latencyMs,
        dataClass,
        placeholderRedacted,
      },
    };
  }
}
