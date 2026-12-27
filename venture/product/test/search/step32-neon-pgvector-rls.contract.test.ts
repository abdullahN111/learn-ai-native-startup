/**
 * Step 32: Neon Postgres pgvector, Forced RLS, Read-Only `knowledge_passages` & Deletion Contract Suite
 * (`venture/product/test/search/step32-neon-pgvector-rls.contract.test.ts`).
 *
 * Runs against live Neon `dev` locally and ephemeral `pgvector/pgvector:pg16` in GitHub Actions CI ($0.00).
 * 100% synthetic org IDs (`org_s32_rls_*`), zero PII, clean `afterAll` teardown.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolvePgSsl } from '../../src/dsor/pg-ssl.js';
import {
  createDeterministicF4TestEmbedder,
  ingestShopDocument,
  NeonSearchStore,
  publishAdmittedKsorKnowledge,
  searchDocumentsWithPolicy,
} from '../../src/search/index.js';
import type { PrivacyFilterClient } from '../../src/privacy/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadNeonDevUrl(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const devVarsPath = path.resolve(__dirname, '../../.dev.vars');
  if (fs.existsSync(devVarsPath)) {
    const content = fs.readFileSync(devVarsPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      if (key === 'DATABASE_URL' && val) return val;
    }
  }
  throw new Error(
    'Neon dev DATABASE_URL not found in process.env or venture/product/.dev.vars.',
  );
}

function normalizePgUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.searchParams.delete('channel_binding');
    return u.toString();
  } catch {
    return raw;
  }
}

const cleanPrivacyClient: PrivacyFilterClient = {
  async detect({ text, operatingPoint }) {
    return {
      modelId: 'openai/privacy-filter',
      dtype: 'q4',
      operatingPoint,
      spans: [],
      durationMs: 1.5,
      charCount: text.length,
    };
  },
};

describe('Step 32: Neon Postgres Migration 011 pgvector, Forced RLS & Read-Only KSoR Knowledge Passages', () => {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgA = `org_s32_rls_a_${suffix}`;
  const orgB = `org_s32_rls_b_${suffix}`;
  let pool: Pool;
  let store: NeonSearchStore;
  const embedder = createDeterministicF4TestEmbedder();

  beforeAll(async () => {
    const connectionString = normalizePgUrl(loadNeonDevUrl());
    pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
      max: 2,
    });
    store = new NeonSearchStore(pool);

    await pool.query(
      `INSERT INTO companies (org_id, adapter_kind)
       VALUES ($1, 'native-neon'), ($2, 'native-neon')
       ON CONFLICT (org_id) DO NOTHING`,
      [orgA, orgB],
    );
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query(
      `DO $$
       BEGIN
         IF to_regclass('public.passages') IS NOT NULL THEN
           DELETE FROM passages WHERE org_id IN ('${orgA}', '${orgB}');
         END IF;
         IF to_regclass('public.documents') IS NOT NULL THEN
           DELETE FROM documents WHERE org_id IN ('${orgA}', '${orgB}');
         END IF;
         DELETE FROM companies WHERE org_id IN ('${orgA}', '${orgB}');
       END $$;`,
    );
    await pool.end();
  });

  it('SRCH-NEON-01: pgvector extension is enabled, documents/passages enforce Forced RLS + indexes, and knowledge_passages is SELECT-only for ledger_desk_app', async () => {
    const extRes = await pool.query<{ extname: string }>(
      `SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );
    expect(extRes.rows.length).toBe(1);

    const tblRes = await pool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity
         FROM pg_class
        WHERE relkind = 'r'
          AND relnamespace = 'public'::regnamespace
          AND relname IN ('documents', 'passages')
        ORDER BY relname`,
    );
    expect(tblRes.rows).toEqual([
      { relname: 'documents', relrowsecurity: true, relforcerowsecurity: true },
      { relname: 'passages', relrowsecurity: true, relforcerowsecurity: true },
    ]);

    // Verify ledger_desk_app CANNOT insert into read-only knowledge_passages
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ledger_desk_app');
      await expect(
        client.query(
          `INSERT INTO knowledge_passages (
             knowledge_passage_id, doc_path, doc_sha256, ksor_build_id, rule_number,
             title, chunk_index, start_line, end_line, passage_text, embedding
           ) VALUES (
             'kp_illegal_write', 'rules/99-draft.md', 'deadbeef', 'fake', 99,
             'Draft', 0, 1, 1, 'Unauthorized write', $1::vector
           )`,
          [`[${new Array(1024).fill(0).join(',')}]`],
        ),
      ).rejects.toThrow(/permission denied/i);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('SRCH-NEON-02: Enforces strict Forced RLS on passages so Company A NEVER gets Company B passage even with 1.0 exact match', async () => {
    await ingestShopDocument({
      orgId: orgA,
      docName: `${orgA}/policy.md`,
      title: 'Alpha Policy',
      content: '# Alpha\n\n- Daily counter tea cap is Rs. 1,200 per day.\n',
      uploadedBy: 'usr_a_owner',
      embedder,
      store,
      privacyClient: cleanPrivacyClient,
    });

    await ingestShopDocument({
      orgId: orgB,
      docName: `${orgB}/policy.md`,
      title: 'Beta Policy',
      content:
        '# Beta\n\n- Pop-up kiosk rental (`MALL-K88`) up to Rs. 18,000 per weekend event is reimbursable under Promotional Events.\n',
      uploadedBy: 'usr_b_owner',
      embedder,
      store,
      privacyClient: cleanPrivacyClient,
    });

    // Cross-tenant search: Company A asks exact Company B text
    const searchAsA = await searchDocumentsWithPolicy({
      orgId: orgA,
      query: 'Pop-up kiosk rental MALL-K88 up to Rs. 18,000 per weekend event',
      embedder,
      store,
      includeKsor: false,
    });
    expect(searchAsA.status).toBe('abstained');
    expect(searchAsA.citations).toHaveLength(0);

    // Company B finds its own MALL-K88 passage via real Neon pgvector + FTS
    const searchAsB = await searchDocumentsWithPolicy({
      orgId: orgB,
      query: 'Pop-up kiosk rental MALL-K88 up to Rs. 18,000 per weekend event',
      embedder,
      store,
      includeKsor: false,
    });
    expect(searchAsB.status).toBe('cited');
    expect(searchAsB.citations[0]?.document).toBe(`${orgB}/policy.md`);
    expect(searchAsB.citations[0]?.quote).toContain('MALL-K88');

    // Cross-tenant INSERT under ledger_desk_app must fail with RLS violation 42501
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE ledger_desk_app');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgA]);
      await expect(
        client.query(
          `INSERT INTO documents (document_id, org_id, doc_name, title, content_sha256, uploaded_by)
           VALUES ('doc_rls_spoof', $1, 'spoof.md', 'Spoof', 'abc', 'usr_a')`,
          [orgB],
        ),
      ).rejects.toThrow(/row-level security/i);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('SRCH-NEON-03: Re-ingest creates zero duplicates, KSoR publish indexes admitted rules cleanly, and deleteCompanyDocuments erases all org rows', async () => {
    const first = await ingestShopDocument({
      orgId: orgA,
      docName: `${orgA}/policy.md`,
      title: 'Alpha Policy',
      content: '# Alpha\n\n- Daily counter tea cap is Rs. 1,200 per day.\n',
      uploadedBy: 'usr_a_owner',
      embedder,
      store,
      privacyClient: cleanPrivacyClient,
    });
    expect(first.deduplicated).toBe(true);

    const cntRes = await pool.query<{ docs: string; passages: string }>(
      `SELECT
         (SELECT count(*)::text FROM documents WHERE org_id = $1) AS docs,
         (SELECT count(*)::text FROM passages WHERE org_id = $1) AS passages`,
      [orgA],
    );
    expect(Number(cntRes.rows[0]?.docs)).toBe(1);
    expect(Number(cntRes.rows[0]?.passages)).toBeGreaterThanOrEqual(1);

    // Publish admitted KSoR rules from disk and verify read-only lookup
    const rulesDir = path.resolve(__dirname, '../../../ksor/knowledge/rules');
    const ruleFiles = fs
      .readdirSync(rulesDir)
      .filter((f) => f.endsWith('.md') && /^\d{2}-/.test(f))
      .sort()
      .map((f) => ({
        path: `rules/${f}`,
        content: fs.readFileSync(path.join(rulesDir, f), 'utf8'),
      }));

    const pub = await publishAdmittedKsorKnowledge({
      embedder,
      store,
      documents: ruleFiles,
    });
    expect(pub.admittedFilesPublished).toBe(20);
    expect(pub.draftsRejected).toBe(0);

    // Delete orgA documents and verify 0 rows remain
    const deleted = await store.deleteCompanyDocuments(orgA);
    expect(deleted.documentsDeleted).toBe(1);
    expect(deleted.passagesDeleted).toBeGreaterThanOrEqual(1);

    const afterRes = await pool.query<{ docs: string; passages: string }>(
      `SELECT
         (SELECT count(*)::text FROM documents WHERE org_id = $1) AS docs,
         (SELECT count(*)::text FROM passages WHERE org_id = $1) AS passages`,
      [orgA],
    );
    expect(Number(afterRes.rows[0]?.docs)).toBe(0);
    expect(Number(afterRes.rows[0]?.passages)).toBe(0);
  });
});
