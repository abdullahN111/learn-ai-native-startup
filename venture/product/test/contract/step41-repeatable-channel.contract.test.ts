/**
 * Step 41 Phase 1 — Failing-First Repeatable Channel Contract Suite (`test/contract/`).
 *
 * Written BEFORE any Step 41 `src/channel/*`, `venture/docs/channel.md`,
 * `venture/evidence/channel/experiment-01..03.md`, or `venture/docs/funnel.md`
 * implementation files exist. Proves at $0.00 cost on Node 24:
 * - CHAN-CONTRACT-01: `venture/docs/channel.md` exists, commits to ONE chosen channel
 *   (ACCA / small-practice tax-adviser partner referrals / Practice Wholesale) backed by
 *   Ledger Desk's own evidence, explicitly documents rejected/deferred channels (avoiding
 *   the five-channels-at-once trap), and records Pakistan PECA/PTA + WhatsApp Business
 *   unsolicited-message compliance rules.
 * - CHAN-CONTRACT-02: `venture/evidence/channel/experiment-01.md` through `experiment-03.md`
 *   and anonymized `venture/evidence/channel/tracker.csv` exist; every experiment states a
 *   pre-committed hypothesis, action plan, time window, and numeric confirmation/refutation
 *   threshold; live results are honestly marked pending under the `$0.00` freeze (zero
 *   fabricated outcomes); and zero PII (emails, phones, CNICs, `@handles`) exists anywhere
 *   in `venture/evidence/channel/`.
 * - CHAN-CONTRACT-03: `venture/docs/funnel.md` exists, defines all 5 stages from first
 *   contact to paying customer, uses the founder's locked `PKR 1,500 / hr` rate, handles
 *   `n = 0` paying customers honestly (`null` / undefined CAC, never faking `PKR 0` CAC),
 *   and separates actuals (`0` live sends) from synthetic fixture verification.
 * - CHAN-CONTRACT-04: Core channel modules (`src/channel/outreach.ts` and `src/channel/funnel.ts`)
 *   exist and enforce: strict zero-PII anonymized tracker schema, hard max-2-follow-up cap
 *   (3rd follow-up mechanically rejected), approval-before-send invariant, replay-safe
 *   idempotency, and deterministic funnel + CAC math (including safe `paying = 0` handling).
 *
 * PRIVACY RAIL: 100% synthetic prospects (`CH-SYNTH-*`), zero PII, zero real customer data,
 * zero live LLM calls ($0.00).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const productRoot = path.resolve(__dirname, '../..');
const ventureRoot = path.resolve(productRoot, '..');
const docsRoot = path.join(ventureRoot, 'docs');
const channelEvidenceDir = path.join(ventureRoot, 'evidence', 'channel');
const srcChannelDir = path.join(productRoot, 'src', 'channel');

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+92[\s.-]?\d{2,3}[\s.-]?\d{7}|03\d{2}[\s.-]?\d{7})/;
const CNIC_RE = /\b\d{5}-\d{7}-\d\b/;

describe('Step 41: A Repeatable Channel — Contract, Zero-PII & Deterministic Math Suite', () => {
  it('CHAN-CONTRACT-01: venture/docs/channel.md commits to one chosen channel with evidence, rejected alternatives, and PECA/PTA/WhatsApp compliance rules', () => {
    const channelDocPath = path.join(docsRoot, 'channel.md');
    expect(
      fs.existsSync(channelDocPath),
      'Missing venture/docs/channel.md',
    ).toBe(true);

    const content = fs.readFileSync(channelDocPath, 'utf8');
    // Chosen single channel: ACCA / small-practice tax-adviser partner referrals (Practice Wholesale)
    expect(content).toMatch(/ACCA|tax-adviser|Practice Wholesale/i);
    expect(content).toMatch(/one channel|single.*channel/i);
    // Explicitly documents rejected / deferred channels (no five-channels-at-once trap)
    expect(content).toMatch(/WhatsApp|direct.*outreach/i);
    expect(content).toMatch(/Claude|ChatGPT|director/i);
    expect(content).toMatch(/QuickBooks|Xero|marketplace/i);
    // Cites Ledger Desk's own evidence files & economic anchor
    expect(content).toMatch(/unit-economics\.md|pricing\.md/i);
    // Documents country unsolicited-message / anti-spam compliance checks
    expect(content).toMatch(/PECA|PTA|unsolicited/i);
    expect(content).toMatch(/WhatsApp/i);
    // Zero PII
    expect(content).not.toMatch(EMAIL_RE);
    expect(content).not.toMatch(PHONE_RE);
    expect(content).not.toMatch(CNIC_RE);
  });

  it('CHAN-CONTRACT-02: venture/evidence/channel/ contains experiment-01..03.md with pre-committed hypotheses + thresholds, anonymized tracker.csv, honest pending status, and zero PII', () => {
    expect(
      fs.existsSync(channelEvidenceDir),
      'Missing venture/evidence/channel/ directory',
    ).toBe(true);

    const experimentFiles = [
      'experiment-01.md',
      'experiment-02.md',
      'experiment-03.md',
    ];

    for (const fileName of experimentFiles) {
      const fullPath = path.join(channelEvidenceDir, fileName);
      expect(
        fs.existsSync(fullPath),
        `Missing venture/evidence/channel/${fileName}`,
      ).toBe(true);

      const text = fs.readFileSync(fullPath, 'utf8');
      expect(text, `${fileName} must state a hypothesis`).toMatch(/hypothesis/i);
      expect(text, `${fileName} must define confirmation/refutation threshold`).toMatch(
        /confirm|refut|pass|fail|threshold/i,
      );
      expect(text, `${fileName} must define time window`).toMatch(
        /week|day|window|duration/i,
      );
      expect(text, `${fileName} must enforce max 2 follow-ups`).toMatch(
        /2 follow-up|two follow-up|at most 2/i,
      );
      expect(
        text,
        `${fileName} must mark real execution/results honestly pending under $0.00 freeze`,
      ).toMatch(/pending|not yet run|freeze/i);
      expect(text).not.toMatch(EMAIL_RE);
      expect(text).not.toMatch(PHONE_RE);
      expect(text).not.toMatch(CNIC_RE);
    }

    // Anonymized tracker CSV (IDs, segment, status only — zero contact columns)
    const trackerPath = path.join(channelEvidenceDir, 'tracker.csv');
    expect(
      fs.existsSync(trackerPath),
      'Missing venture/evidence/channel/tracker.csv',
    ).toBe(true);
    const trackerCsv = fs.readFileSync(trackerPath, 'utf8');
    const headerLine = (trackerCsv.split(/\r?\n/)[0] ?? '').toLowerCase();
    expect(headerLine).toContain('prospect_id');
    expect(headerLine).toContain('segment');
    expect(headerLine).toContain('status');
    expect(headerLine).toContain('followup_count');
    expect(headerLine).not.toMatch(/name|email|phone|whatsapp|handle|address|cnic/);
    expect(trackerCsv).not.toMatch(EMAIL_RE);
    expect(trackerCsv).not.toMatch(PHONE_RE);
    expect(trackerCsv).not.toMatch(CNIC_RE);
  });

  it('CHAN-CONTRACT-03: venture/docs/funnel.md defines all 5 stages, uses PKR 1,500/hr founder rate, handles n=0 paying honestly, and separates actuals from synthetic fixtures', () => {
    const funnelDocPath = path.join(docsRoot, 'funnel.md');
    expect(
      fs.existsSync(funnelDocPath),
      'Missing venture/docs/funnel.md',
    ).toBe(true);

    const content = fs.readFileSync(funnelDocPath, 'utf8');
    expect(content).toMatch(/first contact/i);
    expect(content).toMatch(/reply/i);
    expect(content).toMatch(/call/i);
    expect(content).toMatch(/pilot/i);
    expect(content).toMatch(/paying/i);
    expect(content).toMatch(/1,500|1500/);
    expect(content).toMatch(/CAC/i);
    expect(content).toMatch(/undefined|null|0 paying|zero paying/i);
    expect(content).toMatch(/synthetic/i);
    expect(content).toMatch(/pending/i);
    expect(content).not.toMatch(EMAIL_RE);
    expect(content).not.toMatch(PHONE_RE);
    expect(content).not.toMatch(CNIC_RE);
  });

  it('CHAN-CONTRACT-04: src/channel/outreach.ts and src/channel/funnel.ts enforce zero-PII, max-2-follow-ups, approval-before-send, and exact CAC/funnel math', async () => {
    const outreachFile = path.join(srcChannelDir, 'outreach.ts');
    const funnelFile = path.join(srcChannelDir, 'funnel.ts');

    expect(
      fs.existsSync(outreachFile),
      'Missing venture/product/src/channel/outreach.ts',
    ).toBe(true);
    expect(
      fs.existsSync(funnelFile),
      'Missing venture/product/src/channel/funnel.ts',
    ).toBe(true);

    // Dynamic ESM load (keeps Phase 1 typecheck clean while proving RED before src/ exists)
    const outreachMod = (await import(pathToFileURL(outreachFile).href)) as {
      MAX_OUTREACH_FOLLOW_UPS: number;
      validateAnonymizedProspect: (input: unknown) => {
        ok: boolean;
        error?: string;
      };
      canDraftNextTouch: (prospect: {
        status: string;
        followUpCount: number;
        optedOut: boolean;
      }) => { allowed: boolean; reason?: string; nextTouchNumber?: number };
    };

    const funnelMod = (await import(pathToFileURL(funnelFile).href)) as {
      LOCKED_FOUNDER_HOURLY_RATE_PKR: number;
      computeChannelFunnelAndCac: (input: {
        channel: string;
        stages: {
          firstContact: number;
          replied: number;
          callBooked: number;
          pilotStarted: number;
          paying: number;
        };
        directCashSpendPkr: number;
        founderHours: number;
        founderHourlyRatePkr?: number;
        freeDiagnosticDirectCostPkr?: number;
        monthlyContributionIPkr?: number;
        ltvMonths?: number;
      }) => {
        cacPkr: number | null;
        cacStatus: string;
        founderTimeCostPkr: number;
        totalAcquisitionCostPkr: number;
        biggestDrop: { transition: string; droppedCount: number } | null;
        conversionRates: {
          replyRate: number | null;
          callRate: number | null;
          pilotRate: number | null;
          payingRate: number | null;
          overallRate: number | null;
        };
        ltvPkr: number | null;
        ltvToCacRatio: number | null;
        paybackMonths: number | null;
        repeatabilityVerdict: string;
      };
    };

    expect(outreachMod.MAX_OUTREACH_FOLLOW_UPS).toBe(2);
    expect(funnelMod.LOCKED_FOUNDER_HOURLY_RATE_PKR).toBe(1500);

    // Zero-PII check rejects emails, phones, CNICs, and extra contact keys
    const clean = outreachMod.validateAnonymizedProspect({
      prospectId: 'CH-SYNTH-01',
      experimentId: 'EXP-01',
      channel: 'acca_partner_referrals',
      segment: 'karachi_small_acca_practice_10_30_smes',
      sizeBand: '10-30_sme_clients',
      language: 'bilingual',
      status: 'queued',
      followUpCount: 0,
      lastContactedAt: null,
      optedOut: false,
    });
    expect(clean.ok).toBe(true);

    const withEmail = outreachMod.validateAnonymizedProspect({
      prospectId: 'CH-SYNTH-02',
      experimentId: 'EXP-01',
      channel: 'acca_partner_referrals',
      segment: 'reach partner@firm.pk for intro',
      sizeBand: '10-30_sme_clients',
      language: 'en',
      status: 'queued',
      followUpCount: 0,
      lastContactedAt: null,
      optedOut: false,
    });
    expect(withEmail.ok).toBe(false);

    const withPhone = outreachMod.validateAnonymizedProspect({
      prospectId: 'CH-SYNTH-03',
      experimentId: 'EXP-01',
      channel: 'acca_partner_referrals',
      segment: 'karachi_acca_practice',
      sizeBand: '10-30_sme_clients',
      language: 'en',
      status: 'queued',
      followUpCount: 0,
      lastContactedAt: null,
      optedOut: false,
      notes: 'WhatsApp 0300-1234567',
    });
    expect(withPhone.ok).toBe(false);

    // Hard max-2-follow-up cap: 3rd follow-up mechanically rejected
    expect(
      outreachMod.canDraftNextTouch({
        status: 'followup_2_sent',
        followUpCount: 2,
        optedOut: false,
      }).allowed,
    ).toBe(false);

    // Funnel & CAC math: paying = 0 -> cacPkr MUST be null (never 0, NaN, Infinity)
    const zeroPaying = funnelMod.computeChannelFunnelAndCac({
      channel: 'acca_partner_referrals',
      stages: {
        firstContact: 0,
        replied: 0,
        callBooked: 0,
        pilotStarted: 0,
        paying: 0,
      },
      directCashSpendPkr: 0,
      founderHours: 0,
      founderHourlyRatePkr: 1500,
    });
    expect(zeroPaying.cacPkr).toBeNull();
    expect(zeroPaying.cacStatus).toBe('undefined_zero_customers');
    expect(zeroPaying.conversionRates.replyRate).toBeNull();
    expect(zeroPaying.repeatabilityVerdict).toBe('unproven_zero_wins');

    // Funnel & CAC math: synthetic positive cohort verification
    const synthCohort = funnelMod.computeChannelFunnelAndCac({
      channel: 'acca_partner_referrals',
      stages: {
        firstContact: 40,
        replied: 12,
        callBooked: 6,
        pilotStarted: 3,
        paying: 2,
      },
      directCashSpendPkr: 0,
      founderHours: 10,
      founderHourlyRatePkr: 1500,
      freeDiagnosticDirectCostPkr: 0,
      monthlyContributionIPkr: 1624.04,
      ltvMonths: 12,
    });
    expect(synthCohort.founderTimeCostPkr).toBe(15_000);
    expect(synthCohort.totalAcquisitionCostPkr).toBe(15_000);
    expect(synthCohort.cacPkr).toBe(7_500);
    expect(synthCohort.cacStatus).toBe('measured');
    expect(synthCohort.biggestDrop?.transition).toBe('firstContact->replied');
    expect(synthCohort.biggestDrop?.droppedCount).toBe(28);
    expect(synthCohort.conversionRates.replyRate).toBeCloseTo(0.3, 4);
    expect(synthCohort.conversionRates.overallRate).toBeCloseTo(0.05, 4);
    expect(synthCohort.ltvPkr).toBeCloseTo(19_488.48, 2);
    expect(synthCohort.paybackMonths).toBeCloseTo(4.62, 2);
  });

  it('CHAN-CONTRACT-05 (Phase 3 Hardening Q1-Q3 Option C): enforces warm/cold cohort split, behavioral bars, full-loaded two-tier CAC, WhatsApp opt-in guard, and MAX_DAILY_BATCH_SIZE=10', async () => {
    // Q1 Option C: tracker.csv tracks cohort + contact_medium + has_warm_intro_or_opt_in
    const trackerCsv = fs.readFileSync(
      path.join(channelEvidenceDir, 'tracker.csv'),
      'utf8',
    );
    const headerLine = (trackerCsv.split(/\r?\n/)[0] ?? '').toLowerCase();
    expect(headerLine).toContain('cohort');
    expect(headerLine).toContain('contact_medium');
    expect(headerLine).toContain('has_warm_intro_or_opt_in');

    // Q1 Option C: EXP-02 & EXP-03 enforce alternating 50/50 split + behavioral milestones + warm/cold reporting
    const exp02 = fs.readFileSync(
      path.join(channelEvidenceDir, 'experiment-02.md'),
      'utf8',
    );
    expect(exp02).toMatch(/50\/50|alternating/i);
    expect(exp02).toContain('warm_from_exp01');
    expect(exp02).toContain('cold_fresh');
    expect(exp02).toMatch(/behavioral/i);

    const exp03 = fs.readFileSync(
      path.join(channelEvidenceDir, 'experiment-03.md'),
      'utf8',
    );
    expect(exp03).toMatch(/50\/50|alternating/i);
    expect(exp03).toContain('warm_from_exp01');
    expect(exp03).toContain('cold_fresh');
    expect(exp03).toMatch(/3-way warm intro/i);

    // Q3 Option C: code enforces MAX_DAILY_BATCH_SIZE = 10 and rejects warm_intro_whatsapp without opt-in
    const outreachFile = path.join(srcChannelDir, 'outreach.ts');
    const outreachMod = (await import(pathToFileURL(outreachFile).href)) as {
      MAX_DAILY_BATCH_SIZE: number;
      validateAnonymizedProspect: (input: unknown) => {
        ok: boolean;
        error?: string;
      };
    };
    expect(outreachMod.MAX_DAILY_BATCH_SIZE).toBe(10);

    const coldWhatsappBlocked = outreachMod.validateAnonymizedProspect({
      prospectId: 'CH-SYNTH-WA1',
      experimentId: 'EXP-01',
      channel: 'acca_partner_referrals',
      cohort: 'cold_fresh',
      contactMedium: 'warm_intro_whatsapp',
      hasWarmIntroOrOptIn: false,
      segment: 'karachi_small_acca_practice_10_30_smes',
      sizeBand: '10-30_sme_clients',
      language: 'bilingual',
    });
    expect(coldWhatsappBlocked.ok).toBe(false);

    const warmWhatsappAllowed = outreachMod.validateAnonymizedProspect({
      prospectId: 'CH-SYNTH-WA2',
      experimentId: 'EXP-01',
      channel: 'acca_partner_referrals',
      cohort: 'warm_referral',
      contactMedium: 'warm_intro_whatsapp',
      hasWarmIntroOrOptIn: true,
      segment: 'karachi_small_acca_practice_10_30_smes',
      sizeBand: '10-30_sme_clients',
      language: 'bilingual',
    });
    expect(warmWhatsappAllowed.ok).toBe(true);

    // Q2 Option C: Two-tier partner funnel handles 2 partners -> 6 or 8 paying shops with full-loaded 33h CAC
    const funnelFile = path.join(srcChannelDir, 'funnel.ts');
    const funnelMod = (await import(pathToFileURL(funnelFile).href)) as {
      computeTwoTierPartnerFunnel: (input: Record<string, unknown>) => {
        totalFounderHours: number;
        totalAcquisitionCostPkr: number;
        cacPerPartnerPkr: number | null;
        cacPerPayingShopPkr: number | null;
        ltvToCacRatio: number | null;
        paybackMonths: number | null;
        repeatabilityVerdict: string;
        tier2EndShops: { payingShopsPerCommittedPartner: number | null };
      };
    };

    const sixShopsStress = funnelMod.computeTwoTierPartnerFunnel({
      channel: 'acca_partner_referrals',
      tier1PartnerFirm: {
        firmsContacted: 25,
        firmsReplied: 8,
        firmCallsCompleted: 4,
        partnersCommitted: 2,
      },
      tier2EndShops: {
        shopsIntroduced: 8,
        shopPilotsStarted: 7,
        shopsPaying: 6,
      },
      directCashSpendPkr: 0,
      discoveryHours: 5,
      outreachHours: 8,
      partnerOnboardingHours: 20,
      founderHourlyRatePkr: 1500,
      monthlyContributionIPkr: 1624.04,
      ltvMonths: 12,
    });
    expect(sixShopsStress.totalFounderHours).toBe(33);
    expect(sixShopsStress.totalAcquisitionCostPkr).toBe(49_500);
    expect(sixShopsStress.cacPerPartnerPkr).toBe(24_750);
    expect(sixShopsStress.cacPerPayingShopPkr).toBe(8_250);
    expect(sixShopsStress.ltvToCacRatio).toBeCloseTo(2.36, 2);
    expect(sixShopsStress.paybackMonths).toBeCloseTo(5.08, 2);
    expect(sixShopsStress.repeatabilityVerdict).toBe('watch_low_ltv_cac');
    expect(sixShopsStress.tier2EndShops.payingShopsPerCommittedPartner).toBe(3);

    const eightShopsRepeatable = funnelMod.computeTwoTierPartnerFunnel({
      channel: 'acca_partner_referrals',
      tier1PartnerFirm: {
        firmsContacted: 25,
        firmsReplied: 8,
        firmCallsCompleted: 4,
        partnersCommitted: 2,
      },
      tier2EndShops: {
        shopsIntroduced: 10,
        shopPilotsStarted: 9,
        shopsPaying: 8,
      },
      directCashSpendPkr: 0,
      discoveryHours: 5,
      outreachHours: 8,
      partnerOnboardingHours: 20,
      founderHourlyRatePkr: 1500,
      monthlyContributionIPkr: 1624.04,
      ltvMonths: 12,
    });
    expect(eightShopsRepeatable.cacPerPayingShopPkr).toBe(6_187.5);
    expect(eightShopsRepeatable.ltvToCacRatio).toBeCloseTo(3.15, 2);
    expect(eightShopsRepeatable.repeatabilityVerdict).toBe('promising_repeatable');
  });
});
