import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runLivePiEvalQuestion } from '../.wrangler/pi-runtime.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_VARS_PATH = path.resolve(__dirname, '..', '.dev.vars');

function loadGeminiApiKey() {
  const fromEnv = process.env.GEMINI_API_KEY?.trim();
  if (fromEnv && !fromEnv.startsWith('replace-with-')) {
    return fromEnv;
  }

  if (fs.existsSync(DEV_VARS_PATH)) {
    const raw = fs.readFileSync(DEV_VARS_PATH, 'utf8');
    const match = raw.match(/^GEMINI_API_KEY=(.+)$/m);
    const key = match?.[1]?.trim();
    if (key && !key.startsWith('replace-with-')) {
      return key;
    }
  }

  throw new Error(
    'GEMINI_API_KEY not found in environment or venture/product/.dev.vars (never hardcode keys in source files).',
  );
}

/**
 * Promptfoo custom provider that drives the real Pi Durable worker (`runLivePiEvalQuestion`),
 * changing ONLY `config.modelId` between primary and economy model evaluations.
 */
export default class PiDurablePromptfooProvider {
  constructor(options) {
    this.providerId = options?.id ?? 'pi-durable-google';
    this.modelId = options?.config?.modelId;
    if (!this.modelId) {
      throw new Error('PiDurablePromptfooProvider requires config.modelId');
    }
  }

  id() {
    return `${this.providerId}:${this.modelId}`;
  }

  async callApi(prompt, context) {
    const apiKey = loadGeminiApiKey();
    const caseId = context?.vars?.caseId ?? 'case';
    const requestId = `eval-${this.modelId}-${caseId}-${Date.now()}`;

    console.error(`[pi-eval] start model=${this.modelId} case=${caseId}`);
    const result = await runLivePiEvalQuestion({
      modelId: this.modelId,
      question: prompt,
      requestId,
      apiKey,
    });
    console.error(
      `[pi-eval] done  model=${this.modelId} case=${caseId} ms=${result.latencyMs} tools=${result.toolCalls} tokens=${result.totalTokens}`,
    );

    return {
      output: result.output,
      tokenUsage: {
        prompt: result.inputTokens,
        completion: result.outputTokens,
        total: result.totalTokens,
      },
      cost: result.costUsd,
      metadata: {
        modelId: result.modelId,
        toolCalls: result.toolCalls,
        latencyMs: result.latencyMs,
      },
    };
  }
}
