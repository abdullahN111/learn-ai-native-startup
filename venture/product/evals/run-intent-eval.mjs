/**
 * Step 38 Deterministic 20-Intent Eval Runner (`evals/run-intent-eval.mjs`).
 *
 * Zero live LLM calls ($0.00 cost). Loads all 20 intents from `evals/intents.jsonl`
 * (including 3 no-screen intents) and evaluates them against the REAL compiled
 * `show_dashboard` tool description and `DASHBOARD_PARTS_CATALOG`.
 *
 * Enforces Step 38 testing targets:
 * - Overall score >= 17 / 20 (85%)
 * - No-screen suppression = 100% (3 / 3)
 *
 * Writes a dated report to `.wrangler/step38-intents-eval-YYYY-MM-DD.json` (gitignored)
 * and exits non-zero (1) whenever the gate fails.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');

const builtCatalogPath = path.join(
  productRoot,
  '.wrangler/mcp-tools-catalog.mjs',
);
const builtIntentEvalPath = path.join(
  productRoot,
  '.wrangler/intent-eval.mjs',
);

if (!fs.existsSync(builtCatalogPath) || !fs.existsSync(builtIntentEvalPath)) {
  throw new Error(
    'Missing compiled bundles in .wrangler/. Run via "npm --prefix venture/product run eval:intents".',
  );
}

const { MCP_EXPOSED_TOOL_DEFINITIONS } = await import(
  pathToFileURL(builtCatalogPath).href
);
const {
  IntentEvalCaseSchema,
  evaluateIntentSuite,
  STEP38_INTENT_GATE_POLICY,
} = await import(pathToFileURL(builtIntentEvalPath).href);

const showDashTool = MCP_EXPOSED_TOOL_DEFINITIONS.find(
  (t) => t.name === 'show_dashboard',
);
if (!showDashTool) {
  throw new Error('show_dashboard tool not found in MCP_EXPOSED_TOOL_DEFINITIONS.');
}

const jsonlPath = path.join(productRoot, 'evals/intents.jsonl');
const rawLines = fs
  .readFileSync(jsonlPath, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);

const cases = rawLines.map((line, idx) => {
  const parsed = IntentEvalCaseSchema.safeParse(JSON.parse(line));
  if (!parsed.success) {
    throw new Error(
      `Invalid case on line ${idx + 1} of evals/intents.jsonl: ${parsed.error.message}`,
    );
  }
  return parsed.data;
});

const report = evaluateIntentSuite(cases, showDashTool.description);
const dateStamp = new Date().toISOString().slice(0, 10);
const outPath = path.join(
  productRoot,
  `.wrangler/step38-intents-eval-${dateStamp}.json`,
);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      date: dateStamp,
      mode: 'deterministic-local-intent-eval',
      liveLlmCalls: 0,
      costUsd: 0,
      policy: STEP38_INTENT_GATE_POLICY,
      ...report,
    },
    null,
    2,
  ),
);

console.log(
  '=== Step 38 Generative UI Intent Eval (Deterministic Local Gate — Zero Live LLM Calls, $0.00) ===',
);
console.log(
  `Overall Score: ${report.passed} / ${report.total} (${(report.overallScore * 100).toFixed(1)}%, target >= ${STEP38_INTENT_GATE_POLICY.minPassedCases} / ${STEP38_INTENT_GATE_POLICY.minTotalCases})`,
);
console.log(
  `No-Screen Suppression: ${report.noScreenPassed} / ${report.noScreenTotal} (target 100%)`,
);

for (const r of report.results) {
  const mark = r.passed ? 'PASS' : 'MISS';
  console.log(
    `[${mark}] ${r.id} (${r.role}) screen=${r.actualScreen}/${r.expectScreen} parts=[${r.chosenParts.join(',')}] expected=[${r.expectedParts.join(',')}]`,
  );
  if (!r.passed) {
    console.log(`       Reason: ${r.reason}`);
    if (r.proposedDescriptionFix) {
      console.log(`       Fix:    ${r.proposedDescriptionFix}`);
    }
  }
}

console.log(`\nDated report written: ${path.relative(productRoot, outPath)}`);
console.log(`Release Gate: ${report.gate.passed ? 'PASS' : 'BLOCKED'}`);

if (!report.gate.passed) {
  for (const reason of report.gate.reasons) {
    console.error(`  GATE BLOCK: ${reason}`);
  }
  process.exitCode = 1;
}
