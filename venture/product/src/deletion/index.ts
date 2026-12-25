/**
 * Step 30: Conversation & Company Deletion Orchestrator With Lineage Proof & Append-Only Erasure
 * (`src/deletion/index.ts`).
 *
 * Security & Compliance Invariants:
 * - Admin-only (guarded by constant-time `PLATFORM_ADMIN_SECRET`).
 * - Never rewrites or deletes append-only SSoR `case_records` (`SSOR-APPEND-03`) or DSoR
 *   `dsor_audit_decisions` (`DSOR-AUDIT-08`); instead erases linked personal content and
 *   appends an immutable erasure record + deletion lineage proof.
 * - Lists honestly every external or platform store that cannot be deleted by Ledger Desk.
 */

import { z } from 'zod';
import type { Env } from '../contracts.js';
import { getApiKeyDirectory, getPlatformControl } from '../api/public-api.js';
import { getReviewDraftDO } from '../screens/review-draft-do.js';
import {
  MissingSecretError,
  missingSecretResponse,
  requireRuntimeSecret,
  timingSafeSecretEqual,
} from '../security/secrets.js';

export const DeleteConversationRequestSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    conversationId: z.string().trim().min(1).max(128),
    requestedBy: z.string().trim().min(1).max(128),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

export const DeleteCompanyRequestSchema = z
  .object({
    orgId: z.string().trim().min(1).max(128),
    conversationIds: z.array(z.string().trim().min(1).max(128)).max(200).default([]),
    userIds: z.array(z.string().trim().min(1).max(128)).max(200).default([]),
    requestedBy: z.string().trim().min(1).max(128),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

import {
  HONEST_NON_DELETABLE_LIMITS,
  type NotDeletedBoundary,
  type StoreDeletionVerification,
} from './limits.js';

export {
  HONEST_NON_DELETABLE_LIMITS,
  type NotDeletedBoundary,
  type StoreDeletionVerification,
};

export function authorizeDeletionAdmin(
  request: Request,
  env: Env,
): Response | null {
  let expected: string;
  try {
    expected = requireRuntimeSecret(env, 'PLATFORM_ADMIN_SECRET');
  } catch (err) {
    if (err instanceof MissingSecretError) {
      return missingSecretResponse();
    }
    throw err;
  }
  const provided = request.headers.get('x-platform-admin-secret')?.trim() ?? '';
  if (!provided || !timingSafeSecretEqual(provided, expected)) {
    return Response.json(
      { error: 'Unauthorized: valid x-platform-admin-secret required.' },
      { status: 401 },
    );
  }
  return null;
}

async function purgeR2PrefixForOrg(
  bucket: R2Bucket | undefined,
  orgId: string,
): Promise<{ beforeCount: number; deletedCount: number; afterCount: number }> {
  if (!bucket) {
    return { beforeCount: 0, deletedCount: 0, afterCount: 0 };
  }
  const prefixes = [`org:${orgId}:`, `org:${orgId}/`];
  const keysToDelete: string[] = [];

  for (const prefix of prefixes) {
    let cursor: string | undefined;
    do {
      const listed = await bucket.list({
        prefix,
        ...(cursor ? { cursor } : {}),
      });
      for (const obj of listed.objects) {
        keysToDelete.push(obj.key);
      }
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
  }

  const uniqueKeys = Array.from(new Set(keysToDelete));
  if (uniqueKeys.length > 0) {
    await bucket.delete(uniqueKeys);
  }

  // Re-list both prefixes to verify 0 objects remain
  let remaining = 0;
  for (const prefix of prefixes) {
    const check = await bucket.list({ prefix, limit: 10 });
    remaining += check.objects.length;
  }

  return {
    beforeCount: uniqueKeys.length,
    deletedCount: uniqueKeys.length - remaining,
    afterCount: remaining,
  };
}

export async function executeWorkerConversationDeletion(params: {
  readonly env: Env;
  readonly orgId: string;
  readonly conversationId: string;
  readonly requestedBy: string;
  readonly reason: string;
}): Promise<{
  readonly lineageId: string;
  readonly erasureRecordId: string;
  readonly orgId: string;
  readonly scope: 'conversation';
  readonly targetRef: string;
  readonly verified: boolean;
  readonly appendOnlyHistoryPreserved: boolean;
  readonly stores: readonly StoreDeletionVerification[];
  readonly notDeleted: readonly NotDeletedBoundary[];
}> {
  const { env, orgId, conversationId, requestedBy, reason } = params;
  const stores: StoreDeletionVerification[] = [];

  // 1. Purge PiLedgerWorker conversation DO
  const doName = `company:${orgId}:conversation:${conversationId}`;
  const piStub = env.PI_WORKER.get(env.PI_WORKER.idFromName(doName));
  const piRes = await piStub.fetch(
    'https://ledger-desk.internal/internal/purge-conversation',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orgId, conversationId }),
    },
  );
  const piBody = (await piRes.json()) as {
    beforeCount?: number;
    deletedCount?: number;
    afterCount?: number;
  };
  stores.push({
    store: `PiLedgerWorker(${doName})`,
    beforeCount: Number(piBody.beforeCount ?? 0),
    deletedCount: Number(piBody.deletedCount ?? 0),
    afterCount: Number(piBody.afterCount ?? 0),
    status: Number(piBody.beforeCount ?? 0) > 0 ? 'deleted' : 'verified_empty',
  });

  // 2. Append erasure record & lineage record in OrgProcessStoreDO without mutating append-only history
  const processStub = env.ORG_PROCESS_STORE!.get(
    env.ORG_PROCESS_STORE!.idFromName(`company:${orgId}:process-store`),
  );
  const eraseRes = await processStub.fetch(
    'https://ledger-desk.internal/internal/erasure/execute',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orgId,
        scope: 'conversation',
        targetRef: conversationId,
        requestedBy,
        reason,
        storesVerified: stores,
        notDeleted: HONEST_NON_DELETABLE_LIMITS,
      }),
    },
  );
  const eraseBody = (await eraseRes.json()) as {
    erasureRecordId: string;
    lineageId: string;
    appendOnlyHistoryPreserved: boolean;
    personalBeforeCount: number;
    personalAfterCount: number;
  };

  stores.push({
    store: 'OrgProcessStoreDO(ssor_dsor_personal_content)',
    beforeCount: eraseBody.personalBeforeCount,
    deletedCount: eraseBody.personalBeforeCount - eraseBody.personalAfterCount,
    afterCount: eraseBody.personalAfterCount,
    status: 'erased_personal_only',
  });

  const verified = stores.every((s) => s.afterCount === 0);

  return {
    lineageId: eraseBody.lineageId,
    erasureRecordId: eraseBody.erasureRecordId,
    orgId,
    scope: 'conversation',
    targetRef: conversationId,
    verified,
    appendOnlyHistoryPreserved: eraseBody.appendOnlyHistoryPreserved,
    stores,
    notDeleted: HONEST_NON_DELETABLE_LIMITS,
  };
}

export async function executeWorkerCompanyDeletion(params: {
  readonly env: Env;
  readonly orgId: string;
  readonly conversationIds: readonly string[];
  readonly userIds: readonly string[];
  readonly requestedBy: string;
  readonly reason: string;
}): Promise<{
  readonly lineageId: string;
  readonly erasureRecordId: string;
  readonly orgId: string;
  readonly scope: 'company';
  readonly targetRef: string;
  readonly verified: boolean;
  readonly appendOnlyHistoryPreserved: boolean;
  readonly r2DeletedCount: number;
  readonly whatsappUnlinkedCount: number;
  readonly stores: readonly StoreDeletionVerification[];
  readonly notDeleted: readonly NotDeletedBoundary[];
}> {
  const { env, orgId, conversationIds, userIds, requestedBy, reason } = params;
  const stores: StoreDeletionVerification[] = [];

  // 1. Purge R2 receipt objects under org:<orgId>: and org:<orgId>/
  const r2Result = await purgeR2PrefixForOrg(env.RECEIPTS_BUCKET, orgId);
  stores.push({
    store: `R2(RECEIPTS_BUCKET:org:${orgId}:*)`,
    beforeCount: r2Result.beforeCount,
    deletedCount: r2Result.deletedCount,
    afterCount: r2Result.afterCount,
    status: r2Result.beforeCount > 0 ? 'deleted' : 'verified_empty',
  });

  // 2. Purge tracked PiLedgerWorker conversation DOs + org audit DO
  for (const convId of conversationIds) {
    const doName = `company:${orgId}:conversation:${convId}`;
    const piStub = env.PI_WORKER.get(env.PI_WORKER.idFromName(doName));
    const piRes = await piStub.fetch(
      'https://ledger-desk.internal/internal/purge-conversation',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, conversationId: convId }),
      },
    );
    const piBody = (await piRes.json()) as {
      beforeCount?: number;
      deletedCount?: number;
      afterCount?: number;
    };
    stores.push({
      store: `PiLedgerWorker(${doName})`,
      beforeCount: Number(piBody.beforeCount ?? 0),
      deletedCount: Number(piBody.deletedCount ?? 0),
      afterCount: Number(piBody.afterCount ?? 0),
      status: Number(piBody.beforeCount ?? 0) > 0 ? 'deleted' : 'verified_empty',
    });
  }

  // 3. Purge ReviewDraftDO for every listed user in orgId
  if (env.REVIEW_DRAFT) {
    let draftBefore = 0;
    let draftAfter = 0;
    for (const userId of userIds) {
      const draftStub = getReviewDraftDO(env, orgId, userId);
      const dRes = await draftStub.fetch(
        'https://ledger-desk.internal/internal/draft/purge-org',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orgId, userId }),
        },
      );
      const dBody = (await dRes.json()) as {
        beforeCount?: number;
        afterCount?: number;
      };
      draftBefore += Number(dBody.beforeCount ?? 0);
      draftAfter += Number(dBody.afterCount ?? 0);
    }
    stores.push({
      store: `ReviewDraftDO(org:${orgId}:*)`,
      beforeCount: draftBefore,
      deletedCount: draftBefore - draftAfter,
      afterCount: draftAfter,
      status: draftBefore > 0 ? 'deleted' : 'verified_empty',
    });
  }

  // 4. Purge PlatformControlDO (memory, assignments, connectors, webhooks, deliveries, routing events)
  const platRes = await getPlatformControl(env, orgId).fetch(
    'https://ledger-desk.internal/internal/purge-org',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orgId }),
    },
  );
  const platBody = (await platRes.json()) as {
    beforeCount?: number;
    afterCount?: number;
  };
  stores.push({
    store: `PlatformControlDO(company:${orgId}:platform)`,
    beforeCount: Number(platBody.beforeCount ?? 0),
    deletedCount: Number(platBody.beforeCount ?? 0) - Number(platBody.afterCount ?? 0),
    afterCount: Number(platBody.afterCount ?? 0),
    status: Number(platBody.beforeCount ?? 0) > 0 ? 'deleted' : 'verified_empty',
  });

  // 5. Purge ApiKeyDirectoryDO (API keys + org-scoped rate-limit windows)
  const keyRes = await getApiKeyDirectory(env).fetch(
    'https://ledger-desk.internal/keys/purge-org',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orgId }),
    },
  );
  const keyBody = (await keyRes.json()) as {
    beforeCount?: number;
    afterCount?: number;
  };
  stores.push({
    store: `ApiKeyDirectoryDO(org:${orgId})`,
    beforeCount: Number(keyBody.beforeCount ?? 0),
    deletedCount: Number(keyBody.beforeCount ?? 0) - Number(keyBody.afterCount ?? 0),
    afterCount: Number(keyBody.afterCount ?? 0),
    status: Number(keyBody.beforeCount ?? 0) > 0 ? 'deleted' : 'verified_empty',
  });

  // 6. Purge CompanyCoordinatorDO
  if (env.COMPANY_COORDINATOR) {
    const coordStub = env.COMPANY_COORDINATOR.get(
      env.COMPANY_COORDINATOR.idFromName(`company:${orgId}:coordinator`),
    );
    const coordRes = await coordStub.fetch(
      'https://ledger-desk.internal/internal/purge-org',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId }),
      },
    );
    const coordBody = (await coordRes.json()) as {
      beforeCount?: number;
      afterCount?: number;
    };
    stores.push({
      store: `CompanyCoordinatorDO(company:${orgId}:coordinator)`,
      beforeCount: Number(coordBody.beforeCount ?? 0),
      deletedCount: Number(coordBody.beforeCount ?? 0) - Number(coordBody.afterCount ?? 0),
      afterCount: Number(coordBody.afterCount ?? 0),
      status: Number(coordBody.beforeCount ?? 0) > 0 ? 'deleted' : 'verified_empty',
    });
  }

  // 7. Purge AuthDoorDO (unlink WhatsApp numbers + link codes + processed msgs + org memberships/sessions)
  let whatsappUnlinkedCount = 0;
  if (env.AUTH_DOOR) {
    const authStub = env.AUTH_DOOR.get(
      env.AUTH_DOOR.idFromName('global:auth-door'),
    );
    const authRes = await authStub.fetch(
      'https://ledger-desk.internal/internal/org/purge',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId }),
      },
    );
    const authBody = (await authRes.json()) as {
      whatsappUnlinkedCount?: number;
      beforeCount?: number;
      afterCount?: number;
    };
    whatsappUnlinkedCount = Number(authBody.whatsappUnlinkedCount ?? 0);
    stores.push({
      store: `AuthDoorDO(whatsapp_links_and_org_memberships:${orgId})`,
      beforeCount: Number(authBody.beforeCount ?? 0),
      deletedCount: Number(authBody.beforeCount ?? 0) - Number(authBody.afterCount ?? 0),
      afterCount: Number(authBody.afterCount ?? 0),
      status: Number(authBody.beforeCount ?? 0) > 0 ? 'deleted' : 'verified_empty',
    });
  }

  // 8. Erase personal content & append immutable erasure + lineage record in OrgProcessStoreDO
  const processStub = env.ORG_PROCESS_STORE!.get(
    env.ORG_PROCESS_STORE!.idFromName(`company:${orgId}:process-store`),
  );
  const eraseRes = await processStub.fetch(
    'https://ledger-desk.internal/internal/erasure/execute',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        orgId,
        scope: 'company',
        targetRef: orgId,
        requestedBy,
        reason,
        storesVerified: stores,
        notDeleted: HONEST_NON_DELETABLE_LIMITS,
      }),
    },
  );
  const eraseBody = (await eraseRes.json()) as {
    erasureRecordId: string;
    lineageId: string;
    appendOnlyHistoryPreserved: boolean;
    personalBeforeCount: number;
    personalAfterCount: number;
  };

  stores.push({
    store: 'OrgProcessStoreDO(ssor_dsor_personal_content)',
    beforeCount: eraseBody.personalBeforeCount,
    deletedCount: eraseBody.personalBeforeCount - eraseBody.personalAfterCount,
    afterCount: eraseBody.personalAfterCount,
    status: 'erased_personal_only',
  });

  const verified = stores.every((s) => s.afterCount === 0);

  return {
    lineageId: eraseBody.lineageId,
    erasureRecordId: eraseBody.erasureRecordId,
    orgId,
    scope: 'company',
    targetRef: orgId,
    verified,
    appendOnlyHistoryPreserved: eraseBody.appendOnlyHistoryPreserved,
    r2DeletedCount: r2Result.deletedCount,
    whatsappUnlinkedCount,
    stores,
    notDeleted: HONEST_NON_DELETABLE_LIMITS,
  };
}
