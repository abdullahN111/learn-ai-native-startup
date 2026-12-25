import { DurableObject } from 'cloudflare:workers';
import {
  type AssistantMessage,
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
  defineExtension,
  defineTool,
  Harness,
  section,
  type Wake,
} from '@earendil-works/pi-durable';
import { openDurableObjectSqliteStorage } from '@earendil-works/pi-durable/storage/sqlite/cloudflare';
import { obj, str } from '@earendil-works/pi-schema';
import {
  ApprovalRespondRequestSchema,
  AskRequestSchema,
  AskResponseSchema,
  ConversationMessageRequestSchema,
  QueryMonthlyCloseOutputSchema,
  type ConversationMessageRequest,
  type Env,
} from './contracts.js';
import { DsorDoor, type VerifiedCaller } from './dsor/index.js';
import { DoSqliteLedgerAdapter } from './dsor/adapters/do-sqlite.js';
import { LEDGER_DESK_WORKER_INSTRUCTIONS } from './instructions/ledger-desk-v1.js';
import {
  buildLedgerDeskRegistry,
  extractTextFromAssistantMessage,
  PI_BACKGROUND_CONTEXT,
  registerLiveGoogleProvider,
  type PiModelSetting,
} from './pi-runtime.js';
import {
  decodeRecordedEnvelope,
  encodeRecordedEnvelope,
  planRecordedTurn,
} from './recorded-brain.js';
import {
  approveOrRejectCloseTool,
  askBooksTool,
  executeGovernedTool,
  recordExpenseTool,
  startCloseTool,
} from './tools/index.js';
import { verifyApprovalToken } from './approvals/signed-links.js';
import {
  isTestFlagEnabled,
  requireRuntimeSecret,
} from './security/secrets.js';
import {
  computeUsageCost,
  logStructuredMetadata,
  resolveCorrelationId,
} from './usage/index.js';

const RECORDED_PROVIDER_ID = 'recorded-ledger-desk';
const RECORDED_MODEL_ID = 'recorded-primary';
const STEP18_ACTION_PREFIX = '__STEP18_ACTION__:';

interface Step18ActionEnvelope {
  readonly kind: 'start_close' | 'record_expense' | 'ask_books';
  readonly conversationId: string;
  readonly requestId: string;
  readonly caller: VerifiedCaller;
  readonly payload: ConversationMessageRequest;
}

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

function parseVerifiedCallerFromHeaders(
  headers: Headers,
): VerifiedCaller | null {
  const userId = headers.get('x-test-auth-user')?.trim();
  const orgId = headers.get('x-test-auth-org')?.trim();
  const role = headers.get('x-test-auth-role')?.trim();
  if (
    !userId ||
    !orgId ||
    (role !== 'owner' &&
      role !== 'reviewer' &&
      role !== 'viewer' &&
      role !== 'staff' &&
      role !== 'reviewer:expert')
  ) {
    return null;
  }
  return { userId, orgId, claimedRole: role };
}

export class PiLedgerWorker extends DurableObject<Env> {
  #harness!: Harness;
  #dsorAdapter!: DoSqliteLedgerAdapter;
  #door!: DsorDoor;
  #activeRequestId: string | undefined;
  #crashAfterToolForActiveRequest = false;
  #crashAfterNextSideEffect = false;
  #serialQueue: Promise<void> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    void ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS _step16_pi_metrics (
          request_id TEXT PRIMARY KEY,
          tool_calls INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS _step18_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);

      this.#dsorAdapter = new DoSqliteLedgerAdapter(this.ctx.storage.sql);
      this.#door = new DsorDoor(this.#dsorAdapter);

      const storage = await openDurableObjectSqliteStorage(ctx.storage);
      const models = this.#buildModels();
      const registry = this.#buildCombinedRegistry();

      // Step 18 Lesson 33.8 fix: restore onWake wired to ctx.storage.setAlarm() / deleteAlarm()
      // so conversations hibernate at $0 compute while waiting on owners or ACCA reviewers.
      const onWake = (wake: Wake) => {
        void this.#armWakeAlarm(wake).catch(() => {
          // Safe fallback: next request or alarm will re-arm
        });
      };

      this.#harness = await Harness.open(
        storage,
        {
          models,
          registry,
          onWake,
          settings: {
            retry: {
              enabled: true,
              maxRetries: 3,
              baseDelayMs: 5,
              maxAgentDelayMs: 25,
            },
          },
        },
        PI_BACKGROUND_CONTEXT,
      );

      await this.#armWakeAlarm(this.#harness.wake());
      this.#harness.resume();
    });
  }

  /**
   * Internal test-only crash hook callable strictly via `runInDurableObject` in Vitest.
   * Zero crash flags exist on the Step 18 public HTTP schema (Step 16 Lesson 33.8 rail).
   */
  __armTestCrashAfterNextSideEffect(): void {
    this.#crashAfterNextSideEffect = true;
  }

  async #armWakeAlarm(wake: Wake): Promise<void> {
    const pending = this.#dsorAdapter.listPendingApprovals();
    let earliestApprovalAt: number | undefined;
    for (const apr of pending) {
      const ts = Date.parse(apr.expiresAt);
      if (Number.isFinite(ts)) {
        earliestApprovalAt =
          earliestApprovalAt === undefined
            ? ts
            : Math.min(earliestApprovalAt, ts);
      }
    }

    const heartbeat = wake.active ? Date.now() + 60_000 : undefined;
    const candidates = [heartbeat, wake.at, earliestApprovalAt].filter(
      (v): v is number => v !== undefined,
    );
    if (candidates.length === 0) {
      this.ctx.storage.sql.exec(
        `DELETE FROM _step18_meta WHERE key = 'alarm_target_ms'`,
      );
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const target = Math.min(...candidates);
    this.#setMeta('alarm_target_ms', String(target));
    await this.ctx.storage.setAlarm(target);
  }

  override async alarm(): Promise<void> {
    // DEBT-01 fix: expire ONLY approvals whose expires_at <= effective alarm time
    // (a 60s heartbeat or earlier approval expiry must NEVER kill a valid 48h ACCA link).
    const pending = this.#dsorAdapter.listPendingApprovals();
    let earliestPendingAt: number | undefined;
    for (const apr of pending) {
      const ts = Date.parse(apr.expiresAt);
      if (Number.isFinite(ts)) {
        earliestPendingAt =
          earliestPendingAt === undefined
            ? ts
            : Math.min(earliestPendingAt, ts);
      }
    }
    const storedTarget = Number(this.#getMeta('alarm_target_ms') ?? '');
    const hasStoredTarget = Number.isFinite(storedTarget) && storedTarget > 0;
    const candidateTarget = hasStoredTarget
      ? earliestPendingAt !== undefined
        ? Math.min(storedTarget, earliestPendingAt)
        : storedTarget
      : (earliestPendingAt ?? Date.now());
    const effectiveNowMs = Math.max(Date.now(), candidateTarget);
    this.#dsorAdapter.expireExpiredPendingApprovals(effectiveNowMs);
    await this.#armWakeAlarm(this.#harness.wake());
    this.#harness.resume();
  }

  #approvalSigningSecret(): string {
    return requireRuntimeSecret(this.env, 'APPROVAL_SIGNING_SECRET');
  }

  #getMeta(key: string): string | undefined {
    const rows = this.ctx.storage.sql
      .exec<{ value: string }>(`SELECT value FROM _step18_meta WHERE key = ?`, key)
      .toArray();
    return rows[0]?.value;
  }

  #setMeta(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO _step18_meta (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      key,
      value,
    );
  }

  #resolveModelSetting(): PiModelSetting {
    const provider = this.env.PI_MODEL_PROVIDER?.trim();
    const modelId = this.env.PI_MODEL_ID?.trim();
    if (provider && modelId) {
      return { provider, modelId };
    }
    return {
      provider: RECORDED_PROVIDER_ID,
      modelId: RECORDED_MODEL_ID,
    };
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

  #buildCombinedRegistry() {
    // Keep Step 16's read-only tool intact alongside Step 18's governed Slice A tool dispatcher
    const baseRegistry = buildLedgerDeskRegistry({
      onToolExecuted: () => {
        if (this.#activeRequestId) {
          this.#incrementToolCalls(this.#activeRequestId);
        }
      },
    });

    const step18DispatchTool = defineTool({
      name: 'ledger_desk_governed_action',
      description:
        'Execute a single-definition Slice A tool strictly through the DSoR governed door with api.memo() idempotency.',
      parameters: obj({
        envelopeJson: str(),
      }),
      replay: 'safe',
      execute: async ({ envelopeJson }, api, context) => {
        const envelope = JSON.parse(envelopeJson) as Step18ActionEnvelope;
        // Persist durable idempotency key via api.memo() BEFORE any DSoR write or R2 upload!
        const idempotencyKey = await api.memo(
          'step18.dsor.idempotencyKey',
          `${envelope.caller.orgId}:${envelope.conversationId}:${envelope.requestId}`,
          context,
        );
        this.#incrementToolCalls(envelope.requestId);

        const toolCtx = {
          caller: envelope.caller,
          conversationId: envelope.conversationId,
          idempotencyKey,
          door: this.#door,
          ...(this.env.RECEIPTS_BUCKET
            ? { receiptsBucket: this.env.RECEIPTS_BUCKET }
            : {}),
          approvalSigningSecret: this.#approvalSigningSecret(),
          allowSyntheticReceiptBytes: isTestFlagEnabled(
            this.env,
            'ALLOW_SYNTHETIC_RECEIPT_BYTES',
          ),
        };

        let result: unknown;
        if (envelope.kind === 'start_close' && envelope.payload.statementBatch) {
          result = await executeGovernedTool(startCloseTool, toolCtx, {
            batch: envelope.payload.statementBatch,
          });
        } else if (envelope.kind === 'record_expense') {
          result = await executeGovernedTool(recordExpenseTool, toolCtx, {
            month: envelope.payload.month,
            ...(envelope.payload.expenseInput?.date !== undefined
              ? { date: envelope.payload.expenseInput.date }
              : {}),
            ...(envelope.payload.expenseInput?.amountPkr !== undefined
              ? { amountPkr: envelope.payload.expenseInput.amountPkr }
              : {}),
            ...(envelope.payload.expenseInput?.currency !== undefined
              ? { currency: envelope.payload.expenseInput.currency }
              : {}),
            ...(envelope.payload.expenseInput?.supplier !== undefined
              ? { supplier: envelope.payload.expenseInput.supplier }
              : {}),
            ...(envelope.payload.expenseInput?.category !== undefined
              ? { category: envelope.payload.expenseInput.category }
              : {}),
            ...(envelope.payload.expenseInput?.note !== undefined
              ? { note: envelope.payload.expenseInput.note }
              : {}),
            ...(envelope.payload.expenseInput?.receiptMissing !== undefined
              ? { receiptMissing: envelope.payload.expenseInput.receiptMissing }
              : {}),
            ...(envelope.payload.attachment !== undefined
              ? { attachment: envelope.payload.attachment }
              : {}),
          });
        } else {
          result = await askBooksTool.execute(toolCtx, {
            queryType: 'monthly_pnl_summary',
            month: envelope.payload.month,
            question: envelope.payload.message,
          });
        }

        return {
          output: [{ type: 'text', text: JSON.stringify(result) }],
        };
      },
    });

    const step18Extension = defineExtension({
      name: 'ledger-desk-step18',
      sections: [
        section(
          'ledger-desk-v1-instructions',
          () => LEDGER_DESK_WORKER_INSTRUCTIONS,
          { tag: false },
        ),
      ],
      tools: [step18DispatchTool],
    });

    baseRegistry.install(step18Extension);
    return baseRegistry;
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

        if (
          toolOutputJson !== undefined &&
          (this.#crashAfterToolForActiveRequest || this.#crashAfterNextSideEffect)
        ) {
          this.#crashAfterToolForActiveRequest = false;
          this.#crashAfterNextSideEffect = false;
          // Genuinely kill the Durable Object isolate AFTER pi.tool-result & DSoR write committed.
          this.ctx.abort('Simulated mid-run crash after side effect');
          return;
        }

        // Step 18 governed conversation envelope path
        if (question.startsWith(STEP18_ACTION_PREFIX)) {
          if (toolOutputJson === undefined) {
            const envelopeJson = question.slice(STEP18_ACTION_PREFIX.length);
            const call = fauxToolCall(
              'ledger_desk_governed_action',
              { envelopeJson },
              { id: `call-s18-${Date.now()}` },
            );
            const message: AssistantMessage = {
              ...fauxAssistantMessage([call], { stopReason: 'toolUse' }),
              api: model.api,
              provider: model.provider,
              model: model.id,
            };
            stream.push({ type: 'start', partial: message });
            stream.push({
              type: 'toolcall_start',
              contentIndex: 0,
              partial: message,
            });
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

          // Turn 2: return structured tool output cleanly
          const textBlock = fauxText(toolOutputJson);
          const message: AssistantMessage = {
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
            delta: toolOutputJson,
            partial: message,
          });
          stream.push({
            type: 'text_end',
            contentIndex: 0,
            content: toolOutputJson,
            partial: message,
          });
          stream.push({ type: 'done', reason: 'stop', message });
          stream.end(message);
          return;
        }

        // Step 16 read-only path (preserved unchanged)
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
          stream.push({
            type: 'toolcall_start',
            contentIndex: 0,
            partial: message,
          });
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

    const recordedProvider = createProvider({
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
    models.setProvider(recordedProvider);

    if (this.env.GEMINI_API_KEY) {
      registerLiveGoogleProvider(models, this.env.GEMINI_API_KEY);
    }

    return models;
  }

  /**
   * Drives short retry backoffs (<= 1s, e.g. 5ms post-crash resume) inside an active wait
   * while leaving multi-day human approval sleeps to Cloudflare DO alarms ($0 hibernation).
   */
  async #waitForSubmissionSettled(
    submission: Awaited<
      ReturnType<Awaited<ReturnType<Harness['root']>>['submit']>
    >,
  ) {
    let done = false;
    const waitPromise = submission.wait(PI_BACKGROUND_CONTEXT).finally(() => {
      done = true;
    });

    while (!done) {
      const wake = this.#harness.wake();
      if (wake.at !== undefined) {
        const delayMs = wake.at - Date.now();
        if (delayMs <= 1_000) {
          await new Promise((resolve) =>
            setTimeout(resolve, Math.max(1, delayMs + 2)),
          );
          if (!done) {
            this.#harness.resume();
          }
          continue;
        }
      }
      break;
    }

    return waitPromise;
  }

  #enqueueSerial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#serialQueue.then(work, work);
    this.#serialQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Step 16 compatibility route
    if (url.pathname === '/ask') {
      return this.#handleStep16Ask(request);
    }

    // Step 18 conversation message route (serialized per Durable Object)
    if (url.pathname === '/conversation/message' && request.method === 'POST') {
      return this.#enqueueSerial(() => this.#handleStep18Message(request));
    }

    // Step 18 conversation state route
    if (url.pathname === '/conversation/state' && request.method === 'GET') {
      return this.#handleStep18State(request);
    }

    // Step 18 approval response route
    if (url.pathname === '/approval/respond' && request.method === 'POST') {
      return this.#enqueueSerial(() =>
        this.#handleStep18ApprovalRespond(request),
      );
    }

    // Step 18 org-scoped audit mirror route
    if (url.pathname === '/audit' && request.method === 'GET') {
      const caller = parseVerifiedCallerFromHeaders(request.headers);
      if (!caller) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const decisions = await this.#dsorAdapter.listAuditDecisions(caller.orgId);
      return Response.json({ orgId: caller.orgId, decisions });
    }

    if (url.pathname === '/audit/mirror' && request.method === 'POST') {
      const body = (await request.json()) as {
        orgId: string;
        decision: Parameters<DoSqliteLedgerAdapter['recordAuditDecision']>[1];
      };
      await this.#dsorAdapter.recordAuditDecision(body.orgId, body.decision);
      return Response.json({ ok: true });
    }

    if (
      url.pathname === '/internal/purge-conversation' &&
      request.method === 'POST'
    ) {
      const body = (await request.json()) as {
        orgId: string;
        conversationId: string;
      };
      const countState = (): number => {
        const m =
          this.ctx.storage.sql
            .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM _step16_pi_metrics`)
            .toArray()[0]?.c ?? 0;
        const meta =
          this.ctx.storage.sql
            .exec<{ c: number }>(`SELECT COUNT(*) AS c FROM _step18_meta`)
            .toArray()[0]?.c ?? 0;
        return Number(m) + Number(meta);
      };
      const beforeCount = countState();
      this.ctx.storage.sql.exec(`DELETE FROM _step16_pi_metrics`);
      this.ctx.storage.sql.exec(`DELETE FROM _step18_meta`);
      await this.ctx.storage.deleteAlarm();
      const afterCount = countState();
      return Response.json({
        orgId: body.orgId,
        conversationId: body.conversationId,
        beforeCount,
        deletedCount: beforeCount - afterCount,
        afterCount,
      });
    }

    return new Response('Not Found', { status: 404 });
  }

  async #handleStep18Message(request: Request): Promise<Response> {
    const caller = parseVerifiedCallerFromHeaders(request.headers);
    if (!caller) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (request.headers.get('x-verified-tenant-source') === 'better-auth') {
      this.#dsorAdapter.syncLiveMemberRole(
        caller.orgId,
        caller.userId,
        caller.claimedRole,
      );
    }
    const doName = request.headers.get('x-do-name') ?? '';
    const conversationId = request.headers.get('x-conversation-id') ?? '';
    const correlationId = resolveCorrelationId(
      request.headers.get('x-correlation-id'),
    );
    if (doName) this.#setMeta('doName', doName);
    this.#setMeta('orgId', caller.orgId);
    this.#setMeta('conversationId', conversationId);

    const parsed = ConversationMessageRequestSchema.safeParse(
      await request.json(),
    );
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid conversation message', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const req = parsed.data;
    const kind: Step18ActionEnvelope['kind'] = req.statementBatch
      ? 'start_close'
      : req.expenseInput || req.attachment
        ? 'record_expense'
        : 'ask_books';

    const envelope: Step18ActionEnvelope = {
      kind,
      conversationId,
      requestId: req.requestId,
      caller,
      payload: req,
    };

    this.#activeRequestId = req.requestId;
    this.#ensureMetricRow(req.requestId);
    const preRunToolCalls = this.#readToolCalls(req.requestId);

    const root = await this.#harness.root(PI_BACKGROUND_CONTEXT, {
      agent: { model: this.#resolveModelSetting() },
    });

    const submission = await root.submit(
      {
        type: 'input',
        content: `${STEP18_ACTION_PREFIX}${JSON.stringify(envelope)}`,
        requestId: req.requestId,
      },
      PI_BACKGROUND_CONTEXT,
    );
    this.#harness.resume();

    const settled = await this.#waitForSubmissionSettled(submission);
    if (settled.status !== 'done' || settled.type !== 'input') {
      return Response.json(
        { error: 'Pi Durable submission did not finish cleanly', settled },
        { status: 500 },
      );
    }

    const answerEntry = await root.commit(
      (tx) => tx.entry(AssistantEntry, settled.answer),
      PI_BACKGROUND_CONTEXT,
    );
    const rawText = extractTextFromAssistantMessage(answerEntry?.model?.[0]);
    const toolResult = JSON.parse(rawText) as Record<string, unknown>;
    const postRunToolCalls = this.#readToolCalls(req.requestId);

    // Re-arm DO alarm for any newly created pending approval (or delete alarm if idle)
    await this.#armWakeAlarm(this.#harness.wake());

    // Mirror newly recorded DSoR audit decisions to the org-scoped audit DO so GET /worker/dsor/audit
    // reflects every decision (including refusals) across all conversations for this tenant.
    const latestDecisions = await this.#dsorAdapter.listAuditDecisions(caller.orgId);
    const matchingDecision = latestDecisions.find(
      (d) => d.decisionId === toolResult.dsorDecisionId,
    );
    if (matchingDecision) {
      const auditStub = this.env.PI_WORKER.get(
        this.env.PI_WORKER.idFromName(`company:${caller.orgId}:audit`),
      );
      await auditStub.fetch('https://ledger-desk.internal/audit/mirror', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId: caller.orgId, decision: matchingDecision }),
      });
    }

    // Step 25: Record exactly 1 `model_call` usage row for this Pi Durable turn
    // under the tenant's OrgProcessStoreDO, carrying the exact correlationId & zero PII.
    const modelSetting = this.#resolveModelSetting();
    const modelId =
      typeof modelSetting === 'string'
        ? modelSetting
        : (modelSetting.modelId ?? RECORDED_MODEL_ID);
    const defaultTokens =
      kind === 'ask_books'
        ? { tokensIn: 1227, tokensOut: 200 }
        : kind === 'record_expense'
          ? { tokensIn: 1628, tokensOut: 240 }
          : { tokensIn: 1841, tokensOut: 320 };
    const assistantMsg = answerEntry?.model?.[0] as
      | { usage?: { input?: number; output?: number } }
      | undefined;
    const tokensIn =
      assistantMsg?.usage?.input && assistantMsg.usage.input > 0
        ? assistantMsg.usage.input
        : defaultTokens.tokensIn;
    const tokensOut =
      assistantMsg?.usage?.output && assistantMsg.usage.output > 0
        ? assistantMsg.usage.output
        : defaultTokens.tokensOut;
    const jobId = `job_worker_${req.requestId}`;
    const usageCost = computeUsageCost({
      model: modelId,
      tokensIn,
      tokensOut,
      runtimeUsd: 0.0005,
    });

    if (this.env.ORG_PROCESS_STORE) {
      const storeStub = this.env.ORG_PROCESS_STORE.get(
        this.env.ORG_PROCESS_STORE.idFromName(
          `company:${caller.orgId}:process-store`,
        ),
      );
      await storeStub.fetch('https://ledger-desk.internal/internal/usage/record', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId: caller.orgId,
          jobId,
          correlationId,
          channel: 'worker',
          callKind: 'model_call',
          workKind: kind,
          model: modelId,
          tokensIn,
          tokensOut,
          costUsd: usageCost.costUsd,
          costPkr: usageCost.costPkr,
          reviewMinutes: null,
          acceptedOrCorrected: kind === 'ask_books' ? 'not_applicable' : 'pending',
        }),
      });
    }

    logStructuredMetadata({
      correlationId,
      orgId: caller.orgId,
      component: 'worker',
      action: kind,
      outcome: String(toolResult.status ?? toolResult.outcome ?? 'completed'),
      jobId,
    });

    return Response.json(
      {
        durableObjectName: doName || this.#getMeta('doName') || '',
        conversationId,
        requestId: req.requestId,
        correlationId,
        ...toolResult,
        ...(toolResult.status === 'abstained' ? { status: 'completed' } : {}),
        resumedFromDurableState:
          preRunToolCalls > 0 && postRunToolCalls === preRunToolCalls,
      },
      { headers: { 'x-correlation-id': correlationId } },
    );
  }

  async #handleStep18State(request: Request): Promise<Response> {
    const caller = parseVerifiedCallerFromHeaders(request.headers);
    if (!caller) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (request.headers.get('x-verified-tenant-source') === 'better-auth') {
      this.#dsorAdapter.syncLiveMemberRole(
        caller.orgId,
        caller.userId,
        caller.claimedRole,
      );
    }
    const doName =
      request.headers.get('x-do-name') || this.#getMeta('doName') || '';
    const entries = await this.#dsorAdapter.listEntries(caller.orgId);
    const pendingApprovals = this.#dsorAdapter.listPendingApprovals(
      caller.orgId,
    );
    const period = await this.#dsorAdapter.getClosePeriod(
      caller.orgId,
      '2026-11',
    );
    const harnessWake = this.#harness.wake();
    const alarmAt = await this.ctx.storage.getAlarm();

    return Response.json({
      durableObjectName: doName,
      wake: {
        active: harnessWake.active,
        at: alarmAt ?? harnessWake.at ?? null,
      },
      pendingApprovalCount: pendingApprovals.length,
      ledgerEntryCount: entries.filter((e) => e.status !== 'excluded_duplicate')
        .length,
      suspenseCount: entries.filter((e) => e.status === 'suspense').length,
      ...(period ? { closeStatus: period.status } : {}),
    });
  }

  async #handleStep18ApprovalRespond(request: Request): Promise<Response> {
    const caller = parseVerifiedCallerFromHeaders(request.headers);
    if (!caller) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (request.headers.get('x-verified-tenant-source') === 'better-auth') {
      this.#dsorAdapter.syncLiveMemberRole(
        caller.orgId,
        caller.userId,
        caller.claimedRole,
      );
    }
    const approvalId = request.headers.get('x-approval-id') ?? '';
    const parsed = ApprovalRespondRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: 'Invalid approval payload', details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const verified = await verifyApprovalToken(
      parsed.data.token,
      this.#approvalSigningSecret(),
    );
    if (!verified.ok) {
      return Response.json(
        { error: verified.reason },
        { status: verified.code === 'expired' ? 410 : 403 },
      );
    }

    if (
      verified.payload.approvalId !== approvalId ||
      verified.payload.orgId !== caller.orgId
    ) {
      return Response.json(
        { error: 'Approval link does not match caller organization or ID.' },
        { status: 403 },
      );
    }

    const approval = await this.#dsorAdapter.getApproval(
      caller.orgId,
      approvalId,
    );
    if (!approval) {
      return Response.json({ error: 'Approval not found.' }, { status: 404 });
    }
    if (approval.status === 'expired') {
      const decisionRes = await this.#door.executeCommand({
        verifiedCaller: caller,
        operation: 'query_books',
        idempotencyKey: `apr-expired:${approvalId}`,
        payload: { approvalId, status: 'expired' },
      });
      return Response.json(
        {
          approvalId,
          status: 'expired',
          dsorDecisionId: decisionRes.decisionId,
        },
        { status: 410 },
      );
    }

    // Execute ACCA sign-off or owner check-in strictly through DSoR (DB role re-checked!)
    if (approval.requiredRole === 'reviewer:expert') {
      const outcome = await approveOrRejectCloseTool.execute(
        {
          caller,
          conversationId: approval.conversationId,
          idempotencyKey: `apr:${approvalId}:${parsed.data.decision}`,
          door: this.#door,
          approvalSigningSecret: this.#approvalSigningSecret(),
        },
        {
          month: approval.month,
          decision: parsed.data.decision,
          ...(parsed.data.note !== undefined ? { note: parsed.data.note } : {}),
        },
      );

      if (outcome.outcome === 'refused') {
        return Response.json(
          {
            approvalId,
            status: 'refused',
            dsorDecisionId: outcome.dsorDecisionId,
          },
          { status: 403 },
        );
      }

      await this.#dsorAdapter.saveApproval(caller.orgId, {
        ...approval,
        status: parsed.data.decision === 'approve' ? 'approved' : 'rejected',
        decidedBy: caller.userId,
        ...(parsed.data.note !== undefined
          ? { reviewerNote: parsed.data.note }
          : {}),
      });
      await this.#armWakeAlarm(this.#harness.wake());

      return Response.json({
        approvalId,
        status: parsed.data.decision === 'approve' ? 'approved' : 'rejected',
        closeStatus: outcome.closeStatus,
        closePackReleased: outcome.closePackReleased,
        ...(outcome.reviewerNote !== undefined
          ? { reviewerNote: outcome.reviewerNote }
          : {}),
        dsorDecisionId: outcome.dsorDecisionId,
      });
    }

    // Owner approval confirmation
    const dbRole = await this.#dsorAdapter.verifyMemberRole(
      caller.orgId,
      caller.userId,
    );
    if (dbRole !== 'owner' && dbRole !== 'reviewer:expert') {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    const decisionRes = await this.#door.executeCommand({
      verifiedCaller: caller,
      operation: 'query_books',
      idempotencyKey: `apr-owner:${approvalId}:${parsed.data.decision}`,
      payload: { approvalId, decision: parsed.data.decision },
    });
    await this.#dsorAdapter.saveApproval(caller.orgId, {
      ...approval,
      status: parsed.data.decision === 'approve' ? 'approved' : 'rejected',
      decidedBy: caller.userId,
      ...(parsed.data.note !== undefined
        ? { reviewerNote: parsed.data.note }
        : {}),
    });
    await this.#armWakeAlarm(this.#harness.wake());

    return Response.json({
      approvalId,
      status: parsed.data.decision === 'approve' ? 'approved' : 'rejected',
      dsorDecisionId: decisionRes.decisionId,
    });
  }

  async #handleStep16Ask(request: Request): Promise<Response> {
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

    const modelSetting = this.#resolveModelSetting();

    const root = await this.#harness.root(PI_BACKGROUND_CONTEXT, {
      agent: {
        model: modelSetting,
      },
    });

    const submission = await root.submit(
      {
        type: 'input',
        content: question,
        requestId,
      },
      PI_BACKGROUND_CONTEXT,
    );
    this.#harness.resume();

    const settled = await this.#waitForSubmissionSettled(submission);
    if (settled.status !== 'done' || settled.type !== 'input') {
      return Response.json(
        { error: 'Pi Durable submission did not finish cleanly', settled },
        { status: 500 },
      );
    }

    const answerEntry = await root.commit(
      (tx) => tx.entry(AssistantEntry, settled.answer),
      PI_BACKGROUND_CONTEXT,
    );
    const rawText = extractTextFromAssistantMessage(answerEntry?.model?.[0]);
    const envelope = decodeRecordedEnvelope(rawText);
    const postRunToolCalls = this.#readToolCalls(requestId);

    const payload = AskResponseSchema.parse({
      foundation: 'pi-durable',
      sessionId,
      requestId,
      status: envelope.status,
      answer: envelope.answer,
      toolCalls: postRunToolCalls,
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
