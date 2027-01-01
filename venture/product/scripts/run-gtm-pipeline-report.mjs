/**
 * Step 48 One-Shot Runner: Weekly GTM Pipeline-by-Segment/Stage, CAC-vs-Step-41
 * Baseline & Claim-Proof Weekly Content Draft Verification (`npm run report:gtm-pipeline`).
 *
 * Runs deterministically at $0.00 cost (zero live LLM calls, zero PII):
 * - Computes Strict Measured Actuals Today (`ACTUAL`: `PILOT-01` at Stage 4 Diagnostic
 *   with `PKR 0` cleared cash; `0` live Segment B/C sends; `Undefined (null)` CAC).
 * - Computes Deterministic Synthetic Verification Snapshot (`SYNTHETIC`) benchmarked
 *   against Step 41's `acca_partner_referrals` repeatable bar (`PKR 6,187.50/shop`).
 * - Generates a sample weekly brand-voice content batch in `pending_approval`
 *   (`publishedCount === 0`) and verifies every claim passes `auditBrandVoiceCopy()`.
 * - Pass `--write` to regenerate `venture/docs/gtm/pipeline-report.md`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditBrandVoiceCopy,
  buildWeeklyContentDraftBatch,
  buildWeeklyPipelineReport,
  renderWeeklyPipelineReportMarkdown,
} from '../.wrangler/step48-gtm-bundle.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '..');
const ventureRoot = path.resolve(productRoot, '..');
const reportOutPath = path.join(ventureRoot, 'docs', 'gtm', 'pipeline-report.md');

const isoWeek = '2027-W01';
const generatedAt = '2027-01-01T08:00:00.000Z';

// 1. Strict Measured Actuals Today (`SUBMITTING.md` §4 — $0.00 Deploy Freeze Active; PILOT-01 PKR 3,500 Cleared 2027-01-01)
const actualReport = buildWeeklyPipelineReport({
  orgId: 'org_ledger_desk_internal',
  isoWeek,
  generatedAt,
  datasetLabel: 'ACTUAL',
  deals: [
    // PILOT-01: Month-1 manual diagnostic completed; first PKR 3,500 Starter payment cleared 2027-01-01 (redacted proof archived outside Git)
    {
      dealId: 'GTM-ACT-PILOT01',
      segmentId: 'seg_pk_ind_retail',
      channel: 'direct_shop_outreach',
      stage: 'closed_won',
    },
  ],
  channelCosts: [
    {
      channel: 'acca_partner_referrals',
      segmentId: 'seg_pk_acca_practices',
      directCashSpendPkr: 0,
      founderHours: 0,
      freeDiagnosticDirectCostPkr: 0,
      payingCustomersWon: 0,
      monthlyContributionIPkr: 1624.04,
    },
    {
      channel: 'direct_shop_outreach',
      segmentId: 'seg_pk_ind_retail',
      directCashSpendPkr: 0,
      founderHours: 14,
      freeDiagnosticDirectCostPkr: 1209.29,
      payingCustomersWon: 1,
      monthlyContributionIPkr: 2290.71,
    },
    {
      channel: 'incumbent_marketplace',
      segmentId: 'seg_uae_uk_qbo_smes',
      directCashSpendPkr: 0,
      founderHours: 0,
      freeDiagnosticDirectCostPkr: 0,
      payingCustomersWon: 0,
      monthlyContributionIPkr: 47000,
    },
  ],
  step41BaselineCacPkr: null,
});

// 2. Deterministic Synthetic Multi-Segment Verification Run (NOT REAL EVIDENCE)
const syntheticReport = buildWeeklyPipelineReport({
  orgId: 'org_synth_alpha',
  isoWeek,
  generatedAt,
  datasetLabel: 'SYNTHETIC',
  deals: [
    { dealId: 'GTM-SYNTH-B01', segmentId: 'seg_pk_acca_practices', channel: 'acca_partner_referrals', stage: 'first_contact' },
    { dealId: 'GTM-SYNTH-B02', segmentId: 'seg_pk_acca_practices', channel: 'acca_partner_referrals', stage: 'discovery_qualified' },
    { dealId: 'GTM-SYNTH-B03', segmentId: 'seg_pk_acca_practices', channel: 'acca_partner_referrals', stage: 'sandbox_demo' },
    { dealId: 'GTM-SYNTH-B04', segmentId: 'seg_pk_acca_practices', channel: 'acca_partner_referrals', stage: 'diagnostic_pilot' },
    { dealId: 'GTM-SYNTH-B05', segmentId: 'seg_pk_acca_practices', channel: 'acca_partner_referrals', stage: 'closed_won' },
    { dealId: 'GTM-SYNTH-B06', segmentId: 'seg_pk_acca_practices', channel: 'acca_partner_referrals', stage: 'closed_won' },
    { dealId: 'GTM-SYNTH-A01', segmentId: 'seg_pk_ind_retail', channel: 'direct_shop_outreach', stage: 'diagnostic_pilot' },
    { dealId: 'GTM-SYNTH-A02', segmentId: 'seg_pk_ind_retail', channel: 'direct_shop_outreach', stage: 'closed_won' },
    {
      dealId: 'GTM-SYNTH-A03',
      segmentId: 'seg_pk_ind_retail',
      channel: 'direct_shop_outreach',
      stage: 'disqualified',
      disqualificationReason: 'Requested hiding cash entries off-record (KSoR Rule 10 hard disqualifier)',
    },
    { dealId: 'GTM-SYNTH-C01', segmentId: 'seg_uae_uk_qbo_smes', channel: 'incumbent_marketplace', stage: 'sandbox_demo' },
  ],
  channelCosts: [
    {
      channel: 'acca_partner_referrals',
      segmentId: 'seg_pk_acca_practices',
      directCashSpendPkr: 0,
      founderHours: 33, // Matches Step 41 funnel.md §3B full-loaded two-tier bar (PKR 49,500 / 8 shops = PKR 6,187.50)
      freeDiagnosticDirectCostPkr: 0,
      payingCustomersWon: 8,
      monthlyContributionIPkr: 1624.04,
    },
    {
      channel: 'direct_shop_outreach',
      segmentId: 'seg_pk_ind_retail',
      directCashSpendPkr: 0,
      founderHours: 14,
      freeDiagnosticDirectCostPkr: 1209.29, // PKR 22,209.29 pro-forma 1:1 CAC
      payingCustomersWon: 1,
      monthlyContributionIPkr: 2290.71,
    },
    {
      channel: 'incumbent_marketplace',
      segmentId: 'seg_uae_uk_qbo_smes',
      directCashSpendPkr: 0,
      founderHours: 0,
      freeDiagnosticDirectCostPkr: 0,
      payingCustomersWon: 0,
      monthlyContributionIPkr: 47000,
    },
  ],
  step41BaselineCacPkr: 6187.5,
});

// 3. Weekly Brand-Voice Content Pipeline One-Shot Verification (`pending_approval`, `publishedCount === 0`)
const contentBatch = buildWeeklyContentDraftBatch({
  orgId: 'org_ledger_desk_internal',
  isoWeek,
  generatedAt,
});

const contentAudits = contentBatch.items.map((item) => {
  const res = auditBrandVoiceCopy({ body: item.body, claims: item.claims });
  if (!res.ok) {
    throw new Error(`Brand-voice audit failed for ${item.contentId}: ${res.reasons.join('; ')}`);
  }
  return {
    contentId: item.contentId,
    segmentId: item.segmentId,
    channelSurface: item.channelSurface,
    title: item.title,
    provenCount: res.provenCount,
    flaggedCount: res.flaggedCount,
  };
});

const contentRowsMd = contentAudits
  .map(
    (c) =>
      `| \`${c.contentId}\` | \`${c.segmentId}\` | \`${c.channelSurface}\` | ${c.title} | \`${c.provenCount}\` proven · \`${c.flaggedCount}\` flagged | \`pending_approval\` |`,
  )
  .join('\n');

const fullMarkdown = [
  '# Weekly Go-to-Market Pipeline & CAC Report — Ledger Desk (`venture/docs/gtm/pipeline-report.md`)',
  '',
  `**Generated By Code:** \`npm --prefix venture/product run report:gtm-pipeline\` (\`venture/product/scripts/run-gtm-pipeline-report.mjs\` + \`venture/product/src/gtm/index.ts\`)  `,
  '**Schedule:** Runs automatically every **Monday `08:00 PKT` (`0 3 * * 1` UTC)** inside Cloudflare Workers `scheduled()` alongside Step 42\'s Weekly Metrics Brief (`PlatformControlDO` `/gtm/cron/weekly-run`), paired with daily **`0 4 * * *`** draft-only multi-segment outreach (`/gtm/cron/daily-outreach`).  ',
  '**Privacy & Anti-Spam Rail:** Zero PII, zero real names, zero contact details, zero unapproved company names. Every outreach message and every weekly content post stays strictly in `pending_approval` (`sentCount === 0`, `publishedCount === 0`) until explicitly approved by a human.',
  '',
  '> **HONEST PROVENANCE & `$0.00` FREEZE DISCLOSURE (`SUBMITTING.md` §4):**  ',
  '> Under our active Step 15 `$0.00` deploy and live-spend freeze, Ledger Desk has **`0` live outreach sends**, **`0` live published content posts**, and **`1` cleared paying shop (`PKR 3,500` collected on `PILOT-01` Starter close, `2027-01-01`; redacted proof archived privately outside Git; Trigger 4 & Segment B `n = 0` still open)**. Section 1 reports **strict measured actuals today (`PKR 22,209.29` full-loaded 1:1 CAC on `direct_shop_outreach` → `hold_expansion`; `Undefined (null)` CAC on `acca_partner_referrals` & `incumbent_marketplace`)**. Section 2 shows our deterministic **synthetic verification run** proving multi-segment stage rollups and Step 41 baseline gating in CI.',
  '',
  '---',
  '',
  `## 1. Strict Measured Actuals Today (\`ACTUAL\` — \`${isoWeek}\`)`,
  '',
  renderWeeklyPipelineReportMarkdown(actualReport),
  '',
  `**Actuals Gate Verdict (\`${isoWeek}\`):**`,
  '- **`acca_partner_referrals` (`seg_pk_acca_practices`):** `0` live sends, `0` paying wins (`Undefined (null)` CAC) → **`hold_expansion`** (ready to run `EXP-01..03` first once deploy freeze lifts).',
  '- **`direct_shop_outreach` (`seg_pk_ind_retail`):** `1` cleared paying shop (`PILOT-01`, `PKR 3,500` cleared `2027-01-01`; Trigger 3 cleared, Trigger 4 open), `14h` founder time + `PKR 1,209.29` M1 direct cost (`PKR 22,209.29` measured CAC, `1.24x` 12m LTV:CAC, `9.7 mo` payback) → **`hold_expansion`** (stays strictly warm/proof-wedge; zero cold 1:1 outbound).',
  '- **`incumbent_marketplace` (`seg_uae_uk_qbo_smes`):** `0` spend, `0` wins (`Undefined (null)` CAC) → **`hold_expansion`** (locked at `$0` spend until Step 41 establishes baseline and pre-contract `REM-01`/`REM-03`/`REM-04` + QBO review close).',
  '',
  '---',
  '',
  '## 2. Deterministic Synthetic Verification Run (`SYNTHETIC` — NOT REAL EVIDENCE)',
  '',
  'Benchmarks multi-segment pipeline rollups and CAC against Step 41\'s repeatable two-tier partner bar ([`funnel.md`](../funnel.md) §3B: `PKR 49,500 / 8 paying shops = PKR 6,187.50/shop`, `3.15x` 12m LTV:CAC):',
  '',
  renderWeeklyPipelineReportMarkdown(syntheticReport),
  '',
  '**What the Synthetic Gate Proves Mechanically:**',
  '- **`acca_partner_referrals` (`PKR 6,187.50` CAC, `8` wins, `3.15x` LTV:CAC):** Passes the repeatability bar (`scale_candidate`).',
  '- **`direct_shop_outreach` (`PKR 22,209.29` CAC, `1` win, `1.24x` LTV:CAC, `+PKR 16,021.79` worse than Step 41):** Mechanically flagged **`hold_expansion`** — never receives expanded spend.',
  '- **`incumbent_marketplace` (`0` wins, `Undefined (null)` CAC):** Mechanically flagged **`hold_expansion`** — zero `NaN`, zero divide-by-zero, zero fake `PKR 0` CAC.',
  '',
  '---',
  '',
  '## 3. Scheduled Weekly Brand-Voice Content Queue (`pending_approval`, `publishedCount = 0`)',
  '',
  `Drafted deterministically for \`${isoWeek}\` (\`status: "${contentBatch.status}"\`, \`publishedCount: ${contentBatch.publishedCount}\`, \`100%\` claim-proof audited against \`venture/docs/gtm/brand-voice.md\`):`,
  '',
  '| Content ID | Segment | Surface | Title | Claim-Proof Audit | Approval Status |',
  '| --- | --- | --- | --- | :---: | :---: |',
  contentRowsMd,
  '',
  '> **Human Approval Required:** Attempting to call `POST /api/v1/gtm/content/batches/:batchId/publish` or `POST /api/v1/gtm/outreach/batches/:batchId/send` without explicit owner approval fails closed with **`HTTP 409 APPROVAL_REQUIRED`**.',
  '',
].join('\n');

if (process.argv.includes('--write')) {
  fs.mkdirSync(path.dirname(reportOutPath), { recursive: true });
  fs.writeFileSync(reportOutPath, fullMarkdown, 'utf8');
}

// Sanity checks for CI gate
const actualSegB = actualReport.cacComparison.find(
  (c) => c.channel === 'acca_partner_referrals',
);
const actualSegC = actualReport.cacComparison.find(
  (c) => c.channel === 'incumbent_marketplace',
);
const actualDirect = actualReport.cacComparison.find(
  (c) => c.channel === 'direct_shop_outreach',
);
if (actualSegB?.cacPkr !== null || actualSegC?.cacPkr !== null) {
  throw new Error('Zero-win channels (Segment B & C) must keep cacPkr === null.');
}
if (!actualDirect || actualDirect.cacPkr !== 22209.29 || actualDirect.expansionVerdict !== 'hold_expansion') {
  throw new Error('Actual direct_shop_outreach (PILOT-01 1 win) must report PKR 22,209.29 CAC and hold_expansion.');
}
const synthDirect = syntheticReport.cacComparison.find(
  (c) => c.channel === 'direct_shop_outreach',
);
if (!synthDirect || synthDirect.expansionVerdict !== 'hold_expansion') {
  throw new Error('Synthetic direct_shop_outreach must be hold_expansion.');
}
if (contentBatch.status !== 'pending_approval' || contentBatch.publishedCount !== 0) {
  throw new Error('Weekly content batch must stay pending_approval with publishedCount === 0.');
}

console.log(
  JSON.stringify(
    {
      ok: true,
      isoWeek,
      wroteReport: process.argv.includes('--write'),
      reportPath: 'venture/docs/gtm/pipeline-report.md',
      actual: {
        totalDeals: actualReport.totalDeals,
        clearedPayingShops: 1,
        directShopCacPkr: actualDirect.cacPkr,
        zeroWinChannelsUndefined:
          actualSegB.cacPkr === null && actualSegC.cacPkr === null,
        allHoldExpansion: actualReport.cacComparison.every(
          (c) => c.expansionVerdict === 'hold_expansion',
        ),
      },
      synthetic: {
        totalDeals: syntheticReport.totalDeals,
        step41BaselineCacPkr: syntheticReport.step41BaselineCacPkr,
        verdicts: syntheticReport.cacComparison.map((c) => ({
          channel: c.channel,
          cacPkr: c.cacPkr,
          expansionVerdict: c.expansionVerdict,
        })),
      },
      weeklyContentBatch: {
        batchId: contentBatch.batchId,
        status: contentBatch.status,
        publishedCount: contentBatch.publishedCount,
        auditedItems: contentAudits.length,
      },
    },
    null,
    2,
  ),
);
