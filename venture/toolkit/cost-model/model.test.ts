import { describe, expect, it } from 'vitest';
import {
  BASELINE_MONTHLY_CLOSE_INPUT,
  PRICES,
  STEP18_MEASURED_MONTHLY_CLOSE_INPUT,
  STEP18_PRICES,
  calculateMonthlyCloseEconomics,
  runSingleVariableSensitivity,
  type MonthlyCloseInput,
} from './model.js';

function withPrice(
  input: MonthlyCloseInput,
  pricePkr: number,
  label: 'measured' | 'quoted' | 'guessed' = 'guessed',
  source = 'test scenario'
): MonthlyCloseInput {
  return {
    ...input,
    pricePerClosePkr: { value: pricePkr, label, source },
  };
}

describe('Ledger Desk Monthly Close Pack Cost Model (SPEC.md)', () => {
  it('Test 1: computes hand-worked sum of parts within 0.01 PKR and keeps deterministic tasks at 0 PKR', () => {
    const result = calculateMonthlyCloseEconomics(
      withPrice(BASELINE_MONTHLY_CLOSE_INPUT, 5000)
    );

    // Dated price table checks
    expect(PRICES.dateRead).toBe('2026-12-16');
    expect(PRICES.usdToPkr.value).toBe(276);
    expect(PRICES.usdToPkr.label).toBe('measured');
    expect(PRICES.models['claude-haiku-4-5'].inputPerMillionUsd.value).toBe(1.0);
    expect(PRICES.models['claude-haiku-4-5'].outputPerMillionUsd.value).toBe(5.0);
    expect(PRICES.models['claude-sonnet-4-5'].inputPerMillionUsd.value).toBe(3.0);
    expect(PRICES.models['claude-sonnet-4-5'].outputPerMillionUsd.value).toBe(15.0);

    // Deterministic plain-code lines explicitly tracked at 0 PKR
    expect(result.perTaskCostsPkr['repeat_categorization']).toBe(0);
    expect(result.perTaskCostsPkr['statement_and_till_tieouts']).toBe(0);
    expect(result.perTaskCostsPkr['close_pack_build']).toBe(0);

    // Itemized AI line hand-worked values
    expect(result.perTaskCostsPkr['receipt_extraction']).toBeCloseTo(146.97, 3);
    expect(result.perTaskCostsPkr['novel_categorization']).toBeCloseTo(55.89, 3);
    expect(result.perTaskCostsPkr['messy_pdf_fallback']).toBeCloseTo(4.968, 3);
    expect(result.perTaskCostsPkr['exception_triage']).toBeCloseTo(66.24, 3);
    expect(result.perTaskCostsPkr['close_pack_narrative']).toBeCloseTo(9.936, 3);

    // Subtotals and sum-of-parts check (within 0.01 PKR)
    expect(result.modelCostPkr).toBeCloseTo(284.004, 2);
    expect(result.runtimeCostPkr).toBeCloseTo(96.6, 2);
    expect(result.reviewCostPkr).toBeCloseTo(833.333, 2);
    expect(result.totalDirectCostPkr).toBeCloseTo(
      result.modelCostPkr + result.runtimeCostPkr + result.reviewCostPkr,
      6
    );
    expect(result.totalDirectCostPkr).toBeCloseTo(1213.937, 2);
    expect(result.contributionIPkr).toBeCloseTo(5000 - result.totalDirectCostPkr, 6);
    expect(result.contributionMarginPct).toBeCloseTo(
      ((5000 - result.totalDirectCostPkr) / 5000) * 100,
      4
    );
  });

  it('Test 2: returns strictly negative Contribution I when price is below direct cost (PKR 1,000 and PKR 0 DIY baseline)', () => {
    const belowCost = calculateMonthlyCloseEconomics(
      withPrice(BASELINE_MONTHLY_CLOSE_INPUT, 1000, 'guessed', 'below-cost check')
    );
    expect(belowCost.contributionIPkr).toBeLessThan(0);
    expect(belowCost.contributionIPkr).toBeCloseTo(1000 - belowCost.totalDirectCostPkr, 6);
    expect(belowCost.contributionMarginPct).not.toBeNull();
    expect(belowCost.contributionMarginPct as number).toBeLessThan(0);

    const diyZero = calculateMonthlyCloseEconomics(
      withPrice(
        BASELINE_MONTHLY_CLOSE_INPUT,
        0,
        'quoted',
        'INT-01, INT-02 current Rs. 0/month DIY baseline'
      )
    );
    expect(diyZero.contributionIPkr).toBeLessThan(0);
    expect(diyZero.contributionIPkr).toBeCloseTo(-diyZero.totalDirectCostPkr, 6);
    expect(diyZero.contributionMarginPct).toBeNull();
  });

  it('Test 3: isolates single-assumption sensitivity changes (reviewMinutes and single AI task volume)', () => {
    const priced = withPrice(BASELINE_MONTHLY_CLOSE_INPUT, 5000);
    const reviewSensitivity = runSingleVariableSensitivity(priced, 'reviewMinutes');

    // Doubling reviewMinutes (25 -> 50) doubles reviewCostPkr and shifts total/contribution by +/-833.333 PKR
    expect(reviewSensitivity.double.reviewCostPkr).toBeCloseTo(1666.667, 2);
    expect(
      reviewSensitivity.double.totalDirectCostPkr -
        reviewSensitivity.base.totalDirectCostPkr
    ).toBeCloseTo(833.333, 2);
    expect(
      reviewSensitivity.double.contributionIPkr -
        reviewSensitivity.base.contributionIPkr
    ).toBeCloseTo(-833.333, 2);
    expect(reviewSensitivity.double.modelCostPkr).toBe(
      reviewSensitivity.base.modelCostPkr
    );
    expect(reviewSensitivity.double.runtimeCostPkr).toBe(
      reviewSensitivity.base.runtimeCostPkr
    );

    // Halving reviewMinutes (25 -> 12.5) halves reviewCostPkr while leaving model and runtime unchanged
    expect(reviewSensitivity.half.reviewCostPkr).toBeCloseTo(416.667, 2);
    expect(reviewSensitivity.half.modelCostPkr).toBe(
      reviewSensitivity.base.modelCostPkr
    );
    expect(reviewSensitivity.half.runtimeCostPkr).toBe(
      reviewSensitivity.base.runtimeCostPkr
    );

    // Doubling one AI task's volume (receipt_extraction) changes only that task and modelCostPkr
    const receiptSensitivity = runSingleVariableSensitivity(
      priced,
      'taskVolume:receipt_extraction'
    );
    expect(receiptSensitivity.double.perTaskCostsPkr['receipt_extraction']).toBeCloseTo(
      (receiptSensitivity.base.perTaskCostsPkr['receipt_extraction'] ?? 0) * 2,
      6
    );
    expect(receiptSensitivity.double.perTaskCostsPkr['novel_categorization']).toBe(
      receiptSensitivity.base.perTaskCostsPkr['novel_categorization']
    );
    expect(receiptSensitivity.double.perTaskCostsPkr['messy_pdf_fallback']).toBe(
      receiptSensitivity.base.perTaskCostsPkr['messy_pdf_fallback']
    );
    expect(receiptSensitivity.double.perTaskCostsPkr['exception_triage']).toBe(
      receiptSensitivity.base.perTaskCostsPkr['exception_triage']
    );
    expect(receiptSensitivity.double.perTaskCostsPkr['close_pack_narrative']).toBe(
      receiptSensitivity.base.perTaskCostsPkr['close_pack_narrative']
    );
    expect(receiptSensitivity.double.runtimeCostPkr).toBe(
      receiptSensitivity.base.runtimeCostPkr
    );
    expect(receiptSensitivity.double.reviewCostPkr).toBe(
      receiptSensitivity.base.reviewCostPkr
    );
    expect(
      receiptSensitivity.double.modelCostPkr - receiptSensitivity.base.modelCostPkr
    ).toBeCloseTo(146.97, 3);
  });

  it('Test 4: rejects invalid inputs via Zod validation (negative volumes, tokens, review minutes/rates, runtime USD, or usdToPkr <= 0)', () => {
    const base = withPrice(BASELINE_MONTHLY_CLOSE_INPUT, 5000);

    // Negative task volume
    expect(() =>
      calculateMonthlyCloseEconomics({
        ...base,
        tasks: base.tasks.map((task) =>
          task.id === 'receipt_extraction'
            ? { ...task, volume: { ...task.volume, value: -1 } }
            : task
        ),
      })
    ).toThrow();

    // Negative token count
    expect(() =>
      calculateMonthlyCloseEconomics({
        ...base,
        tasks: base.tasks.map((task) =>
          task.id === 'exception_triage' && task.layer === 'ai-model'
            ? { ...task, tokensInPerItem: { ...task.tokensInPerItem, value: -100 } }
            : task
        ),
      })
    ).toThrow();

    // Negative review minutes
    expect(() =>
      calculateMonthlyCloseEconomics({
        ...base,
        reviewMinutes: { ...base.reviewMinutes, value: -5 },
      })
    ).toThrow();

    // Negative reviewer hourly rate
    expect(() =>
      calculateMonthlyCloseEconomics({
        ...base,
        reviewerHourlyRatePkr: { ...base.reviewerHourlyRatePkr, value: -1000 },
      })
    ).toThrow();

    // Negative runtime USD
    expect(() =>
      calculateMonthlyCloseEconomics({
        ...base,
        runtimeUsd: { ...base.runtimeUsd, value: -0.01 },
      })
    ).toThrow();

    // usdToPkr <= 0
    expect(() =>
      calculateMonthlyCloseEconomics({
        ...base,
        usdToPkr: { ...base.usdToPkr, value: 0 },
      })
    ).toThrow();

    expect(() =>
      calculateMonthlyCloseEconomics({
        ...base,
        usdToPkr: { ...base.usdToPkr, value: -276 },
      })
    ).toThrow();
  });

  it('Test 5 (Step 18 measured update): lowers AI + runtime cost under gemini-3.5-flash-lite and $0 DO hibernation while keeping human review guessed', () => {
    const step13 = calculateMonthlyCloseEconomics(
      withPrice(BASELINE_MONTHLY_CLOSE_INPUT, 3500),
      PRICES
    );
    const step18 = calculateMonthlyCloseEconomics(
      STEP18_MEASURED_MONTHLY_CLOSE_INPUT,
      STEP18_PRICES
    );

    expect(step18.modelCostPkr).toBeLessThan(step13.modelCostPkr);
    expect(step18.runtimeCostPkr).toBeLessThan(step13.runtimeCostPkr);
    expect(step18.reviewCostPkr).toBeCloseTo(step13.reviewCostPkr, 6);
    expect(step18.totalDirectCostPkr).toBeLessThan(1000);
    expect(step18.contributionIPkr).toBeGreaterThan(2500);
    expect(step18.contributionMarginPct).toBeGreaterThan(70);
  });
});
