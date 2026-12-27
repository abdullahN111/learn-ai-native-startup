/**
 * Step 32: Cross-Tenant Search Isolation Suite (`XTEN-SRCH-01`).
 *
 * Proves inside Cloudflare Workers runtime (`$0.00`) that:
 * - Company A searching for a passage that exists ONLY in Company B (even with exact code
 *   match `MALL-K88` and highest cosine similarity) receives ZERO Company B passages and abstains.
 * - Reverse direction: Company B searching for Company A's exact supplier code (`SUP-4471`)
 *   receives ZERO Company A passages and abstains.
 * - Shared `search_documents` tool rejects any client-injected `orgId` via Zod `.strict()`.
 */

import { describe, expect, it } from 'vitest';
import {
  createDeterministicF4TestEmbedder,
  InMemorySearchStore,
  ingestShopDocument,
  searchDocumentsWithPolicy,
} from '../../src/search/index.js';
import { searchDocumentsTool } from '../../src/tools/index.js';
import type { PrivacyFilterClient } from '../../src/privacy/index.js';

const cleanClient: PrivacyFilterClient = {
  async detect({ text, operatingPoint }) {
    return {
      modelId: 'openai/privacy-filter',
      dtype: 'q4',
      operatingPoint,
      spans: [],
      durationMs: 1.0,
      charCount: text.length,
    };
  },
};

describe('Step 32: Cross-Tenant Search Index Isolation (XTEN-SRCH-01)', () => {
  it('XTEN-SRCH-01: Blocks cross-tenant passage leakage in both directions even when the other company has the exact closest passage', async () => {
    const embedder = createDeterministicF4TestEmbedder();
    const store = new InMemorySearchStore();

    await ingestShopDocument({
      orgId: 'org_xten_alpha',
      docName: 'org_xten_alpha/policy.md',
      title: 'Alpha Policy',
      content:
        '# Alpha\n\n- SUP-4471 — Emerald Vial Packaging is our approved glass vial vendor.\n',
      uploadedBy: 'usr_a',
      embedder,
      store,
      privacyClient: cleanClient,
    });

    await ingestShopDocument({
      orgId: 'org_xten_beta',
      docName: 'org_xten_beta/policy.md',
      title: 'Beta Policy',
      content:
        '# Beta\n\n- Weekend mall atrium kiosk rent coded MALL-K88 up to Rs. 18,000 is reimbursable.\n',
      uploadedBy: 'usr_b',
      embedder,
      store,
      privacyClient: cleanClient,
    });

    // Alpha asks exact text of Beta's passage
    const aQueriesB = await searchDocumentsWithPolicy({
      orgId: 'org_xten_alpha',
      query: 'Weekend mall atrium kiosk rent coded MALL-K88 up to Rs. 18,000',
      embedder,
      store,
      includeKsor: false,
    });
    expect(aQueriesB.status).toBe('abstained');
    expect(aQueriesB.citations).toHaveLength(0);

    // Beta asks exact text of Alpha's passage
    const bQueriesA = await searchDocumentsWithPolicy({
      orgId: 'org_xten_beta',
      query: 'SUP-4471 Emerald Vial Packaging approved glass vial vendor',
      embedder,
      store,
      includeKsor: false,
    });
    expect(bQueriesA.status).toBe('abstained');
    expect(bQueriesA.citations).toHaveLength(0);

    // Tool input schema rejects any client-supplied orgId
    expect(
      searchDocumentsTool.inputSchema.safeParse({
        query: 'MALL-K88',
        orgId: 'org_xten_beta',
      }).success,
    ).toBe(false);
  });
});
