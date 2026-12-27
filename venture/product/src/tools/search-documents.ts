/**
 * Step 32: Shared `search_documents` Tool (One Core, Both Faces).
 *
 * Defined ONCE here and exported identically to Face 1 (Pi Durable Worker) and Face 2
 * (`/mcp` connector for Claude & ChatGPT). Never trusts `orgId` from input (`.strict()`).
 * Searches both the customer's own uploaded shop policies/rulings (under Forced RLS) and
 * Ledger Desk's `ksor build`-admitted expert rules (`knowledge_passages`), citing source +
 * line/version, surfacing conflicts to the reviewer, or abstaining cleanly below threshold.
 */

import { z } from 'zod';
import {
  createDeterministicF4TestEmbedder,
  InMemorySearchStore,
  searchDocumentsWithPolicy,
  type SearchDocumentsResponse,
} from '../search/index.js';
import { createUntrustedEnvelope } from './untrusted.js';
import type { SliceAToolDefinition } from './types.js';

export const SearchDocumentsInputSchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(2, 'Pass a policy or accounting rule question to search.')
      .max(500),
    topK: z.number().int().min(1).max(8).optional(),
  })
  .strict();

export type SearchDocumentsInput = z.infer<typeof SearchDocumentsInputSchema>;

export interface SearchDocumentsToolOutput extends SearchDocumentsResponse {
  readonly untrustedData: true;
  readonly dataBoundaryNotice: string;
  readonly shopCode: string;
}

export const searchDocumentsTool: SliceAToolDefinition<
  typeof SearchDocumentsInputSchema,
  SearchDocumentsToolOutput
> = {
  name: 'search_documents',
  description:
    'Read-only semantic and keyword search over this shop\'s uploaded expense policies, past accountant rulings, approved supplier codes (e.g. SUP-4471, MALL-K88), and Ledger Desk\'s expert-approved KSoR rules. Returns cited document, line range, and version—or abstains plainly when the documents do not answer. Use ONLY for policy/rule/vendor-approval document questions—NOT for numerical ledger spend totals, period comparisons, or cash balances (use ask_books), NOT for overall close status (use query_monthly_close_summary), NOT for Suspense items (use list_open_questions), and NOT for recording expenses (use record_expense).',
  inputSchema: SearchDocumentsInputSchema,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
  },
  requiredRoles: ['owner', 'reviewer', 'viewer', 'staff', 'reviewer:expert'],
  async execute(ctx, input) {
    // Pass through the governed DSoR door to verify identity, tenant, and books:read authority
    await ctx.door.executeCommand({
      verifiedCaller: ctx.caller,
      operation: 'query_books',
      idempotencyKey: `${ctx.idempotencyKey}:search_documents`,
      payload: { queryLength: input.query.length },
    });

    const store = ctx.searchStore ?? new InMemorySearchStore();
    const embedder = ctx.embedder ?? createDeterministicF4TestEmbedder();

    const searchResult = await searchDocumentsWithPolicy({
      orgId: ctx.caller.orgId,
      query: input.query,
      embedder,
      store,
      topK: input.topK ?? 3,
    });

    return {
      ...createUntrustedEnvelope(),
      shopCode: ctx.caller.orgId,
      ...searchResult,
    };
  },
};
