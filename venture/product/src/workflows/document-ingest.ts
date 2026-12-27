/**
 * Step 32: `DocumentIngestWorkflow` — Dedicated Cloudflare Workflow for Idempotent
 * Background Shop Policy & Accountant Ruling Ingestion.
 *
 * Runs alongside `MonthlyCloseWorkflow` (founder decision `2026-12-27`, `Who Decided: Me`):
 * 1. Re-verifies actor role (`owner` or `reviewer` only via `documents:ingest`; denies `viewer`).
 * 2. Runs Step 31 `FLOW-13` privacy masking (`broad`, fail-closed `refuse_indexing`) BEFORE
 *    splitting and embedding.
 * 3. Embeds passages via Cloudflare Workers AI `bge-m3` (`env.AI`) when bound, or the
 *    Field Guide F4 deterministic test embedder in local CI (`$0.00`).
 * 4. Upserts `documents` + `passages` idempotently into tenant-scoped Neon Postgres (or
 *    tenant DO store in local Workers dev), producing zero duplicates on re-ingest.
 */

import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from 'cloudflare:workers';
import type { Env } from '../contracts.js';
import {
  assertRoleCanPerform,
  type OrganizationRole,
} from '../auth/roles.js';
import { resolvePgSsl } from '../dsor/pg-ssl.js';
import {
  createHttpPrivacyFilterClient,
  createUnavailablePrivacyFilterClient,
} from '../privacy/index.js';
import {
  createDeterministicF4TestEmbedder,
  createWorkersAiBgeM3Embedder,
  ingestShopDocument,
  NeonSearchStore,
} from '../search/index.js';
import {
  logStructuredMetadata,
  resolveCorrelationId,
} from '../usage/correlation.js';

export interface DocumentIngestWorkflowParams {
  readonly orgId: string;
  readonly userId: string;
  readonly docName: string;
  readonly title: string;
  readonly content: string;
  readonly correlationId?: string;
}

export interface DocumentIngestWorkflowOutput {
  readonly status: 'indexed' | 'deduplicated' | 'refused_role' | 'refused_privacy';
  readonly orgId: string;
  readonly docName: string;
  readonly documentId?: string;
  readonly passagesStored: number;
  readonly maskedSpanCount: number;
  readonly reason?: string;
}

export class DocumentIngestWorkflow extends WorkflowEntrypoint<
  Env,
  DocumentIngestWorkflowParams
> {
  async #recheckActorAuthority(
    orgId: string,
    userId: string,
  ): Promise<{ readonly allowed: boolean; readonly liveRole: OrganizationRole | null }> {
    if (!userId || !this.env.AUTH_DOOR) {
      return { allowed: false, liveRole: null };
    }
    const authStub = this.env.AUTH_DOOR.get(
      this.env.AUTH_DOOR.idFromName('global:auth-door'),
    );
    const res = await authStub.fetch(
      'https://ledger-desk.internal/internal/member-role',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, userId }),
      },
    );
    if (!res.ok) return { allowed: false, liveRole: null };
    const data = (await res.json()) as { role?: OrganizationRole | null };
    const liveRole = data.role ?? null;
    const perm = assertRoleCanPerform(liveRole, 'documents:ingest');
    return { allowed: perm.allowed, liveRole };
  }

  override async run(
    event: WorkflowEvent<DocumentIngestWorkflowParams>,
    step: WorkflowStep,
  ): Promise<DocumentIngestWorkflowOutput> {
    const params = event.payload;
    const correlationId = resolveCorrelationId(params.correlationId);

    const authCheck = await step.do('verify_actor_and_role', async () => {
      return this.#recheckActorAuthority(params.orgId, params.userId);
    });

    if (!authCheck.allowed) {
      logStructuredMetadata({
        orgId: params.orgId,
        correlationId,
        component: 'workflow',
        action: 'document_ingest_refused_role',
        outcome: 'refused',
      });
      return {
        status: 'refused_role',
        orgId: params.orgId,
        docName: params.docName,
        passagesStored: 0,
        maskedSpanCount: 0,
        reason: `Forbidden: role "${authCheck.liveRole ?? 'none'}" cannot perform documents:ingest.`,
      };
    }

    const ingestResult = await step.do(
      'mask_split_embed_and_store_flow13',
      async (): Promise<DocumentIngestWorkflowOutput> => {
        const privacyClient = this.env.PRIVACY_FILTER_URL
          ? createHttpPrivacyFilterClient({ baseUrl: this.env.PRIVACY_FILTER_URL })
          : createUnavailablePrivacyFilterClient();

        const embedder = this.env.AI
          ? createWorkersAiBgeM3Embedder(this.env.AI)
          : createDeterministicF4TestEmbedder();

        const connStr =
          this.env.HYPERDRIVE?.connectionString ?? this.env.DATABASE_URL;
        if (!connStr) {
          return {
            status: 'refused_privacy',
            orgId: params.orgId,
            docName: params.docName,
            passagesStored: 0,
            maskedSpanCount: 0,
            reason:
              'Neon database binding (HYPERDRIVE or DATABASE_URL) is not configured for DocumentIngestWorkflow.',
          };
        }

        const pgMod = await import('pg');
        const pool = new pgMod.Pool({
          connectionString: connStr,
          ssl: resolvePgSsl(connStr),
          max: 1,
        });

        try {
          const store = new NeonSearchStore(pool);
          const result = await ingestShopDocument({
            orgId: params.orgId,
            docName: params.docName,
            title: params.title,
            content: params.content,
            uploadedBy: params.userId,
            embedder,
            store,
            privacyClient,
          });
          return {
            status: result.deduplicated ? 'deduplicated' : 'indexed',
            orgId: params.orgId,
            docName: params.docName,
            documentId: result.documentId,
            passagesStored: result.passagesStored,
            maskedSpanCount: result.maskedSpanCount,
          };
        } catch (err) {
          return {
            status: 'refused_privacy',
            orgId: params.orgId,
            docName: params.docName,
            passagesStored: 0,
            maskedSpanCount: 0,
            reason: err instanceof Error ? err.message : String(err),
          };
        } finally {
          await pool.end();
        }
      },
    );

    logStructuredMetadata({
      orgId: params.orgId,
      correlationId,
      component: 'workflow',
      action: 'document_ingest_completed',
      outcome: ingestResult.status,
    });

    return ingestResult;
  }
}
