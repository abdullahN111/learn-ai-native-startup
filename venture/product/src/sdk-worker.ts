import { DurableObject } from 'cloudflare:workers';
import {
  Agent,
  run,
  setTracingDisabled,
  tool,
  Usage,
  type Model,
  type ModelRequest,
  type ModelResponse,
} from '@openai/agents-core';

// Keep Step 16 local comparison tests strictly offline (zero background trace uploads).
setTracingDisabled(true);
import {
  AskRequestSchema,
  AskResponseSchema,
  LEDGER_DESK_SYSTEM_PROMPT,
  QueryMonthlyCloseInputSchema,
  QueryMonthlyCloseOutputSchema,
  type Env,
} from './contracts.js';
import {
  decodeRecordedEnvelope,
  encodeRecordedEnvelope,
  planRecordedTurn,
} from './recorded-brain.js';
import { executeQueryMonthlyCloseSummary } from './tools/query-monthly-close.js';

function extractSdkTurnState(request: ModelRequest): {
  question: string;
  toolOutputJson: string | undefined;
} {
  if (typeof request.input === 'string') {
    return { question: request.input, toolOutputJson: undefined };
  }

  let question = '';
  let toolOutputJson: string | undefined;

  for (const item of request.input) {
    if (item.type === 'message' && item.role === 'user') {
      if (typeof item.content === 'string') {
        question = item.content;
      } else if (Array.isArray(item.content)) {
        question = item.content
          .map((part) => (part.type === 'input_text' ? part.text : ''))
          .join('\n');
      }
    } else if (item.type === 'function_call_result') {
      if (typeof item.output === 'string') {
        toolOutputJson = item.output;
      } else if (
        typeof item.output === 'object' &&
        item.output !== null &&
        'type' in item.output &&
        item.output.type === 'text' &&
        'text' in item.output &&
        typeof item.output.text === 'string'
      ) {
        toolOutputJson = item.output.text;
      } else if (Array.isArray(item.output)) {
        toolOutputJson = item.output
          .map((part) => (part.type === 'input_text' ? part.text : ''))
          .join('\n');
      }
    }
  }

  return { question, toolOutputJson };
}

class RecordedSdkModel implements Model {
  readonly #onBeforeFinalTurn: () => void;

  constructor(onBeforeFinalTurn: () => void) {
    this.#onBeforeFinalTurn = onBeforeFinalTurn;
  }

  async getResponse(request: ModelRequest): Promise<ModelResponse> {
    const { question, toolOutputJson } = extractSdkTurnState(request);

    if (toolOutputJson !== undefined) {
      this.#onBeforeFinalTurn();
    }

    const parsedToolOutput =
      toolOutputJson !== undefined
        ? QueryMonthlyCloseOutputSchema.parse(JSON.parse(toolOutputJson))
        : undefined;
    const decision = planRecordedTurn(question, parsedToolOutput);

    if (decision.kind === 'tool_call') {
      return {
        usage: new Usage({ requests: 1, inputTokens: 120, outputTokens: 24, totalTokens: 144 }),
        output: [
          {
            type: 'function_call',
            callId: `sdk-call-${Date.now()}`,
            name: decision.toolName,
            arguments: JSON.stringify(decision.args),
            status: 'completed',
          },
        ],
      };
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

    return {
      usage: new Usage({ requests: 1, inputTokens: 240, outputTokens: 96, totalTokens: 336 }),
      output: [
        {
          type: 'message',
          role: 'assistant',
          status: 'completed',
          content: [{ type: 'output_text', text: envelopeText }],
        },
      ],
    };
  }

  async *getStreamedResponse(_request: ModelRequest): AsyncIterable<never> {
    throw new Error('Streaming is not used in Step 16 non-streaming comparison runs');
  }
}

/**
 * Step 16 fair comparison worker built on @openai/agents inside a Durable Object,
 * deliberately adding NO custom durability of our own (per Step 16 Instruction 4).
 */
export class SdkLedgerWorker extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Observability-only counter so Test 3 can honestly observe whether the tool ran once or twice
    // across a mid-run crash. SdkLedgerWorker NEVER reads this table to skip work or persist turns.
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS _step16_sdk_metrics (
        request_id TEXT PRIMARY KEY,
        tool_calls INTEGER NOT NULL DEFAULT 0
      )
    `);
  }

  #incrementToolCalls(requestId: string): void {
    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO _step16_sdk_metrics (request_id, tool_calls) VALUES (?, 0)`,
      requestId,
    );
    this.ctx.storage.sql.exec(
      `UPDATE _step16_sdk_metrics SET tool_calls = tool_calls + 1 WHERE request_id = ?`,
      requestId,
    );
  }

  #readToolCalls(requestId: string): number {
    const rows = this.ctx.storage.sql
      .exec<{ tool_calls: number }>(
        `SELECT tool_calls FROM _step16_sdk_metrics WHERE request_id = ?`,
        requestId,
      )
      .toArray();
    return rows[0]?.tool_calls ?? 0;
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

    const preRunToolCalls = this.#readToolCalls(requestId);
    let shouldCrash = Boolean(simulateCrashAfterTool);

    const queryMonthlyCloseTool = tool({
      name: 'query_monthly_close_summary',
      description:
        'Read-only deterministic summary of reconciled Monthly Close Pack PKR totals, excluded duplicate wallet/notebook rows, operating vs. non-operating outflows, and Suspense items.',
      parameters: QueryMonthlyCloseInputSchema,
      execute: async (args) => {
        this.#incrementToolCalls(requestId);
        // Flush observability counter before the subsequent turn so an injected ctx.abort()
        // still leaves an honest count of how many times the tool executed across runs.
        await this.ctx.storage.sync();
        const summary = executeQueryMonthlyCloseSummary(args);
        return JSON.stringify(summary);
      },
    });

    const recordedModel = new RecordedSdkModel(() => {
      if (shouldCrash) {
        shouldCrash = false;
        // Genuinely kill the Durable Object isolate mid-run AFTER the tool call completes.
        // Because @openai/agents keeps run state only in memory (no custom durability added),
        // the in-flight loop and tool result are lost on eviction.
        this.ctx.abort('Simulated mid-run crash after tool step');
      }
    });

    const agent = new Agent({
      name: 'LedgerDeskSdkWorker',
      instructions: LEDGER_DESK_SYSTEM_PROMPT,
      model: recordedModel,
      tools: [queryMonthlyCloseTool],
    });

    const result = await run(agent, question);
    const rawText =
      typeof result.finalOutput === 'string'
        ? result.finalOutput
        : JSON.stringify(result.finalOutput ?? '');
    const envelope = decodeRecordedEnvelope(rawText);

    const postRunToolCalls = this.#readToolCalls(requestId);

    const payload = AskResponseSchema.parse({
      foundation: 'openai-agents-sdk',
      sessionId,
      requestId,
      status: envelope.status,
      answer: envelope.answer,
      toolCalls: postRunToolCalls,
      // Identical honest formula as PiLedgerWorker: without custom durability,
      // @openai/agents re-runs the tool from scratch (postRunToolCalls > preRunToolCalls).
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
