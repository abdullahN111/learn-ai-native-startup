import { DurableObject } from 'cloudflare:workers';
import { NOOP_TELEMETRY_CONTEXT } from '@earendil-works/pi-telemetry';
import {
  type AssistantMessage,
  type Message,
  type Model,
  type SimpleStreamOptions,
  type TranscriptContext,
} from '@earendil-works/pi-ai';
import { createModels, createProvider } from '@earendil-works/pi-ai/models';
import {
  fauxAssistantMessage,
  fauxText,
  fauxToolCall,
} from '@earendil-works/pi-ai/providers/faux';
import { createAssistantMessageEventStream } from '@earendil-works/pi-ai/utils/event-stream';
import {
  AssistantEntry,
  createRegistry,
  defineExtension,
  defineTool,
  Harness,
  section,
} from '@earendil-works/pi-durable';
import { openDurableObjectSqliteStorage } from '@earendil-works/pi-durable/storage/sqlite/cloudflare';
import { obj, oneOf, opt, str } from '@earendil-works/pi-schema';

type PiContext = Parameters<typeof Harness.open>[2];

const BACKGROUND_CONTEXT: PiContext = {
  abortSignal: undefined,
  telemetry: NOOP_TELEMETRY_CONTEXT,
  value: () => undefined,
  toString: () => '[Context BACKGROUND_CONTEXT]',
};
import {
  AskRequestSchema,
  AskResponseSchema,
  LEDGER_DESK_SYSTEM_PROMPT,
  QueryMonthlyCloseOutputSchema,
  type Env,
} from './contracts.js';
import {
  decodeRecordedEnvelope,
  encodeRecordedEnvelope,
  planRecordedTurn,
} from './recorded-brain.js';
import { executeQueryMonthlyCloseSummary } from './tools/query-monthly-close.js';

const RECORDED_PROVIDER_ID = 'recorded-ledger-desk';
const RECORDED_MODEL_ID = 'recorded-primary';

const QueryMonthlyClosePiParams = obj({
  month: str({ description: 'Accounting month in YYYY-MM format (e.g. 2026-11)' }),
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

function extractLatestTurnState(context: TranscriptContext): {
  question: string;
  toolOutputJson: string | undefined;
} {
  let latestUserIndex = -1;
  let question = '';

  for (let i = context.messages.length - 1; i >= 0; i--) {
    const msg = context.messages[i];
    if (msg?.role === 'user') {
      latestUserIndex = i;
      if (typeof msg.content === 'string') {
        question = msg.content;
      } else {
        question = msg.content
          .map((block) => (block.type === 'text' ? block.text : ''))
          .join('\n');
      }
      break;
    }
  }

  let toolOutputJson: string | undefined;
  if (latestUserIndex >= 0) {
    for (let i = context.messages.length - 1; i > latestUserIndex; i--) {
      const msg = context.messages[i];
      if (msg?.role === 'toolResult' && !msg.isError) {
        const text = msg.content
          .map((block) => (block.type === 'text' ? block.text : ''))
          .join('\n')
          .trim();
        if (text.length > 0) {
          toolOutputJson = text;
          break;
        }
      }
    }
  }

  return { question, toolOutputJson };
}

function createRecordedPiModel(): Model<string> {
  return {
    id: RECORDED_MODEL_ID,
    name: 'Recorded Ledger Desk Primary',
    api: RECORDED_PROVIDER_ID,
    provider: RECORDED_PROVIDER_ID,
    baseUrl: 'http://localhost:0',
    reasoning: false,
    input: ['text'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128_000,
    maxTokens: 4_096,
  };
}

function extractTextFromAssistant(message: Message | undefined): string {
  if (!message || message.role !== 'assistant') return '';
  return message.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('\n')
    .trim();
}

export class PiLedgerWorker extends DurableObject<Env> {
  #harness!: Harness;
  #activeRequestId: string | undefined;
  #crashAfterToolForActiveRequest = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    void ctx.blockConcurrencyWhile(async () => {
      // Observability-only SQLite table to measure exact tool call counts across Durable Object
      // restarts (never used to skip work or add custom durability).
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS _step16_pi_metrics (
          request_id TEXT PRIMARY KEY,
          tool_calls INTEGER NOT NULL DEFAULT 0
        )
      `);

      const fallback = Date.now() + 60_000;
      const current = await ctx.storage.getAlarm();
      if (current === null || current > fallback) {
        await ctx.storage.setAlarm(fallback);
      }

      const storage = await openDurableObjectSqliteStorage(ctx.storage);
      const models = this.#buildModels();
      const registry = this.#buildRegistry();

      // Omit onWake so Pi Durable's built-in setTimeout timer drives short retry backoffs
      // inside active requests (including local Vitest Workers-pool runs where DO alarms
      // are triggered manually), while alarm() remains wired for evicted production objects.
      this.#harness = await Harness.open(
        storage,
        {
          models,
          registry,
          settings: {
            retry: {
              enabled: true,
              maxRetries: 3,
              baseDelayMs: 5,
              maxAgentDelayMs: 25,
            },
          },
        },
        BACKGROUND_CONTEXT,
      );

      this.#harness.resume();
    });
  }

  override async alarm(): Promise<void> {
    this.#harness.resume();
  }

  #ensureMetricRow(requestId: string): void {
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO _step16_pi_metrics (request_id, tool_calls) VALUES (?, 0)`,
      requestId,
    );
  }

  #incrementToolCalls(requestId: string): void {
    this.#ensureMetricRow(requestId);
    this.ctx.storage.sql.exec(
      `UPDATE _step16_pi_metrics SET tool_calls = tool_calls + 1 WHERE request_id = ?`,
      requestId,
    );
  }

  #readToolCalls(requestId: string): number {
    const rows = this.ctx.storage.sql
      .exec<{ tool_calls: number }>(
        `SELECT tool_calls FROM _step16_pi_metrics WHERE request_id = ?`,
        requestId,
      )
      .toArray();
    return rows[0]?.tool_calls ?? 0;
  }

  #buildModels() {
    const recordedModel = createRecordedPiModel();

    const runStream = (
      model: Model<string>,
      context: TranscriptContext,
      _options?: SimpleStreamOptions,
    ) => {
      const stream = createAssistantMessageEventStream();

      queueMicrotask(() => {
        const { question, toolOutputJson } = extractLatestTurnState(context);

        if (toolOutputJson !== undefined && this.#crashAfterToolForActiveRequest) {
          this.#crashAfterToolForActiveRequest = false;
          // Genuinely kill the Durable Object isolate mid-run AFTER pi.tool-result is persisted.
          this.ctx.abort('Simulated mid-run crash after tool step');
          return;
        }

        const parsedToolOutput =
          toolOutputJson !== undefined
            ? QueryMonthlyCloseOutputSchema.parse(JSON.parse(toolOutputJson))
            : undefined;
        const decision = planRecordedTurn(question, parsedToolOutput);

        let message: AssistantMessage;
        if (decision.kind === 'tool_call') {
          const call = fauxToolCall(decision.toolName, decision.args, {
            id: `call-${Date.now()}`,
          });
          message = {
            ...fauxAssistantMessage([call], { stopReason: 'toolUse' }),
            api: model.api,
            provider: model.provider,
            model: model.id,
          };
          stream.push({ type: 'start', partial: message });
          stream.push({ type: 'toolcall_start', contentIndex: 0, partial: message });
          stream.push({
            type: 'toolcall_end',
            contentIndex: 0,
            toolCall: call,
            partial: message,
          });
          stream.push({ type: 'done', reason: 'toolUse', message });
          stream.end(message);
          return;
        }

        const envelopeText =
          decision.kind === 'refusal'
            ? encodeRecordedEnvelope({
                status: 'refused',
                answer: decision.answer,
                citations: [],
              })
            : encodeRecordedEnvelope({
                status: 'completed',
                answer: decision.answer,
                citations: decision.citations,
                suspenseLabel: decision.suspenseLabel,
              });

        const textBlock = fauxText(envelopeText);
        message = {
          ...fauxAssistantMessage([textBlock], { stopReason: 'stop' }),
          api: model.api,
          provider: model.provider,
          model: model.id,
        };
        stream.push({ type: 'start', partial: message });
        stream.push({ type: 'text_start', contentIndex: 0, partial: message });
        stream.push({
          type: 'text_delta',
          contentIndex: 0,
          delta: envelopeText,
          partial: message,
        });
        stream.push({
          type: 'text_end',
          contentIndex: 0,
          content: envelopeText,
          partial: message,
        });
        stream.push({ type: 'done', reason: 'stop', message });
        stream.end(message);
      });

      return stream;
    };

    const provider = createProvider({
      id: RECORDED_PROVIDER_ID,
      auth: {
        apiKey: {
          name: 'Recorded',
          resolve: async () => ({ auth: {} }),
        },
      },
      models: [recordedModel],
      api: {
        stream: runStream,
        streamSimple: runStream,
      },
    });

    const models = createModels();
    models.setProvider(provider);
    return models;
  }

  #buildRegistry() {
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

        if (this.#activeRequestId) {
          this.#incrementToolCalls(this.#activeRequestId);
        }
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

  override async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const parsedBody = AskRequestSchema.safeParse(await request.json());
    if (!parsedBody.success) {
      return Response.json(
        { error: 'Invalid request body', details: parsedBody.error.flatten() },
        { status: 400 },
      );
    }

    const { sessionId, requestId, question, simulateCrashAfterTool } =
      parsedBody.data;

    this.#activeRequestId = requestId;
    this.#crashAfterToolForActiveRequest = Boolean(simulateCrashAfterTool);
    this.#ensureMetricRow(requestId);
    const preRunToolCalls = this.#readToolCalls(requestId);

    const root = await this.#harness.root(BACKGROUND_CONTEXT, {
      agent: {
        model: {
          provider: RECORDED_PROVIDER_ID,
          modelId: RECORDED_MODEL_ID,
        },
      },
    });

    // Retrying with the same requestId returns the existing durable submission in Pi Durable.
    const submission = await root.submit(
      {
        type: 'input',
        content: question,
        requestId,
      },
      BACKGROUND_CONTEXT,
    );
    this.#harness.resume();

    const settled = await submission.wait(BACKGROUND_CONTEXT);
    if (settled.status !== 'done' || settled.type !== 'input') {
      return Response.json(
        { error: 'Pi Durable submission did not finish cleanly', settled },
        { status: 500 },
      );
    }

    const answerEntry = await root.commit(
      (tx) => tx.entry(AssistantEntry, settled.answer),
      BACKGROUND_CONTEXT,
    );
    const rawText = extractTextFromAssistant(answerEntry?.model?.[0]);
    const envelope = decodeRecordedEnvelope(rawText);
    const postRunToolCalls = this.#readToolCalls(requestId);

    const payload = AskResponseSchema.parse({
      foundation: 'pi-durable',
      sessionId,
      requestId,
      status: envelope.status,
      answer: envelope.answer,
      toolCalls: postRunToolCalls,
      // True strictly when tool work already ran before a crash/restart and Pi Durable
      // finished the request from SQLite without re-executing the completed tool.
      resumedFromDurableState:
        preRunToolCalls > 0 && postRunToolCalls === preRunToolCalls,
      citations: envelope.citations,
      ...(envelope.suspenseLabel !== undefined
        ? { suspenseLabel: envelope.suspenseLabel }
        : {}),
    });

    return Response.json(payload);
  }
}
