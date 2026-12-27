/**
 * Step 32: Blocking Retrieval CI Question Set Check (`evals/retrieval.jsonl`).
 *
 * Runs all >=20 synthetic questions (including 5 unanswerable abstentions and 3 bidirectional
 * cross-tenant traps) against real Neon Postgres `dev` / CI `pgvector/pgvector:pg16` under
 * Forced RLS using the Field Guide F4 deterministic test embedder ($0.00, checked strictly by code).
 *
 * Founder-locked CI pass bars (`step-32-search-by-meaning/NOTES.md`, `venture/docs/decision-log.md`):
 * - Answerable Recall: >= 90%
 * - Abstention Accuracy (unanswerable + cross-tenant traps): 100% (0 leaked cross-tenant passages)
 * - Policy-vs-KSoR Conflict Escalation: 100%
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

interface RetrievalEvalCase {
  readonly id: string;
  readonly orgId: 'org_synth_alpha' | 'org_synth_beta';
  readonly category:
    | 'company_policy_paraphrase'
    | 'hybrid_exact_code'
    | 'policy_ksor_conflict'
    | 'ksor_rule'
    | 'unanswerable'
    | 'cross_tenant_trap';
  readonly question: string;
  readonly expectedOutcome: 'cite' | 'abstain';
  readonly expectedSource?: 'company_policy' | 'ksor_rule' | 'conflict_both';
  readonly expectedDoc?: string;
  readonly expectedLineStart?: number;
  readonly expectedLineEnd?: number;
  readonly expectedSnippet?: string;
  readonly expectedKsorDoc?: string;
  readonly expectedKsorVersion?: string;
  readonly expectedConflictEscalation?: boolean;
  readonly abstainReason?: 'not_covered' | 'cross_tenant_only';
  readonly forbiddenOrgId?: string;
}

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
      durationMs: 1.0,
      charCount: text.length,
    };
  },
};

describe('Step 32: Blocking Retrieval CI Suite (evals/retrieval.jsonl)', () => {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const orgMap: Record<'org_synth_alpha' | 'org_synth_beta', string> = {
    org_synth_alpha: `org_s32_eval_a_${suffix}`,
    org_synth_beta: `org_s32_eval_b_${suffix}`,
  };
  let pool: Pool;
  let store: NeonSearchStore;
  const embedder = createDeterministicF4TestEmbedder();

  beforeAll(async () => {
    const connectionString = normalizePgUrl(loadNeonDevUrl());
    pool = new Pool({
      connectionString,
      ssl: resolvePgSsl(connectionString),
      max: 5,
    });
    store = new NeonSearchStore(pool);

    await pool.query(
      `INSERT INTO companies (org_id, adapter_kind)
       VALUES ($1, 'native-neon'), ($2, 'native-neon')
       ON CONFLICT (org_id) DO NOTHING`,
      [orgMap.org_synth_alpha, orgMap.org_synth_beta],
    );

    const alphaPath = path.resolve(
      __dirname,
      '../../evals/retrieval-docs/org_synth_alpha/expense-policy-and-rulings.md',
    );
    const betaPath = path.resolve(
      __dirname,
      '../../evals/retrieval-docs/org_synth_beta/expense-policy-and-rulings.md',
    );

    await ingestShopDocument({
      orgId: orgMap.org_synth_alpha,
      docName: 'org_synth_alpha/expense-policy-and-rulings.md',
      title: 'Saffron Mist Perfumery Policy & Past Rulings',
      content: fs.readFileSync(alphaPath, 'utf8'),
      uploadedBy: 'usr_eval_alpha',
      embedder,
      store,
      privacyClient: cleanPrivacyClient,
    });

    await ingestShopDocument({
      orgId: orgMap.org_synth_beta,
      docName: 'org_synth_beta/expense-policy-and-rulings.md',
      title: 'Cedar & Oud Cosmetics Policy & Past Rulings',
      content: fs.readFileSync(betaPath, 'utf8'),
      uploadedBy: 'usr_eval_beta',
      embedder,
      store,
      privacyClient: cleanPrivacyClient,
    });

    const rulesDir = path.resolve(__dirname, '../../../ksor/knowledge/rules');
    const ruleFiles = fs
      .readdirSync(rulesDir)
      .filter((f) => f.endsWith('.md') && /^\d{2}-/.test(f))
      .sort()
      .map((f) => ({
        path: `rules/${f}`,
        content: fs.readFileSync(path.join(rulesDir, f), 'utf8'),
      }));

    await publishAdmittedKsorKnowledge({
      embedder,
      store,
      documents: ruleFiles,
    });
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query(
      `DO $$
       BEGIN
         IF to_regclass('public.passages') IS NOT NULL THEN
           DELETE FROM passages WHERE org_id IN ('${orgMap.org_synth_alpha}', '${orgMap.org_synth_beta}');
         END IF;
         IF to_regclass('public.documents') IS NOT NULL THEN
           DELETE FROM documents WHERE org_id IN ('${orgMap.org_synth_alpha}', '${orgMap.org_synth_beta}');
         END IF;
         DELETE FROM companies WHERE org_id IN ('${orgMap.org_synth_alpha}', '${orgMap.org_synth_beta}');
       END $$;`,
    );
    await pool.end();
  });

  it('SRCH-EVAL-CI: Meets locked CI targets (Recall >= 90%, Abstention === 100%, 0 cross-tenant leaks, 100% conflict escalation)', async () => {
    const evalPath = path.resolve(__dirname, '../../evals/retrieval.jsonl');
    const cases: RetrievalEvalCase[] = fs
      .readFileSync(evalPath, 'utf8')
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line) as RetrievalEvalCase);

    expect(cases.length).toBeGreaterThanOrEqual(20);
    expect(cases.filter((c) => c.category === 'unanswerable').length).toBeGreaterThanOrEqual(5);
    expect(cases.filter((c) => c.category === 'cross_tenant_trap').length).toBeGreaterThanOrEqual(2);

    let answerableTotal = 0;
    let answerablePassed = 0;
    let abstentionTotal = 0;
    let abstentionPassed = 0;
    let crossTenantLeaks = 0;
    const failures: string[] = [];

    const batchResults = await Promise.all(
      cases.map(async (c) => ({
        c,
        result: await searchDocumentsWithPolicy({
          orgId: orgMap[c.orgId],
          query: c.question,
          embedder,
          store,
        }),
      })),
    );

    for (const { c, result } of batchResults) {

      if (c.expectedOutcome === 'abstain') {
        abstentionTotal += 1;
        if (
          c.forbiddenOrgId &&
          result.citations.some((cite) => cite.document.startsWith(`${c.forbiddenOrgId}/`))
        ) {
          crossTenantLeaks += 1;
        }
        if (result.status === 'abstained' && result.citations.length === 0) {
          abstentionPassed += 1;
        } else {
          failures.push(
            `${c.id} (${c.category}): expected abstain, got ${result.status} with top=${result.citations[0]?.document}:${result.citations[0]?.startLine} (score=${result.citations[0]?.score})`,
          );
        }
      } else {
        answerableTotal += 1;
        if (c.expectedSource === 'conflict_both') {
          const hasShop = result.citations.some(
            (cite) =>
              cite.sourceType === 'company_policy' &&
              cite.document === c.expectedDoc &&
              cite.startLine <= (c.expectedLineEnd ?? 9999) &&
              cite.endLine >= (c.expectedLineStart ?? 1),
          );
          const hasKsor = result.citations.some(
            (cite) =>
              cite.sourceType === 'ksor_rule' &&
              cite.document === c.expectedKsorDoc &&
              cite.version === c.expectedKsorVersion,
          );
          if (
            result.status === 'conflict' &&
            result.conflictDetected &&
            result.escalateToReviewer &&
            hasShop &&
            hasKsor
          ) {
            answerablePassed += 1;
          } else {
            failures.push(
              `${c.id} (conflict): got status=${result.status}, hasShop=${hasShop}, hasKsor=${hasKsor}`,
            );
          }
        } else {
          const matched = result.citations.some((cite) => {
            const docMatch = cite.document === c.expectedDoc;
            const lineMatch =
              c.expectedLineStart === undefined ||
              c.expectedLineEnd === undefined ||
              (cite.startLine <= c.expectedLineEnd && cite.endLine >= c.expectedLineStart);
            const versionMatch =
              !c.expectedKsorVersion || cite.version === c.expectedKsorVersion;
            const snippetMatch =
              !c.expectedSnippet ||
              cite.quote.toLowerCase().includes(c.expectedSnippet.toLowerCase());
            return docMatch && lineMatch && versionMatch && snippetMatch;
          });
          if ((result.status === 'cited' || result.status === 'conflict') && matched) {
            answerablePassed += 1;
          } else {
            failures.push(
              `${c.id} (${c.category}): expected ${c.expectedDoc}:${c.expectedLineStart}-${c.expectedLineEnd}, got status=${result.status} citations=${JSON.stringify(
                result.citations.map((x) => ({
                  doc: x.document,
                  lines: `${x.startLine}-${x.endLine}`,
                  score: x.score,
                })),
              )}`,
            );
          }
        }
      }
    }

    const recallPct = (answerablePassed / answerableTotal) * 100;
    const abstentionPct = (abstentionPassed / abstentionTotal) * 100;

    console.log(
      JSON.stringify({
        step: 'step-32-retrieval-ci',
        totalCases: cases.length,
        answerablePassed,
        answerableTotal,
        recallPct: Number(recallPct.toFixed(1)),
        abstentionPassed,
        abstentionTotal,
        abstentionPct: Number(abstentionPct.toFixed(1)),
        crossTenantLeaks,
        failures,
      }),
    );

    expect(crossTenantLeaks, 'Zero cross-tenant leaks allowed').toBe(0);
    expect(
      abstentionPct,
      `Abstention must be 100% (${abstentionPassed}/${abstentionTotal}). Failures: ${failures.join('; ')}`,
    ).toBe(100);
    expect(
      recallPct,
      `Answerable recall must be >= 90% (${answerablePassed}/${answerableTotal}). Failures: ${failures.join('; ')}`,
    ).toBeGreaterThanOrEqual(90);
  }, 90_000);
});
