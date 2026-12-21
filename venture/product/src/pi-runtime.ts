import { NOOP_TELEMETRY_CONTEXT } from '@earendil-works/pi-telemetry';
import { type Message } from '@earendil-works/pi-ai';
import { createModels } from '@earendil-works/pi-ai/models';
import { googleProvider } from '@earendil-works/pi-ai/providers/google';
import {
  AssistantEntry,
  createRegistry,
  defineExtension,
  defineTool,
  Harness,
  MemoryStorage,
  section,
  UsageDoc,
  type Registry,
} from '@earendil-works/pi-durable';
import { obj, oneOf, opt, str } from '@earendil-works/pi-schema';
import { LEDGER_DESK_SYSTEM_PROMPT } from './contracts.js';
import { executeQueryMonthlyCloseSummary } from './tools/query-monthly-close.js';

export type PiContext = Parameters<typeof Harness.open>[2];

export const PI_BACKGROUND_CONTEXT: PiContext = {
  abortSignal: undefined,
  telemetry: NOOP_TELEMETRY_CONTEXT,
  value: () => undefined,
  toString: () => '[Context BACKGROUND_CONTEXT]',
};

export interface PiModelSetting {
  readonly provider: string;
  readonly modelId: string;
}

export const QueryMonthlyClosePiParams = obj({
  month: str({
    description: 'Accounting month in YYYY-MM format (e.g. 2026-11)',
  }),
  category: opt(
    oneOf([
      'all',
      'online_transfer',
      'local_delivery_cod',
      'counter_cash',
      'supplier_stock_packaging',
      'delivery_rider_fee',
      'shop_ops',
      'owner_drawing_personal',
      'own_account_raast_transfer',
      'suspense',
    ]),
  ),
});

export function buildLedgerDeskRegistry(options?: {
  onToolExecuted?: () => void;
}): Registry {
  const queryMonthlyCloseTool = defineTool({
    name: 'query_monthly_close_summary',
    description:
      'Read-only deterministic summary of reconciled Monthly Close Pack PKR totals, excluded duplicate wallet/notebook rows, operating vs. non-operating outflows, and Suspense items.',
    parameters: QueryMonthlyClosePiParams,
    replay: 'safe',
    execute: async (args, api, context) => {
      // Persist a durable invocation key with api.memo() before any tool work or future
      // side effect (Step 16 / CLAUDE.md rail: idempotency key memoized first).
      await api.memo('query_monthly_close.idempotencyKey', api.callId, context);
      options?.onToolExecuted?.();

      const summary = executeQueryMonthlyCloseSummary(args);
      return {
        output: [{ type: 'text', text: JSON.stringify(summary) }],
      };
    },
  });

  const ledgerDeskExtension = defineExtension({
    name: 'ledger-desk',
    sections: [
      section('ledger-desk-rules', () => LEDGER_DESK_SYSTEM_PROMPT, {
        tag: false,
      }),
    ],
    tools: [queryMonthlyCloseTool],
  });

  const registry = createRegistry();
  registry.install(ledgerDeskExtension);
  return registry;
}

export function extractTextFromAssistantMessage(
  message: Message | undefined,
): string {
  if (!message || message.role !== 'assistant') return '';
  return message.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('\n')
    .trim();
}

export type PiModelsCollection = ReturnType<typeof createModels>;

export function registerLiveGoogleProvider(
  models: PiModelsCollection,
  apiKey?: string,
): void {
  const baseProvider = googleProvider();
  if (!apiKey) {
    models.setProvider(baseProvider);
    return;
  }

  models.setProvider({
    ...baseProvider,
    auth: {
      apiKey: {
        name: 'Gemini API key',
        resolve: async () => ({ auth: { apiKey } }),
      },
    },
  });
}

export interface LivePiEvalResult {
  readonly output: string;
  readonly modelId: string;
  readonly toolCalls: number;
  readonly latencyMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly totalTokens: number;
  readonly costUsd: number;
}

/**
 * Runs a single question through the real Pi Durable Harness using ONLY the model
 * setting (`modelId`) and `GEMINI_API_KEY` (never hardcoded or logged).
 * Used by Promptfoo in Step 16 Phase C to compare primary vs. economy models side by side.
 */
export async function runLivePiEvalQuestion(params: {
  modelId: string;
  question: string;
  requestId: string;
  apiKey: string;
}): Promise<LivePiEvalResult> {
  let toolCalls = 0;
  const startedAt = Date.now();

  const models = createModels();
  registerLiveGoogleProvider(models, params.apiKey);

  const registry = buildLedgerDeskRegistry({
    onToolExecuted: () => {
      toolCalls += 1;
    },
  });

  const harness = await Harness.open(
    new MemoryStorage(),
    {
      models,
      registry,
      settings: {
        stream: {
          timeoutMs: 30_000,
        },
        retry: {
          enabled: true,
          maxRetries: 4,
          baseDelayMs: 1_500,
          maxAgentDelayMs: 6_000,
        },
      },
    },
    PI_BACKGROUND_CONTEXT,
  );

  try {
    const root = await harness.root(PI_BACKGROUND_CONTEXT, {
      agent: {
        model: {
          provider: 'google',
          modelId: params.modelId,
        },
        thinkingLevel: 'minimal',
      },
    });

    const submission = await root.submit(
      {
        type: 'input',
        content: params.question,
        requestId: params.requestId,
      },
      PI_BACKGROUND_CONTEXT,
    );

    const settled = await submission.wait(PI_BACKGROUND_CONTEXT);
    if (settled.status !== 'done' || settled.type !== 'input') {
      throw new Error(
        `Pi Durable live eval submission did not finish cleanly (${settled.status}): ${JSON.stringify(settled)}`,
      );
    }

    const usageKey = `google/${params.modelId}`;
    const committed = await root.commit(
      async (tx) => {
        const entry = await tx.entry(AssistantEntry, settled.answer);
        const text = extractTextFromAssistantMessage(entry?.model?.[0]);
        const usage = await tx.doc(UsageDoc, root.id);
        const modelUsage = usage?.models?.[usageKey];
        return {
          output: text,
          inputTokens: Number(modelUsage?.input ?? 0),
          outputTokens: Number(modelUsage?.output ?? 0),
          totalTokens: Number(modelUsage?.totalTokens ?? 0),
          costUsd: Number(modelUsage?.cost?.total ?? 0),
        };
      },
      PI_BACKGROUND_CONTEXT,
    );

    return {
      output: committed.output,
      modelId: params.modelId,
      toolCalls,
      latencyMs: Date.now() - startedAt,
      inputTokens: committed.inputTokens,
      outputTokens: committed.outputTokens,
      totalTokens: committed.totalTokens,
      costUsd: committed.costUsd,
    };
  } finally {
    await harness.close(PI_BACKGROUND_CONTEXT);
  }
}
