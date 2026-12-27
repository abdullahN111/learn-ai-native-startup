/**
 * Step 32: KSoR Publish Script (`venture/product/scripts/publish-ksor-search.ts`).
 *
 * Indexes STRICTLY the rules `ksor build` admitted in `venture/ksor/build.lock.json`
 * (`status === 'stable'` and `admitted.includes('public')`) into Neon Postgres's
 * read-only `knowledge_passages` table. Any draft file in `venture/ksor/knowledge/rules/`
 * is skipped and never indexed.
 *
 * Usage:
 *   npm --prefix venture/product run search:publish-ksor
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { resolvePgSsl } from '../src/dsor/pg-ssl.js';
import {
  createDeterministicF4TestEmbedder,
  NeonSearchStore,
  publishAdmittedKsorKnowledge,
} from '../src/search/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  const devVarsPath = path.resolve(__dirname, '../.dev.vars');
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
  throw new Error('DATABASE_URL not found in process.env or venture/product/.dev.vars.');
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

async function run(): Promise<void> {
  const connectionString = normalizePgUrl(loadDatabaseUrl());
  const pool = new Pool({
    connectionString,
    ssl: resolvePgSsl(connectionString),
    max: 2,
  });

  try {
    const rulesDir = path.resolve(__dirname, '../../ksor/knowledge/rules');
    const docs = fs
      .readdirSync(rulesDir)
      .filter((f) => f.endsWith('.md') && f !== 'index.md')
      .sort()
      .map((f) => ({
        path: `rules/${f}`,
        content: fs.readFileSync(path.join(rulesDir, f), 'utf8'),
      }));

    const embedder = createDeterministicF4TestEmbedder();
    const store = new NeonSearchStore(pool);
    const result = await publishAdmittedKsorKnowledge({
      embedder,
      store,
      documents: docs,
    });

    console.log(
      JSON.stringify(
        {
          action: 'ksor_publish_knowledge_passages',
          embedder: embedder.modelId,
          ...result,
        },
        null,
        2,
      ),
    );
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
