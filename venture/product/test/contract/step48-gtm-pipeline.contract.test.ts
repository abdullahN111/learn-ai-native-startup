/**
 * Step 48 Phase 1 — Failing-First Go-to-Market (Segments, Messages Claim-Proof Gate,
 * Mirrored Brand-Voice Skill, Scheduled Content & Multi-Segment Outreach Pipeline,
 * and Weekly Pipeline & CAC-vs-Step-41 Report) Contract Suite.
 *
 * Written BEFORE any Step 48 `src/gtm/*`, `src/platform/platform-do.ts`, or `src/index.ts`
 * edits exist. Zero new SQL migrations (`019` remains latest).
 *
 * Proves at $0.00 cost on Node 24:
 * - GTM-CONTRACT-01: `venture/docs/gtm/{segments,messages,brand-voice,sales-playbook,pipeline-report}.md`
 *   exist with zero PII/real names, cover all 3 locked segments & all 4 audiences with explicit
 *   claim-proof tags, and `brand-voice/SKILL.md` is mirrored identically across
 *   `venture/skills/`, `.claude/skills/`, and `.agents/skills/`.
 * - GTM-CONTRACT-02: `src/gtm/index.ts` defines the 3 locked segments (`seg_pk_ind_retail`,
 *   `seg_pk_acca_practices`, `seg_uae_uk_qbo_smes`), segment-aware bilingual outreach templates
 *   with opt-out rails, and enforces the anti-expansion spend guard (`HOLD_EXPANSION_UNPROVEN_SEGMENT`).
 * - GTM-CONTRACT-03: `src/gtm/index.ts` enforces the brand-voice & claim-proof gate: weekly
 *   content drafts start strictly in `pending_approval` (`publishedCount === 0`), every claim
 *   carries a real `proofId` or `flagged_unproven`, and banned hype/false-certification phrases
 *   or PII are mechanically rejected.
 * - GTM-CONTRACT-04: `src/gtm/index.ts` computes weekly pipeline counts by segment & 5 playbook
 *   stages plus CAC by channel compared against Step 41's `acca_partner_referrals` baseline
 *   (handling `0` wins safely as `cacPkr: null`, never `0` or `NaN`) and flags `hold_expansion`
 *   whenever a new segment/channel has `0` wins or worse CAC than baseline.
 * - GTM-CONTRACT-05: `src/index.ts` wires `/api/v1/gtm/*` + daily/Monday Cron triggers with
 *   zero new SQL migrations (migration directory still ends at `019_step47_enterprise_sso_and_sandbox.sql`).
 * - GTM-CONTRACT-06: One-shot pipeline report runner (`report:gtm-pipeline`) and blocking CI
 *   wiring in `.github/workflows/ci.yml` exist for Step 48 suites.
 *
 * PRIVACY RAIL: 100% synthetic data, zero PII, zero real company names, zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const repoRoot = path.resolve(ventureRoot, '..');
const gtmDocsDir = path.join(ventureRoot, 'docs', 'gtm');
const gtmSrcDir = path.join(productRoot, 'src', 'gtm');
const migrationsDir = path.join(productRoot, 'src', 'dsor', 'migrations');

const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;
const REAL_EMAIL_RE =
  /[A-Z0-9._%+-]+@(?!synth\.ledgerdesk\.test\b|sandbox\.ledgerdesk\.test\b|example\.com\b)[A-Z0-9.-]+\.[A-Z]{2,}/i;

describe('Step 48: Build Go-to-Market — Segments, Brand Voice, Content/Outreach & Pipeline Report Contract Suite', () => {
  it('GTM-CONTRACT-01: all 5 venture/docs/gtm/*.md docs exist with zero PII, explicit claim-proof tags, and byte-identical mirrored brand-voice SKILL.md', () => {
    const requiredDocs = [
      path.join(gtmDocsDir, 'segments.md'),
      path.join(gtmDocsDir, 'messages.md'),
      path.join(gtmDocsDir, 'brand-voice.md'),
      path.join(gtmDocsDir, 'sales-playbook.md'),
      path.join(gtmDocsDir, 'pipeline-report.md'),
    ];

    for (const docPath of requiredDocs) {
      expect(fs.existsSync(docPath), `Missing GTM doc: ${docPath}`).toBe(true);
      const body = fs.readFileSync(docPath, 'utf8');
      expect(body.length).toBeGreaterThan(400);
      expect(PHONE_RE.test(body), `Phone PII in ${docPath}`).toBe(false);
      expect(CNIC_RE.test(body), `CNIC PII in ${docPath}`).toBe(false);
      expect(REAL_EMAIL_RE.test(body), `Real email PII in ${docPath}`).toBe(
        false,
      );
    }

    const segmentsMd = fs.readFileSync(requiredDocs[0]!, 'utf8');
    expect(segmentsMd).toMatch(/seg_pk_ind_retail/);
    expect(segmentsMd).toMatch(/seg_pk_acca_practices/);
    expect(segmentsMd).toMatch(/seg_uae_uk_qbo_smes/);
    expect(segmentsMd).toMatch(/PILOT-01/);
    expect(segmentsMd).toMatch(/92\.8%/);

    const messagesMd = fs.readFileSync(requiredDocs[1]!, 'utf8');
    expect(messagesMd).toMatch(/Buyers/);
    expect(messagesMd).toMatch(/Users/);
    expect(messagesMd).toMatch(/Partners/);
    expect(messagesMd).toMatch(/Investors/);
    expect(messagesMd).toMatch(/\[PROVEN:/);
    expect(messagesMd).toMatch(/\[FLAGGED — UNPROVEN\]/);

    const playbookMd = fs.readFileSync(requiredDocs[3]!, 'utf8');
    expect(playbookMd).toMatch(/Stage 1: First Contact/);
    expect(playbookMd).toMatch(/Stage 2: Discovery/);
    expect(playbookMd).toMatch(/Stage 3: Sandbox Demo/);
    expect(playbookMd).toMatch(/Stage 4: Diagnostic Close/);
    expect(playbookMd).toMatch(/Stage 5: Signed Order Form/);
    expect(playbookMd).toMatch(/org_ledger_desk_sandbox/);
    expect(playbookMd).toMatch(/PKR 1,500/);

    const skillPaths = [
      path.join(ventureRoot, 'skills', 'brand-voice', 'SKILL.md'),
      path.join(repoRoot, '.claude', 'skills', 'brand-voice', 'SKILL.md'),
      path.join(repoRoot, '.agents', 'skills', 'brand-voice', 'SKILL.md'),
    ];
    for (const sp of skillPaths) {
      expect(fs.existsSync(sp), `Missing mirrored skill: ${sp}`).toBe(true);
    }
    const canonicalSkill = fs.readFileSync(skillPaths[0]!, 'utf8');
    expect(canonicalSkill).toMatch(/^---\r?\nname:\s*brand-voice\b/);
    expect(fs.readFileSync(skillPaths[1]!, 'utf8')).toBe(canonicalSkill);
    expect(fs.readFileSync(skillPaths[2]!, 'utf8')).toBe(canonicalSkill);
  });

  it('GTM-CONTRACT-02: src/gtm/index.ts defines the 3 locked segments, bilingual templates with opt-out, and enforces the anti-expansion spend guard', async () => {
    const modPath = path.join(gtmSrcDir, 'index.ts');
    expect(fs.existsSync(modPath), 'Missing src/gtm/index.ts module').toBe(
      true,
    );

    const mod = (await import(pathToFileURL(modPath).href)) as {
      GTM_SEGMENT_CATALOG: ReadonlyArray<{
        segmentId: string;
        outboundMode: string;
        monthlyContributionIPkr: number;
      }>;
      assertSegmentOutboundAllowed: (input: {
        segmentId: string;
        isColdOutbound: boolean;
        spendPkr: number;
        hasAnonymizedProof: boolean;
        beatsStep41Baseline: boolean;
      }) =>
        | { allowed: true }
        | { allowed: false; code: string; reason: string };
      renderSegmentOutreachTemplate: (input: {
        segmentId: string;
        touchNumber: 0 | 1 | 2;
        language: 'en' | 'roman_urdu' | 'bilingual';
      }) => {
        draftSubject: string;
        draftBody: string;
        hasOptOutLine: boolean;
      };
    };

    const ids = mod.GTM_SEGMENT_CATALOG.map((s) => s.segmentId);
    expect(ids).toEqual([
      'seg_pk_ind_retail',
      'seg_pk_acca_practices',
      'seg_uae_uk_qbo_smes',
    ]);

    // Segment B active first allowed
    expect(
      mod.assertSegmentOutboundAllowed({
        segmentId: 'seg_pk_acca_practices',
        isColdOutbound: true,
        spendPkr: 0,
        hasAnonymizedProof: false,
        beatsStep41Baseline: false,
      }),
    ).toEqual({ allowed: true });

    // Segment C held at $0 spend until proof + beating Step 41 baseline
    const blockedSegC = mod.assertSegmentOutboundAllowed({
      segmentId: 'seg_uae_uk_qbo_smes',
      isColdOutbound: true,
      spendPkr: 15_000,
      hasAnonymizedProof: false,
      beatsStep41Baseline: false,
    });
    expect(blockedSegC.allowed).toBe(false);
    if (!blockedSegC.allowed) {
      expect(blockedSegC.code).toBe('HOLD_EXPANSION_UNPROVEN_SEGMENT');
    }

    // Segment A cold outbound blocked (warm/proof-wedge only)
    const blockedSegACold = mod.assertSegmentOutboundAllowed({
      segmentId: 'seg_pk_ind_retail',
      isColdOutbound: true,
      spendPkr: 5_000,
      hasAnonymizedProof: true,
      beatsStep41Baseline: false,
    });
    expect(blockedSegACold.allowed).toBe(false);

    // Every rendered template includes opt-out and zero PII
    for (const segId of ids) {
      const tpl = mod.renderSegmentOutreachTemplate({
        segmentId: segId,
        touchNumber: 0,
        language: 'bilingual',
      });
      expect(tpl.hasOptOutLine).toBe(true);
      expect(tpl.draftBody.toLowerCase()).toContain('stop');
      expect(PHONE_RE.test(tpl.draftBody)).toBe(false);
      expect(CNIC_RE.test(tpl.draftBody)).toBe(false);
      expect(REAL_EMAIL_RE.test(tpl.draftBody)).toBe(false);
    }
  });

  it('GTM-CONTRACT-03: src/gtm/index.ts drafts weekly brand-voice content in pending_approval with claim-proof tags and rejects banned hype or PII', async () => {
    const modPath = path.join(gtmSrcDir, 'index.ts');
    expect(fs.existsSync(modPath), 'Missing src/gtm/index.ts module').toBe(
      true,
    );

    const mod = (await import(pathToFileURL(modPath).href)) as {
      auditBrandVoiceCopy: (input: {
        body: string;
        claims: ReadonlyArray<{
          statement: string;
          status: 'proven' | 'flagged_unproven';
          proofId?: string;
        }>;
      }) =>
        | { ok: true; provenCount: number; flaggedCount: number }
        | { ok: false; code: string; reasons: readonly string[] };
      buildWeeklyContentDraftBatch: (input: {
        orgId: string;
        isoWeek: string;
        generatedAt: string;
      }) => {
        batchId: string;
        status: string;
        publishedCount: number;
        items: ReadonlyArray<{
          contentId: string;
          segmentId: string;
          title: string;
          body: string;
          claims: ReadonlyArray<{
            statement: string;
            status: 'proven' | 'flagged_unproven';
            proofId?: string;
          }>;
        }>;
      };
    };

    const batch = mod.buildWeeklyContentDraftBatch({
      orgId: 'org_synth_alpha',
      isoWeek: '2026-W53',
      generatedAt: '2026-12-31T03:00:00.000Z',
    });
    expect(batch.status).toBe('pending_approval');
    expect(batch.publishedCount).toBe(0);
    expect(batch.items.length).toBeGreaterThanOrEqual(2);

    for (const item of batch.items) {
      expect(item.claims.length).toBeGreaterThan(0);
      const audit = mod.auditBrandVoiceCopy({
        body: item.body,
        claims: item.claims,
      });
      expect(audit.ok).toBe(true);
    }

    // Banned false-certification / hype phrases fail closed
    const hypeFail = mod.auditBrandVoiceCopy({
      body: 'Our revolutionary AI is SOC 2 certified and 100% anonymized!',
      claims: [{ statement: 'SOC 2 certified', status: 'proven', proofId: 'FAKE' }],
    });
    expect(hypeFail.ok).toBe(false);

    // Proven claim without proofId fails closed
    const unprovenFail = mod.auditBrandVoiceCopy({
      body: 'Clean cash-basis monthly packs for retail shops.',
      claims: [{ statement: 'Saves 10 hours/mo', status: 'proven' }],
    });
    expect(unprovenFail.ok).toBe(false);

    // PII in draft copy fails closed
    const piiFail = mod.auditBrandVoiceCopy({
      body: 'Contact our customer at +92 300 1234567 for a reference.',
      claims: [
        {
          statement: 'PILOT-01 reconciled 42 rows',
          status: 'proven',
          proofId: 'PILOT-01',
        },
      ],
    });
    expect(piiFail.ok).toBe(false);
  });

  it('GTM-CONTRACT-04: src/gtm/index.ts computes weekly pipeline by segment/stage and CAC vs. Step 41 baseline with zero NaN and hold_expansion guard', async () => {
    const modPath = path.join(gtmSrcDir, 'index.ts');
    expect(fs.existsSync(modPath), 'Missing src/gtm/index.ts module').toBe(
      true,
    );

    const mod = (await import(pathToFileURL(modPath).href)) as {
      STEP_41_BASELINE_CHANNEL: string;
      buildWeeklyPipelineReport: (input: {
        orgId: string;
        isoWeek: string;
        generatedAt: string;
        datasetLabel: 'ACTUAL' | 'SYNTHETIC';
        deals: ReadonlyArray<{
          dealId: string;
          segmentId: string;
          channel: string;
          stage:
            | 'first_contact'
            | 'discovery_qualified'
            | 'sandbox_demo'
            | 'diagnostic_pilot'
            | 'closed_won'
            | 'disqualified';
        }>;
        channelCosts: ReadonlyArray<{
          channel: string;
          segmentId: string;
          directCashSpendPkr: number;
          founderHours: number;
          freeDiagnosticDirectCostPkr?: number;
          payingCustomersWon: number;
          monthlyContributionIPkr: number;
        }>;
        step41BaselineCacPkr: number | null;
      }) => {
        isoWeek: string;
        datasetLabel: string;
        bySegment: ReadonlyArray<{
          segmentId: string;
          totalDeals: number;
          stageCounts: Record<string, number>;
        }>;
        cacComparison: ReadonlyArray<{
          channel: string;
          segmentId: string;
          cacPkr: number | null;
          cacStatus: string;
          deltaVsStep41Pkr: number | null;
          beatsStep41Baseline: boolean;
          expansionVerdict: 'scale_candidate' | 'hold_expansion';
        }>;
      };
      renderWeeklyPipelineReportMarkdown: (report: unknown) => string;
    };

    expect(mod.STEP_41_BASELINE_CHANNEL).toBe('acca_partner_referrals');

    // Actual zero baseline: zero paying wins -> cacPkr: null, never PKR 0 or NaN
    const zeroReport = mod.buildWeeklyPipelineReport({
      orgId: 'org_synth_alpha',
      isoWeek: '2026-W53',
      generatedAt: '2026-12-31T03:00:00.000Z',
      datasetLabel: 'ACTUAL',
      deals: [],
      channelCosts: [
        {
          channel: 'acca_partner_referrals',
          segmentId: 'seg_pk_acca_practices',
          directCashSpendPkr: 0,
          founderHours: 0,
          payingCustomersWon: 0,
          monthlyContributionIPkr: 1624.04,
        },
      ],
      step41BaselineCacPkr: null,
    });
    expect(zeroReport.cacComparison[0]?.cacPkr).toBeNull();
    expect(zeroReport.cacComparison[0]?.cacStatus).toBe(
      'undefined_zero_customers',
    );
    expect(zeroReport.cacComparison[0]?.expansionVerdict).toBe(
      'hold_expansion',
    );

    // Synthetic multi-segment comparison against Step 41 repeatable bar (PKR 6,187.50)
    const synthReport = mod.buildWeeklyPipelineReport({
      orgId: 'org_synth_alpha',
      isoWeek: '2026-W53',
      generatedAt: '2026-12-31T03:00:00.000Z',
      datasetLabel: 'SYNTHETIC',
      deals: [
        {
          dealId: 'GTM-01',
          segmentId: 'seg_pk_acca_practices',
          channel: 'acca_partner_referrals',
          stage: 'closed_won',
        },
        {
          dealId: 'GTM-02',
          segmentId: 'seg_pk_acca_practices',
          channel: 'acca_partner_referrals',
          stage: 'diagnostic_pilot',
        },
        {
          dealId: 'GTM-03',
          segmentId: 'seg_pk_ind_retail',
          channel: 'direct_shop_outreach',
          stage: 'closed_won',
        },
        {
          dealId: 'GTM-04',
          segmentId: 'seg_uae_uk_qbo_smes',
          channel: 'incumbent_marketplace',
          stage: 'sandbox_demo',
        },
      ],
      channelCosts: [
        {
          channel: 'acca_partner_referrals',
          segmentId: 'seg_pk_acca_practices',
          directCashSpendPkr: 0,
          founderHours: 33, // PKR 49,500 / 8 shops = PKR 6,187.50
          payingCustomersWon: 8,
          monthlyContributionIPkr: 1624.04,
        },
        {
          channel: 'direct_shop_outreach',
          segmentId: 'seg_pk_ind_retail',
          directCashSpendPkr: 0,
          founderHours: 14,
          freeDiagnosticDirectCostPkr: 1209.29, // PKR 22,209.29
          payingCustomersWon: 1,
          monthlyContributionIPkr: 2290.71,
        },
        {
          channel: 'incumbent_marketplace',
          segmentId: 'seg_uae_uk_qbo_smes',
          directCashSpendPkr: 0,
          founderHours: 0,
          payingCustomersWon: 0,
          monthlyContributionIPkr: 47000,
        },
      ],
      step41BaselineCacPkr: 6187.5,
    });

    const segB = synthReport.bySegment.find(
      (s) => s.segmentId === 'seg_pk_acca_practices',
    );
    expect(segB?.totalDeals).toBe(2);
    expect(segB?.stageCounts.closed_won).toBe(1);
    expect(segB?.stageCounts.diagnostic_pilot).toBe(1);

    const directCac = synthReport.cacComparison.find(
      (c) => c.channel === 'direct_shop_outreach',
    );
    expect(directCac?.cacPkr).toBe(22209.29);
    expect(directCac?.beatsStep41Baseline).toBe(false);
    expect(directCac?.expansionVerdict).toBe('hold_expansion');

    const md = mod.renderWeeklyPipelineReportMarkdown(synthReport);
    expect(md).toContain('2026-W53');
    expect(md).toContain('seg_pk_acca_practices');
    expect(md).toContain('hold_expansion');
  });

  it('GTM-CONTRACT-05: src/index.ts wires /api/v1/gtm/* and scheduled Cron hooks with zero new SQL migrations (019 remains latest)', () => {
    const indexSrc = fs.readFileSync(
      path.join(productRoot, 'src', 'index.ts'),
      'utf8',
    );
    expect(indexSrc).toMatch(/\/api\/v1\/gtm\/deals/);
    expect(indexSrc).toMatch(/\/api\/v1\/gtm\/content\/cron\/draft/);
    expect(indexSrc).toMatch(/\/api\/v1\/gtm\/pipeline-report\/run/);
    expect(indexSrc).toMatch(/\/gtm\/cron\/weekly-run/);

    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    // Step 48 added zero migrations beyond 019; Step 49 Path 2A added 020_step49_rem04_owner_mfa.sql
    expect(migrationFiles).toContain(
      '019_step47_enterprise_sso_and_sandbox.sql',
    );
    expect(
      migrationFiles.some((f) => f.includes('step48') || f.includes('gtm')),
    ).toBe(false);
  });

  it('GTM-CONTRACT-06: one-shot pipeline report runner script and CI wiring exist for Step 48', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(productRoot, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.['report:gtm-pipeline']).toBeTruthy();

    const ciYml = fs.readFileSync(
      path.join(repoRoot, '.github', 'workflows', 'ci.yml'),
      'utf8',
    );
    expect(ciYml).toMatch(/step48-gtm-pipeline\.workers\.test\.ts/);
    expect(ciYml).toMatch(/report:gtm-pipeline/);
  });

  it('GTM-CONTRACT-07 (Phase 3 Option C): enforces EXP-01 no-pitch default Touch 0, mandatory disqualificationReason, >48h stale-approval alerts, and Practice Wholesale pilot annex docs', async () => {
    const modPath = path.join(gtmSrcDir, 'index.ts');
    const mod = (await import(pathToFileURL(modPath).href)) as {
      renderSegmentOutreachTemplate: (input: {
        segmentId: string;
        touchNumber: 0 | 1 | 2;
        language: 'en' | 'roman_urdu' | 'bilingual';
        experimentId?: 'EXP-01' | 'EXP-02' | 'EXP-03';
      }) => { draftSubject: string; draftBody: string; hasOptOutLine: boolean };
      validateGtmDealStageUpdate: (input: unknown) =>
        | { ok: true; data: { stage: string; disqualificationReason?: string | null } }
        | { ok: false; code: string; error: string };
      findStalePendingApprovals: (input: {
        nowIso: string;
        outreachBatches: ReadonlyArray<{ batchId: string; status: string; createdAt: string }>;
        contentBatches: ReadonlyArray<{ batchId: string; status: string; createdAt: string }>;
      }) => Array<{ batchId: string; kind: string; ageHours: number }>;
      deriveChannelCostsFromDeals: (
        deals: ReadonlyArray<{
          segmentId: string;
          channel: string;
          stage: string;
          spendPkr: number;
        }>,
      ) => Array<{
        channel: string;
        segmentId: string;
        directCashSpendPkr: number;
        payingCustomersWon: number;
      }>;
    };

    // Q1: Segment B Touch 0 defaults strictly to no-pitch EXP-01 discovery (never pitches PKR 1,750)
    const defaultTouch0 = mod.renderSegmentOutreachTemplate({
      segmentId: 'seg_pk_acca_practices',
      touchNumber: 0,
      language: 'en',
    });
    expect(defaultTouch0.draftSubject).toContain('EXP-01');
    expect(defaultTouch0.draftBody.toLowerCase()).toContain('no sales pitch');
    expect(defaultTouch0.draftBody).not.toContain('1,750');
    expect(defaultTouch0.hasOptOutLine).toBe(true);

    // Explicit EXP-02 & EXP-03 fire only when explicitly tagged
    const exp02 = mod.renderSegmentOutreachTemplate({
      segmentId: 'seg_pk_acca_practices',
      touchNumber: 0,
      language: 'en',
      experimentId: 'EXP-02',
    });
    expect(exp02.draftSubject).toContain('EXP-02');
    expect(exp02.draftBody).toContain('1,750');

    const exp03 = mod.renderSegmentOutreachTemplate({
      segmentId: 'seg_pk_acca_practices',
      touchNumber: 0,
      language: 'en',
      experimentId: 'EXP-03',
    });
    expect(exp03.draftSubject).toContain('EXP-03');
    expect(exp03.draftBody.toLowerCase()).toContain('zero software');

    // Q3: Stage transition to disqualified fails closed without disqualificationReason
    const missingReason = mod.validateGtmDealStageUpdate({
      stage: 'disqualified',
    });
    expect(missingReason.ok).toBe(false);
    if (!missingReason.ok) {
      expect(missingReason.code).toBe('DISQUALIFICATION_REASON_REQUIRED');
    }
    const validDq = mod.validateGtmDealStageUpdate({
      stage: 'disqualified',
      disqualificationReason: 'Asked to hide cash entries off-record (KSoR Rule 10)',
    });
    expect(validDq.ok).toBe(true);

    // Q3: >48h stale pending approvals detected; <=48h ignored
    const stale = mod.findStalePendingApprovals({
      nowIso: '2026-12-31T12:00:00.000Z',
      outreachBatches: [
        { batchId: 'old_out', status: 'pending_approval', createdAt: '2026-12-28T10:00:00.000Z' },
        { batchId: 'fresh_out', status: 'pending_approval', createdAt: '2026-12-30T20:00:00.000Z' },
      ],
      contentBatches: [
        { batchId: 'old_cnt', status: 'pending_approval', createdAt: '2026-12-29T00:00:00.000Z' },
      ],
    });
    expect(stale.map((a) => a.batchId)).toEqual(['old_out', 'old_cnt']);

    // Q3: deriveChannelCostsFromDeals rolls up stored deals accurately
    const rolledUp = mod.deriveChannelCostsFromDeals([
      {
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        stage: 'closed_won',
        spendPkr: 1500,
      },
      {
        segmentId: 'seg_pk_acca_practices',
        channel: 'acca_partner_referrals',
        stage: 'closed_won',
        spendPkr: 2500,
      },
    ]);
    const segBRollup = rolledUp.find((r) => r.segmentId === 'seg_pk_acca_practices');
    expect(segBRollup?.directCashSpendPkr).toBe(4000);
    expect(segBRollup?.payingCustomersWon).toBe(2);

    // Q1/Q2/Q3 doc hardenings verified in sales-playbook.md and order-form.md
    const playbookMd = fs.readFileSync(
      path.join(gtmDocsDir, 'sales-playbook.md'),
      'utf8',
    );
    expect(playbookMd).toMatch(/Compliant Prospect Sourcing/);
    expect(playbookMd).toMatch(/Two-Track Real-Client Boundary/);
    expect(playbookMd).toMatch(/Practice Wholesale \(2–3 Client Post-Paid Pilot\) Annex/);
    expect(playbookMd).toMatch(/Strictly `0%` discount authority/);
    expect(playbookMd).toMatch(/PATCH \/api\/v1\/gtm\/deals\/:dealId\/stage/);

    const orderFormMd = fs.readFileSync(
      path.join(ventureRoot, 'docs', 'order-form.md'),
      'utf8',
    );
    expect(orderFormMd).toMatch(/Practice Wholesale \(2–3 Client Post-Paid Pilot\)/);
    expect(orderFormMd).toMatch(/PKR 1,750/);
    expect(orderFormMd).toMatch(/data controller/i);
  });
});
