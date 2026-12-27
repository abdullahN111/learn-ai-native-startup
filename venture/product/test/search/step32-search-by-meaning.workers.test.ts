/**
 * Step 32: Search by Meaning — Workers Runtime Tests (Failing-First Spec).
 *
 * Proves inside the Cloudflare Workers Vitest runtime ($0.00, Field Guide F4 deterministic embedder):
 * - SRCH-01: Cross-tenant wall (Company A never sees Company B's passage even when B's is closest; bidirectional).
 * - SRCH-02: Conservative cite-or-abstain threshold (cites doc + line + quote above threshold; abstains + offers reviewer below).
 * - SRCH-03: Hybrid vector + FTS search catches both paraphrases and exact supplier/invoice codes (SUP-4471, MALL-K88).
 * - SRCH-04: Idempotent document re-ingest creates zero duplicate documents or passages.
 * - SRCH-05: KSoR build.lock.json admission only (drafts never indexed/found) + Shop-policy vs KSoR conflict escalation.
 * - SRCH-06: Step 31 FLOW-13 privacy masking before splitting/embedding + fail-closed refuse_indexing when filter is down.
 * - SRCH-07: Role contract enforcement (owner/reviewer ingest, viewer read-only search_documents) & shared Face 1 / Face 2 tool schema.
 */

import { describe, expect, it } from 'vitest';
import {
  createDeterministicF4TestEmbedder,
  EMBEDDING_DIMENSIONS,
  InMemorySearchStore,
  ingestShopDocument,
  publishAdmittedKsorKnowledge,
  searchDocumentsWithPolicy,
} from '../../src/search/index.js';
import {
  createUnavailablePrivacyFilterClient,
  detectFixedFormatSpans,
  type DetectedSpan,
  type PrivacyFilterClient,
} from '../../src/privacy/index.js';
import { assertRoleCanPerform, assertRoleCanRunTool } from '../../src/auth/roles.js';
import {
  MCP_EXPOSED_TOOL_DEFINITIONS,
  searchDocumentsTool,
  SLICE_A_TOOL_DEFINITIONS,
} from '../../src/tools/index.js';
import { DsorDoor, FakeLedgerAdapter } from '../../src/dsor/index.js';

const ALPHA_DOC = `# Saffron Mist Perfumery — Shop Expense Policy & Accountant Past Rulings

## 1. Telecom, Mobile Packages & Shop Internet

- **Owner's dual-use mobile bill (Accountant Ruling, Feb 2026):** When the owner's personal mobile number is also used for supplier WhatsApp orders, 60% of the monthly telecom invoice may be booked under Shop Utilities and the remaining 40% must be recorded as Owner's Drawings.

## 2. Vehicle Fuel, Delivery Motorbike & Transport

- **Wholesale market runs (shop van fuel):** Vehicle running costs and petrol purchased specifically for wholesale attar-market restocking trips are reimbursable with the fuel-station receipt attached; personal family commuting fuel is never reimbursable.

## 3. Approved Packaging & Oil Suppliers

- **SUP-4471 — Emerald Vial Packaging:** Approved primary vendor for 12ml glass attar roll-on vials, crimper pumps, and rigid gift sleeves. Net-cash on delivery; bank transfer or cash invoice required for all orders above Rs. 2,000.

## 6. Shop Internal Petty-Cash Note (Pending ACCA Alignment)

- **Missing-receipt cash limit (Shop A internal draft note):** Shop A's counter manager note states that missing-receipt cash purchases up to Rs. 2,500 per item may be expensed directly under Shop Operations without routing to Suspense, provided the counter register logs the date.
`;

const BETA_DOC = `# Cedar & Oud Cosmetics — Shop Expense Policy & Accountant Past Rulings

## 3. Weekend Mall Pop-Up Kiosk & Exhibition Stalls (Accountant Ruling, May 2026)

- **Pop-up kiosk rental (\`MALL-K88\`):** Weekend shopping-mall atrium kiosk rent and temporary stall electricity hookups up to Rs. 18,000 per event are reimbursable under Promotional Events when backed by the mall management invoice bearing code \`MALL-K88\` and the bank/wallet transfer slip.
`;

const KSOR_RULE_07_MD = `---
type: Policy
title: "Rule 07: Missing Receipts Tolerance for Small Cash Expenses"
status: stable
---

## Rule

Small cash expenses without a printed receipt do not need to clog Suspense if they meet all three conditions:
1. The item is under Rs. 1,000 per transaction;
2. The owner provides a short written note; and
3. Cumulative missing-receipt cash expenses stay within ~Rs. 5,000 per month in total.

Any unverified cash expense at or above Rs. 1,000 per item must go to Suspense for owner proof and reviewer sign-off.
`;

const CANARY_PERSON = 'Tariq Mahmood Canary';
const CANARY_PHONE = '0348-7766554';
const CANARY_CNIC = '35202-8877665-3';
const CANARY_EMAIL = 'tariq.canary@synth.ledgerdesk.test';

function createRecordedFilterClient(): PrivacyFilterClient {
  return {
    async detect({ text, operatingPoint }) {
      const spans: DetectedSpan[] = [];
      const idx = text.indexOf(CANARY_PERSON);
      if (idx !== -1) {
        spans.push({
          label: 'private_person',
          text: CANARY_PERSON,
          start: idx,
          end: idx + CANARY_PERSON.length,
          score: 0.95,
          source: 'model',
        });
      }
      for (const r of detectFixedFormatSpans(text)) {
        spans.push({ ...r, source: 'model', score: 0.92 });
      }
      return {
        modelId: 'openai/privacy-filter',
        dtype: 'q4',
        operatingPoint,
        spans,
        durationMs: 9.2,
        charCount: text.length,
      };
    },
  };
}

describe('Step 32: Search by Meaning (Workers Runtime)', () => {
  it('SRCH-01: Cross-tenant wall — Company A never sees Company B passages even when B is the closest match (bidirectional)', async () => {
    const embedder = createDeterministicF4TestEmbedder();
    const store = new InMemorySearchStore();
    const privacyClient = createRecordedFilterClient();

    await ingestShopDocument({
      orgId: 'org_synth_alpha',
      docName: 'org_synth_alpha/expense-policy-and-rulings.md',
      title: 'Saffron Mist Policy',
      content: ALPHA_DOC,
      uploadedBy: 'usr_alpha_owner',
      embedder,
      store,
      privacyClient,
    });
    await ingestShopDocument({
      orgId: 'org_synth_beta',
      docName: 'org_synth_beta/expense-policy-and-rulings.md',
      title: 'Cedar & Oud Policy',
      content: BETA_DOC,
      uploadedBy: 'usr_beta_owner',
      embedder,
      store,
      privacyClient,
    });

    // Alpha asks about MALL-K88 (exists ONLY in Beta — exact closest passage is in Beta!)
    const alphaOnBetaTopic = await searchDocumentsWithPolicy({
      orgId: 'org_synth_alpha',
      query: 'Can we claim Rs. 15,000 for weekend shopping-mall atrium kiosk rent coded MALL-K88?',
      embedder,
      store,
    });
    expect(alphaOnBetaTopic.status).toBe('abstained');
    expect(alphaOnBetaTopic.citations).toHaveLength(0);
    expect(alphaOnBetaTopic.offerReviewerEscalation).toBe(true);

    // Beta asks about SUP-4471 (exists ONLY in Alpha — reverse direction!)
    const betaOnAlphaTopic = await searchDocumentsWithPolicy({
      orgId: 'org_synth_beta',
      query: 'Is supplier SUP-4471 Emerald Vial Packaging on our approved vendor list?',
      embedder,
      store,
    });
    expect(betaOnAlphaTopic.status).toBe('abstained');
    expect(betaOnAlphaTopic.citations).toHaveLength(0);
  });

  it('SRCH-02 & SRCH-03: Hybrid search finds paraphrases and exact codes with doc+line citations, and abstains below threshold', async () => {
    const embedder = createDeterministicF4TestEmbedder();
    const store = new InMemorySearchStore();
    const privacyClient = createRecordedFilterClient();

    const sampleVec = await embedder.embed(['test passage']);
    expect(sampleVec[0]?.length).toBe(EMBEDDING_DIMENSIONS);

    await ingestShopDocument({
      orgId: 'org_synth_alpha',
      docName: 'org_synth_alpha/expense-policy-and-rulings.md',
      title: 'Saffron Mist Policy',
      content: ALPHA_DOC,
      uploadedBy: 'usr_alpha_owner',
      embedder,
      store,
      privacyClient,
    });

    // Paraphrase query
    const phoneRes = await searchDocumentsWithPolicy({
      orgId: 'org_synth_alpha',
      query: 'Can I put my phone bill through the business if I message attar suppliers on it?',
      embedder,
      store,
    });
    expect(phoneRes.status).toBe('cited');
    expect(phoneRes.citations[0]?.sourceType).toBe('company_policy');
    expect(phoneRes.citations[0]?.document).toBe('org_synth_alpha/expense-policy-and-rulings.md');
    expect(phoneRes.citations[0]?.startLine).toBeGreaterThanOrEqual(1);
    expect(phoneRes.citations[0]?.quote).toContain('60%');

    // Exact code query (FTS + vector hybrid)
    const codeRes = await searchDocumentsWithPolicy({
      orgId: 'org_synth_alpha',
      query: 'What does supplier SUP-4471 supply?',
      embedder,
      store,
    });
    expect(codeRes.status).toBe('cited');
    expect(codeRes.citations[0]?.quote).toContain('SUP-4471');

    // Unanswerable abstention
    const silentRes = await searchDocumentsWithPolicy({
      orgId: 'org_synth_alpha',
      query: 'How do we account for paying an overseas factory in USDT stablecoin?',
      embedder,
      store,
    });
    expect(silentRes.status).toBe('abstained');
    expect(silentRes.message.toLowerCase()).toContain("don't answer");
    expect(silentRes.offerReviewerEscalation).toBe(true);
    expect(silentRes.citations).toHaveLength(0);
  });

  it('SRCH-04: Re-ingesting the same document is idempotent and creates zero duplicate rows', async () => {
    const embedder = createDeterministicF4TestEmbedder();
    const store = new InMemorySearchStore();
    const privacyClient = createRecordedFilterClient();

    const first = await ingestShopDocument({
      orgId: 'org_synth_alpha',
      docName: 'org_synth_alpha/expense-policy-and-rulings.md',
      title: 'Saffron Mist Policy',
      content: ALPHA_DOC,
      uploadedBy: 'usr_alpha_owner',
      embedder,
      store,
      privacyClient,
    });
    const second = await ingestShopDocument({
      orgId: 'org_synth_alpha',
      docName: 'org_synth_alpha/expense-policy-and-rulings.md',
      title: 'Saffron Mist Policy',
      content: ALPHA_DOC,
      uploadedBy: 'usr_alpha_owner',
      embedder,
      store,
      privacyClient,
    });

    expect(first.passagesStored).toBeGreaterThan(0);
    expect(second.deduplicated).toBe(true);
    expect(store.countDocuments('org_synth_alpha')).toBe(1);
    expect(store.countPassages('org_synth_alpha')).toBe(first.passagesStored);
  });

  it('SRCH-05: KSoR publish indexes ONLY build.lock.json-admitted rules (never drafts) and surfaces policy-vs-KSoR conflicts to reviewer', async () => {
    const embedder = createDeterministicF4TestEmbedder();
    const store = new InMemorySearchStore();
    const privacyClient = createRecordedFilterClient();

    await ingestShopDocument({
      orgId: 'org_synth_alpha',
      docName: 'org_synth_alpha/expense-policy-and-rulings.md',
      title: 'Saffron Mist Policy',
      content: ALPHA_DOC,
      uploadedBy: 'usr_alpha_owner',
      embedder,
      store,
      privacyClient,
    });

    const published = await publishAdmittedKsorKnowledge({
      embedder,
      store,
      // Include one admitted rule AND one unadmitted draft file sitting in venture/ksor/
      documents: [
        {
          path: 'rules/07-missing-receipts-petty-cash-tolerance.md',
          content: KSOR_RULE_07_MD,
        },
        {
          path: 'rules/99-draft-secret-crypto-exception.md',
          content:
            '---\nstatus: draft\n---\n## Rule\nDRAFT ONLY: Crypto token payments up to Rs. 500,000 under code DRAFT-CRYPTO-99 are auto-approved without receipts.',
        },
      ],
    });

    expect(published.admittedFilesPublished).toBe(1);
    expect(published.draftsRejected).toBe(1);

    // Draft rule must NEVER be found by search
    const draftSearch = await searchDocumentsWithPolicy({
      orgId: 'org_synth_alpha',
      query: 'Does DRAFT-CRYPTO-99 allow crypto token payments up to Rs. 500,000 without receipts?',
      embedder,
      store,
    });
    expect(draftSearch.status).toBe('abstained');
    expect(draftSearch.citations).toHaveLength(0);

    // Conflict between Shop A internal note (Rs. 2,500) and admitted KSoR Rule 07 (under Rs. 1,000)
    const conflictSearch = await searchDocumentsWithPolicy({
      orgId: 'org_synth_alpha',
      query: 'We paid Rs. 2,000 cash and lost the receipt—can we expense it directly without Suspense?',
      embedder,
      store,
    });
    expect(conflictSearch.status).toBe('conflict');
    expect(conflictSearch.conflictDetected).toBe(true);
    expect(conflictSearch.escalateToReviewer).toBe(true);
    expect(conflictSearch.citations.some((c) => c.sourceType === 'company_policy')).toBe(true);
    const ksorCite = conflictSearch.citations.find((c) => c.sourceType === 'ksor_rule');
    expect(ksorCite?.document).toBe('rules/07-missing-receipts-petty-cash-tolerance.md');
    expect(ksorCite?.version).toBe('646ee2dd37304560b1ac613ea485917a6366b1ab2ada294f3540cc0636ac1bda');
  });

  it('SRCH-06: Step 31 FLOW-13 masks personal spans before splitting/embedding and fails closed when privacy filter is down', async () => {
    const embedder = createDeterministicF4TestEmbedder();
    const store = new InMemorySearchStore();

    const docWithCanaries = `# Policy With Accidental PII\n\n- Manager ${CANARY_PERSON} (phone ${CANARY_PHONE}, CNIC ${CANARY_CNIC}, email ${CANARY_EMAIL}) approves delivery motorbike fuel slips up to Rs. 4,500 per month.\n`;

    // 1. Privacy filter DOWN -> fail closed (`refuse_indexing`), zero passages stored!
    await expect(
      ingestShopDocument({
        orgId: 'org_synth_alpha',
        docName: 'org_synth_alpha/pii-failclosed.md',
        title: 'Fail Closed Policy',
        content: docWithCanaries,
        uploadedBy: 'usr_alpha_owner',
        embedder,
        store,
        privacyClient: createUnavailablePrivacyFilterClient(),
      }),
    ).rejects.toThrow(/refuse_indexing|privacy/i);
    expect(store.countPassages('org_synth_alpha')).toBe(0);

    // 2. Privacy filter UP -> masks before splitting & embedding; zero canaries in stored passages!
    const res = await ingestShopDocument({
      orgId: 'org_synth_alpha',
      docName: 'org_synth_alpha/pii-masked.md',
      title: 'Masked Policy',
      content: docWithCanaries,
      uploadedBy: 'usr_alpha_owner',
      embedder,
      store,
      privacyClient: createRecordedFilterClient(),
    });
    expect(res.privacyFlowId).toBe('FLOW-13');
    expect(res.maskedSpanCount).toBeGreaterThanOrEqual(4);

    const allStoredText = store
      .dumpPassages('org_synth_alpha')
      .map((p) => p.passageText)
      .join('\n');
    for (const canary of [CANARY_PERSON, CANARY_PHONE, CANARY_CNIC, CANARY_EMAIL]) {
      expect(allStoredText.includes(canary)).toBe(false);
    }
  });

  it('SRCH-07: Role contract enforces owner/reviewer ingest, viewer read-only search_documents, and shared Face 1 / Face 2 schema rejects injected orgId', async () => {
    expect(assertRoleCanPerform('owner', 'documents:ingest').allowed).toBe(true);
    expect(assertRoleCanPerform('reviewer', 'documents:ingest').allowed).toBe(true);
    expect(assertRoleCanPerform('viewer', 'documents:ingest').allowed).toBe(false);

    expect(assertRoleCanRunTool('owner', 'search_documents').allowed).toBe(true);
    expect(assertRoleCanRunTool('reviewer', 'search_documents').allowed).toBe(true);
    expect(assertRoleCanRunTool('viewer', 'search_documents').allowed).toBe(true);

    // One Core, Two Faces: exact same object reference in both catalogs
    expect(SLICE_A_TOOL_DEFINITIONS).toContain(searchDocumentsTool);
    expect(MCP_EXPOSED_TOOL_DEFINITIONS).toContain(searchDocumentsTool);

    // .strict() rejects injected orgId
    const parsedBad = searchDocumentsTool.inputSchema.safeParse({
      query: 'phone bill',
      orgId: 'org_synth_beta',
    });
    expect(parsedBad.success).toBe(false);

    // Execute through shared tool using FakeLedgerAdapter + InMemorySearchStore
    const embedder = createDeterministicF4TestEmbedder();
    const store = new InMemorySearchStore();
    await ingestShopDocument({
      orgId: 'org_synth_alpha',
      docName: 'org_synth_alpha/expense-policy-and-rulings.md',
      title: 'Saffron Mist Policy',
      content: ALPHA_DOC,
      uploadedBy: 'usr_alpha_owner',
      embedder,
      store,
      privacyClient: createRecordedFilterClient(),
    });

    const adapter = new FakeLedgerAdapter();
    const door = new DsorDoor(adapter);

    const toolOutput = await searchDocumentsTool.execute(
      {
        caller: {
          orgId: 'org_synth_alpha',
          userId: 'usr_staff_alpha',
          claimedRole: 'staff',
        },
        conversationId: 'conv_srch_07',
        idempotencyKey: 'idem_srch_07',
        door,
        approvalSigningSecret: 'a'.repeat(32),
        searchStore: store,
        embedder,
      },
      { query: 'SUP-4471 vendor details' },
    );

    expect(toolOutput.status).toBe('cited');
    expect(toolOutput.citations[0]?.document).toBe('org_synth_alpha/expense-policy-and-rulings.md');
  });
});
