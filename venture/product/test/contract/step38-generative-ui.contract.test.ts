/**
 * Step 38 Contract Tests — Generative UI Approved Parts, Static XSS Safety & 20-Intent Eval Gate.
 *
 * Verifies at $0.00 (zero live LLM calls):
 * - GENUI-CONTRACT-01: `evals/intents.jsonl` has 20 valid intents (incl. >= 3 no-screen intents) covering all 5 approved parts and all 10 fixed queries.
 * - GENUI-CONTRACT-02: Deterministic intent eval passes >= 17 / 20 with 100% no-screen suppression, and sabotaging descriptions causes the gate to fail.
 * - GENUI-CONTRACT-03: Zero `dangerouslySetInnerHTML`, zero `.innerHTML =`, zero `eval(`, zero `window.openai`, and zero direct `pg` imports in Step 38 dashboard source files (`DashboardParts.tsx`, `dashboard-app-entry.tsx`, `show-dashboard.ts`).
 * - GENUI-CONTRACT-04: `venture/product/docs/parts.md` documents all 5 approved parts, all 10 fixed queries (incl. `inflow_channel_comparison`), and Promptfoo config loads `evals/intents.jsonl` alongside `evals/connector.jsonl`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  APPROVED_DASHBOARD_PARTS,
  APPROVED_DASHBOARD_QUERIES,
  DASHBOARD_PARTS_CATALOG,
} from '../../src/screens/dashboard-types.js';
import {
  evaluateIntentSuite,
  IntentEvalCaseSchema,
  STEP38_INTENT_GATE_POLICY,
  type IntentEvalCase,
} from '../../src/mcp/intent-eval.js';
import { MCP_EXPOSED_TOOL_DEFINITIONS } from '../../src/tools/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');

function loadIntentCases(): IntentEvalCase[] {
  const jsonlPath = path.join(productRoot, 'evals/intents.jsonl');
  expect(fs.existsSync(jsonlPath)).toBe(true);
  const lines = fs
    .readFileSync(jsonlPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((line, idx) => {
    const res = IntentEvalCaseSchema.safeParse(JSON.parse(line));
    expect(
      res.success,
      `Invalid intents.jsonl case on line ${idx + 1}: ${res.success ? '' : res.error.message}`,
    ).toBe(true);
    return res.data!;
  });
}

describe('Step 38: Generative UI Contract, Static Safety & Intent Eval Gate', () => {
  it('GENUI-CONTRACT-01: evals/intents.jsonl has 20 valid intents (incl. 3 no-screen) covering all 5 approved parts and all 10 fixed queries', () => {
    const cases = loadIntentCases();
    expect(cases.length).toBe(20);
    expect(new Set(cases.map((c) => c.id)).size).toBe(20);

    const noScreen = cases.filter((c) => !c.expectScreen);
    expect(noScreen.length).toBeGreaterThanOrEqual(3);

    const coveredParts = new Set(cases.flatMap((c) => c.expectedParts));
    for (const part of APPROVED_DASHBOARD_PARTS) {
      expect(coveredParts.has(part), `Missing intent covering part "${part}"`).toBe(
        true,
      );
    }

    const coveredQueries = new Set(cases.flatMap((c) => c.expectedQueries ?? []));
    for (const query of APPROVED_DASHBOARD_QUERIES) {
      expect(
        coveredQueries.has(query),
        `Missing intent covering fixed query "${query}"`,
      ).toBe(true);
    }
  });

  it('GENUI-CONTRACT-02: deterministic intent eval passes >= 17/20 (100% no-screen suppression) and fails when tool/part descriptions are sabotaged', () => {
    const cases = loadIntentCases();
    const showDashTool = MCP_EXPOSED_TOOL_DEFINITIONS.find(
      (t) => t.name === 'show_dashboard',
    );
    expect(showDashTool).toBeDefined();

    const report = evaluateIntentSuite(cases, showDashTool!.description);
    expect(report.total).toBe(20);
    expect(report.passed).toBeGreaterThanOrEqual(
      STEP38_INTENT_GATE_POLICY.minPassedCases,
    );
    expect(report.noScreenPassed).toBe(report.noScreenTotal);
    expect(report.gate.passed).toBe(true);

    // Sabotaging part descriptions must cause the gate to fail honestly
    const sabotagedCatalog = DASHBOARD_PARTS_CATALOG.map((entry) => ({
      ...entry,
      description: 'Legacy deprecated unused UI component.',
    }));
    const broken = evaluateIntentSuite(
      cases,
      showDashTool!.description,
      sabotagedCatalog,
    );
    expect(broken.gate.passed).toBe(false);
    expect(broken.passed).toBeLessThan(STEP38_INTENT_GATE_POLICY.minPassedCases);
  });

  it('GENUI-CONTRACT-03: Step 38 source files contain zero unsafe DOM sinks, zero window.openai, and zero direct pg imports', () => {
    const filesToCheck = [
      'src/screens/DashboardParts.tsx',
      'src/screens/dashboard-app-entry.tsx',
      'src/tools/show-dashboard.ts',
    ];
    for (const rel of filesToCheck) {
      const fullPath = path.join(productRoot, rel);
      const code = fs.readFileSync(fullPath, 'utf8');
      expect(code, `${rel} must not use dangerouslySetInnerHTML`).not.toContain(
        'dangerouslySetInnerHTML',
      );
      expect(code, `${rel} must not assign .innerHTML`).not.toMatch(
        /\.\s*innerHTML\s*=/,
      );
      expect(code, `${rel} must not call eval()`).not.toMatch(/\beval\s*\(/);
      expect(code, `${rel} must not use window.openai`).not.toContain(
        'window.openai',
      );
      expect(code, `${rel} must not import pg directly`).not.toMatch(
        /from\s+['"]pg['"]/,
      );
    }
  });

  it('GENUI-CONTRACT-04: docs/parts.md documents all 5 parts & 10 queries and Promptfoo connector suite includes intents.jsonl', () => {
    const partsDoc = fs.readFileSync(
      path.join(productRoot, 'docs/parts.md'),
      'utf8',
    );
    for (const part of APPROVED_DASHBOARD_PARTS) {
      expect(partsDoc).toContain(part);
    }
    for (const query of APPROVED_DASHBOARD_QUERIES) {
      expect(partsDoc).toContain(query);
    }

    const pfTests = fs.readFileSync(
      path.join(productRoot, 'evals/connector/promptfoo-tests.mjs'),
      'utf8',
    );
    expect(pfTests).toContain('intents.jsonl');
    expect(pfTests).toContain('show_dashboard');
  });
});
