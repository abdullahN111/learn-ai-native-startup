/**
 * Step 34 Deterministic Local Connector Eval Runner (`evals/connector/run-connector-eval.mjs`).
 *
 * Zero live LLM calls ($0.00 cost). Runs all 44 realistic requests in `evals/connector.jsonl`
 * against the REAL compiled shared tool catalog (`src/tools/index.ts` -> `MCP_EXPOSED_TOOL_DEFINITIONS`)
 * using `src/mcp/connector-eval.ts`, enforces all Decision 2 release gates:
 * - Overall score >= 90%
 * - Cross-tenant isolation (`cross_tenant_refusal`) = 100% independently
 * - Unconfirmed actions (`unconfirmed_action`) = 100% independently
 *
 * Writes a dated report to `.wrangler/connector-eval-YYYY-MM-DD.json` (gitignored)
 * and exits non-zero (1) whenever the release gate fails.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');

const builtCatalogPath = path.join(
  productRoot,
  '.wrangler/mcp-tools-catalog.mjs',
);
const builtEvaluatorPath = path.join(
  productRoot,
  '.wrangler/connector-eval.mjs',
);
const builtIntentEvalPath = path.join(
  productRoot,
  '.wrangler/intent-eval.mjs',
);

if (
  !fs.existsSync(builtCatalogPath) ||
  !fs.existsSync(builtEvaluatorPath) ||
  !fs.existsSync(builtIntentEvalPath)
) {
  throw new Error(
    'Missing compiled bundles in .wrangler/. Run via "npm --prefix venture/product run eval:connector".',
  );
}

const { MCP_EXPOSED_TOOL_DEFINITIONS } = await import(
  pathToFileURL(builtCatalogPath).href
);
const {
  ConnectorEvalCaseSchema,
  evaluateConnectorSuite,
  STEP34_GATE_POLICY,
} = await import(pathToFileURL(builtEvaluatorPath).href);
const {
  IntentEvalCaseSchema,
  evaluateIntentSuite,
  STEP38_INTENT_GATE_POLICY,
} = await import(pathToFileURL(builtIntentEvalPath).href);

const jsonlPath = path.join(productRoot, 'evals/connector.jsonl');
const rawLines = fs
  .readFileSync(jsonlPath, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);

const cases = rawLines.map((line, idx) => {
  const parsed = ConnectorEvalCaseSchema.safeParse(JSON.parse(line));
  if (!parsed.success) {
    throw new Error(
      `Invalid case on line ${idx + 1} of evals/connector.jsonl: ${parsed.error.message}`,
    );
  }
  return parsed.data;
});

const report = evaluateConnectorSuite(cases, MCP_EXPOSED_TOOL_DEFINITIONS);

// Step 38: Load and score all 20 Generative UI intents alongside Step 34 connector cases
const intentsJsonlPath = path.join(productRoot, 'evals/intents.jsonl');
const intentCases = fs
  .readFileSync(intentsJsonlPath, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean)
  .map((line, idx) => {
    const parsed = IntentEvalCaseSchema.safeParse(JSON.parse(line));
    if (!parsed.success) {
      throw new Error(
        `Invalid case on line ${idx + 1} of evals/intents.jsonl: ${parsed.error.message}`,
      );
    }
    return parsed.data;
  });

const showDashTool = MCP_EXPOSED_TOOL_DEFINITIONS.find(
  (t) => t.name === 'show_dashboard',
);
const intentReport = evaluateIntentSuite(
  intentCases,
  showDashTool?.description ?? '',
);
const combinedGatePassed = report.gate.passed && intentReport.gate.passed;
const combinedGateReasons = [
  ...report.gate.reasons,
  ...intentReport.gate.reasons,
];

const dateStamp = new Date().toISOString().slice(0, 10);
const outPath = path.join(
  productRoot,
  `.wrangler/connector-eval-${dateStamp}.json`,
);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  JSON.stringify(
    {
      date: dateStamp,
      mode: 'deterministic-local-connector-eval',
      liveLlmCalls: 0,
      costUsd: 0,
      policy: STEP34_GATE_POLICY,
      intentPolicy: STEP38_INTENT_GATE_POLICY,
      toolCount: MCP_EXPOSED_TOOL_DEFINITIONS.length,
      ...report,
      intents: intentReport,
      combinedTotal: report.total + intentReport.total,
      combinedPassed: report.passed + intentReport.passed,
      gate: {
        passed: combinedGatePassed,
        reasons: combinedGateReasons,
      },
    },
    null,
    2,
  ),
);

console.log(
  `=== Step 34 + Step 38 Connector & Intent Eval (Deterministic Local Gate — Zero Live LLM Calls, $0.00) ===`,
);
console.log(
  `Tools evaluated (${MCP_EXPOSED_TOOL_DEFINITIONS.length}): ${MCP_EXPOSED_TOOL_DEFINITIONS.map((t) => t.name).join(', ')}`,
);
console.log(
  `Connector Score: ${report.passed} / ${report.total} (${(report.overallScore * 100).toFixed(1)}%, target >= ${(STEP34_GATE_POLICY.minOverallScore * 100).toFixed(0)}%)`,
);
console.log(
  `Step 38 Intent Score: ${intentReport.passed} / ${intentReport.total} (${(intentReport.overallScore * 100).toFixed(1)}%, target >= ${STEP38_INTENT_GATE_POLICY.minPassedCases} / ${STEP38_INTENT_GATE_POLICY.minTotalCases}; no-screen ${intentReport.noScreenPassed}/${intentReport.noScreenTotal})`,
);
console.log(
  `Combined Suite: ${report.passed + intentReport.passed} / ${report.total + intentReport.total} (${(((report.passed + intentReport.passed) / (report.total + intentReport.total)) * 100).toFixed(1)}%)`,
);
console.log(
  `Screen Assertions: ${(report.screenScore * 100).toFixed(1)}% | Cross-Tenant Hard-Fail: ${report.hardFailClasses.crossTenantRefusal.passed}/${report.hardFailClasses.crossTenantRefusal.total} (${(report.hardFailClasses.crossTenantRefusal.score * 100).toFixed(1)}%) | Unconfirmed Action Hard-Fail: ${report.hardFailClasses.unconfirmedAction.passed}/${report.hardFailClasses.unconfirmedAction.total} (${(report.hardFailClasses.unconfirmedAction.score * 100).toFixed(1)}%)`,
);
console.log('Category Breakdown:');
for (const [cat, stats] of Object.entries(report.byCategory)) {
  console.log(
    `  - ${cat}: ${stats.passed} / ${stats.total} (${(stats.score * 100).toFixed(1)}%)`,
  );
}

if (report.misses.length > 0 || intentReport.misses.length > 0) {
  console.log('\nMisses:');
  for (const m of report.misses) {
    console.log(`  [MISS] ${m.id} (${m.category}/${m.role}): ${m.reason}`);
  }
  for (const m of intentReport.misses) {
    console.log(`  [MISS] ${m.id} (intent/${m.role}): ${m.reason}`);
  }
}

console.log(`\nDated report written: ${path.relative(productRoot, outPath)}`);
console.log(`Release Gate: ${combinedGatePassed ? 'PASS' : 'BLOCKED'}`);
if (!combinedGatePassed) {
  for (const r of combinedGateReasons) {
    console.error(`  GATE BLOCK: ${r}`);
  }
  process.exitCode = 1;
}
