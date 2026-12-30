/**
 * Step 45: Deterministic `$0.00` Living Moat Edge-Case Suite & Skill Freshness Runner
 * (`venture/product/evals/moat/run-step45-edge-cases-dev.mjs`).
 *
 * Runs all >= 20 anonymized synthetic edge cases in `test/edge-cases/cases.jsonl` comparing
 * Ledger Desk's KSoR-grounded worker against a plain baseline model with no skills/KSoR,
 * and audits Step 39's shared skill KSoR doc path + SHA freshness.
 */

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');

const evalMod = await import(
  pathToFileURL(path.join(productRoot, '.wrangler', 'step45-edge-cases-bundle.mjs')).href
);
const skillsMod = await import(
  pathToFileURL(path.join(productRoot, '.wrangler', 'step45-skills-bundle.mjs')).href
);

const casesPath = path.join(productRoot, 'test', 'edge-cases', 'cases.jsonl');
const report = evalMod.runEdgeCaseSuite(casesPath);
const skillMd = skillsMod.renderSharedCloseMethodSkillMarkdown();
const skillAudit = evalMod.auditSkillKsorTraceability(skillMd);

console.log(
  JSON.stringify(
    {
      step: 'step-45-edge-cases',
      costUsd: 0,
      baselineMode: report.baselineMode,
      rawTextParsingOnly: report.rawTextParsingOnly,
      totalCases: report.totalCases,
      workerPassed: report.workerPassed,
      workerPassRatePct: report.workerPassRatePct,
      plainBaselinePassed: report.plainBaselinePassed,
      plainBaselinePassRatePct: report.plainBaselinePassRatePct,
      moatAdvantagePts: report.moatAdvantagePts,
      ksorAdmittedRuleCount: report.ksorAdmittedRuleCount,
      ksorDraftsAdmitted: report.ksorDraftsAdmitted,
      skillReferencedKsorRules: skillAudit.referencedRulesCount,
      skillKsorFresh: skillAudit.isFresh,
      skillStaleRefs: skillAudit.staleKsorRefs.length,
    },
    null,
    2,
  ),
);

if (
  report.totalCases < 20 ||
  report.workerPassRatePct < 90 ||
  report.moatAdvantagePts < 35 ||
  report.ksorDraftsAdmitted !== 0 ||
  !skillAudit.isFresh
) {
  console.error('STEP 45 EDGE-CASE / SKILL-FRESHNESS GATE FAILED.');
  process.exit(1);
}
