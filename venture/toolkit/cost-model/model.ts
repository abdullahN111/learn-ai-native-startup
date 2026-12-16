import { z } from 'zod';

export const AssumptionLabelSchema = z.enum(['measured', 'quoted', 'guessed']);
export type AssumptionLabel = z.infer<typeof AssumptionLabelSchema>;

const NonNegativeLabelledNumberSchema = z.object({
  value: z.number().finite().nonnegative(),
  label: AssumptionLabelSchema,
  source: z.string().min(1),
});

const PositiveLabelledNumberSchema = z.object({
  value: z.number().finite().positive(),
  label: AssumptionLabelSchema,
  source: z.string().min(1),
});

const ZeroLabelledNumberSchema = z.object({
  value: z.literal(0),
  label: AssumptionLabelSchema,
  source: z.string().min(1),
});

export type LabelledNumber = z.infer<typeof NonNegativeLabelledNumberSchema>;

export const ModelIdSchema = z.enum(['claude-haiku-4-5', 'claude-sonnet-4-5']);
export type ModelId = z.infer<typeof ModelIdSchema>;

export const ModelPriceSchema = z.object({
  inputPerMillionUsd: NonNegativeLabelledNumberSchema,
  outputPerMillionUsd: NonNegativeLabelledNumberSchema,
});

export const PriceTableSchema = z.object({
  dateRead: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  usdToPkr: PositiveLabelledNumberSchema,
  models: z.object({
    'claude-haiku-4-5': ModelPriceSchema,
    'claude-sonnet-4-5': ModelPriceSchema,
  }),
});

export type PriceTable = z.infer<typeof PriceTableSchema>;

/**
 * Single dated source of truth for external API token prices and FX rate.
 * All non-measured operational inputs remain explicitly labelled `guessed` or `quoted`.
 */
export const PRICES: PriceTable = PriceTableSchema.parse({
  dateRead: '2026-12-16',
  usdToPkr: {
    value: 276,
    label: 'measured',
    source: 'venture/docs/market.md reference FX rate (2026-12-16)',
  },
  models: {
    'claude-haiku-4-5': {
      inputPerMillionUsd: {
        value: 1.0,
        label: 'measured',
        source: 'Official Anthropic API pricing (2026-12-16)',
      },
      outputPerMillionUsd: {
        value: 5.0,
        label: 'measured',
        source: 'Official Anthropic API pricing (2026-12-16)',
      },
    },
    'claude-sonnet-4-5': {
      inputPerMillionUsd: {
        value: 3.0,
        label: 'measured',
        source: 'Official Anthropic API pricing (2026-12-16)',
      },
      outputPerMillionUsd: {
        value: 15.0,
        label: 'measured',
        source: 'Official Anthropic API pricing (2026-12-16)',
      },
    },
  },
});

const PlainCodeTaskSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  layer: z.literal('plain-code'),
  engine: z.literal('deterministic-ts'),
  volume: NonNegativeLabelledNumberSchema,
  tokensInPerItem: ZeroLabelledNumberSchema,
  tokensOutPerItem: ZeroLabelledNumberSchema,
});

const AiModelTaskSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  layer: z.literal('ai-model'),
  model: ModelIdSchema,
  volume: NonNegativeLabelledNumberSchema,
  tokensInPerItem: NonNegativeLabelledNumberSchema,
  tokensOutPerItem: NonNegativeLabelledNumberSchema,
});

export const WorkTaskSchema = z.discriminatedUnion('layer', [
  PlainCodeTaskSchema,
  AiModelTaskSchema,
]);
export type WorkTask = z.infer<typeof WorkTaskSchema>;

export const MonthlyCloseInputSchema = z.object({
  tasks: z.array(WorkTaskSchema).min(1),
  runtimeUsd: NonNegativeLabelledNumberSchema,
  reviewMinutes: NonNegativeLabelledNumberSchema,
  reviewerHourlyRatePkr: NonNegativeLabelledNumberSchema,
  usdToPkr: PositiveLabelledNumberSchema,
  pricePerClosePkr: NonNegativeLabelledNumberSchema,
});

export type MonthlyCloseInput = z.infer<typeof MonthlyCloseInputSchema>;

export interface MonthlyCloseEconomics {
  perTaskCostsPkr: Record<string, number>;
  modelCostPkr: number;
  runtimeCostPkr: number;
  reviewCostPkr: number;
  totalDirectCostPkr: number;
  pricePerClosePkr: number;
  contributionIPkr: number;
  contributionMarginPct: number | null;
}

export type TopLevelSensitivityVariable =
  | 'reviewMinutes'
  | 'reviewerHourlyRatePkr'
  | 'runtimeUsd'
  | 'usdToPkr'
  | 'pricePerClosePkr'
  | 'allAiTokens';

export type SensitivityVariable =
  | TopLevelSensitivityVariable
  | `taskVolume:${string}`
  | `taskTokens:${string}`;

export interface SensitivityResult {
  variable: SensitivityVariable;
  base: MonthlyCloseEconomics;
  half: MonthlyCloseEconomics;
  double: MonthlyCloseEconomics;
  contributionSwingPkr: number;
}

/**
 * Baseline 1-shop-month input matching venture/toolkit/cost-model/SPEC.md.
 * Because Step 6 was tested out in Step 00, all operational volumes, tokens,
 * runtime, and reviewer assumptions are explicitly labelled `guessed`.
 */
export const BASELINE_MONTHLY_CLOSE_INPUT: MonthlyCloseInput =
  MonthlyCloseInputSchema.parse({
    tasks: [
      {
        id: 'repeat_categorization',
        name: 'Repeat-rule transaction categorization',
        layer: 'plain-code',
        engine: 'deterministic-ts',
        volume: {
          value: 150,
          label: 'guessed',
          source: 'Step 2 baseline: 50% of 300 monthly lines matched by deterministic rules',
        },
        tokensInPerItem: {
          value: 0,
          label: 'measured',
          source: 'Deterministic TypeScript uses zero model tokens',
        },
        tokensOutPerItem: {
          value: 0,
          label: 'measured',
          source: 'Deterministic TypeScript uses zero model tokens',
        },
      },
      {
        id: 'statement_and_till_tieouts',
        name: 'Bank/wallet/POS/COD & daily till tie-outs',
        layer: 'plain-code',
        engine: 'deterministic-ts',
        volume: {
          value: 34,
          label: 'guessed',
          source: 'Step 2 baseline: 2 bank/wallet + 2 POS/COD + 30 daily till totals',
        },
        tokensInPerItem: {
          value: 0,
          label: 'measured',
          source: 'Deterministic TypeScript uses zero model tokens',
        },
        tokensOutPerItem: {
          value: 0,
          label: 'measured',
          source: 'Deterministic TypeScript uses zero model tokens',
        },
      },
      {
        id: 'close_pack_build',
        name: 'Close Pack P&L arithmetic & PDF build',
        layer: 'plain-code',
        engine: 'deterministic-ts',
        volume: {
          value: 1,
          label: 'measured',
          source: 'Fixed by definition: 1 Monthly Close Pack per job',
        },
        tokensInPerItem: {
          value: 0,
          label: 'measured',
          source: 'Deterministic TypeScript uses zero model tokens',
        },
        tokensOutPerItem: {
          value: 0,
          label: 'measured',
          source: 'Deterministic TypeScript uses zero model tokens',
        },
      },
      {
        id: 'receipt_extraction',
        name: 'Receipt, supplier bill & screenshot extraction',
        layer: 'ai-model',
        model: 'claude-haiku-4-5',
        volume: {
          value: 150,
          label: 'guessed',
          source: 'Step 2 baseline: ~5 receipts/bills/screenshots per day',
        },
        tokensInPerItem: {
          value: 1800,
          label: 'guessed',
          source: 'Step 2 estimate: receipt image + extraction prompt',
        },
        tokensOutPerItem: {
          value: 350,
          label: 'guessed',
          source: 'Step 2 estimate: structured JSON line-item extraction',
        },
      },
      {
        id: 'novel_categorization',
        name: 'Novel transaction categorization',
        layer: 'ai-model',
        model: 'claude-haiku-4-5',
        volume: {
          value: 150,
          label: 'guessed',
          source: 'Step 2 baseline: 50% of 300 monthly lines needing AI categorization',
        },
        tokensInPerItem: {
          value: 600,
          label: 'guessed',
          source: 'Step 2 estimate: transaction description + KSoR rule context',
        },
        tokensOutPerItem: {
          value: 150,
          label: 'guessed',
          source: 'Step 2 estimate: category, KSoR citation, and flag output',
        },
      },
      {
        id: 'messy_pdf_fallback',
        name: 'Messy-PDF extraction fallback',
        layer: 'ai-model',
        model: 'claude-haiku-4-5',
        volume: {
          value: 1,
          label: 'guessed',
          source: 'Step 2 baseline: 1 non-standard bank/courier PDF per month',
        },
        tokensInPerItem: {
          value: 8000,
          label: 'guessed',
          source: 'Step 2 estimate: multi-page PDF fallback prompt',
        },
        tokensOutPerItem: {
          value: 2000,
          label: 'guessed',
          source: 'Step 2 estimate: structured statement rows JSON',
        },
      },
      {
        id: 'exception_triage',
        name: 'Exception triage & WhatsApp follow-up',
        layer: 'ai-model',
        model: 'claude-sonnet-4-5',
        volume: {
          value: 20,
          label: 'guessed',
          source: 'Step 2 baseline: 20 flagged exceptions per shop-month',
        },
        tokensInPerItem: {
          value: 2000,
          label: 'guessed',
          source: 'Step 2 estimate: exception context + KSoR rules + history',
        },
        tokensOutPerItem: {
          value: 400,
          label: 'guessed',
          source: 'Step 2 estimate: triage summary + owner WhatsApp prompt',
        },
      },
      {
        id: 'close_pack_narrative',
        name: 'Close Pack handover narrative',
        layer: 'ai-model',
        model: 'claude-sonnet-4-5',
        volume: {
          value: 1,
          label: 'measured',
          source: 'Fixed by definition: 1 handover narrative per Monthly Close Pack',
        },
        tokensInPerItem: {
          value: 6000,
          label: 'guessed',
          source: 'Step 2 estimate: deterministic P&L + Exception Summary JSON',
        },
        tokensOutPerItem: {
          value: 1200,
          label: 'guessed',
          source: 'Step 2 estimate: owner & tax-adviser handover summary',
        },
      },
    ],
    runtimeUsd: {
      value: 0.35,
      label: 'guessed',
      source: 'Step 2 estimate: Cloudflare Workers/Workflows/DO + R2 + Neon + WhatsApp API',
    },
    reviewMinutes: {
      value: 25,
      label: 'guessed',
      source: 'Step 2 baseline: midpoint between founders.md 15-20 min target and 35-45 min cap',
    },
    reviewerHourlyRatePkr: {
      value: 2000,
      label: 'guessed',
      source: 'Step 2 estimate: unquoted burst ACCA/CA finalist close-week rate',
    },
    usdToPkr: PRICES.usdToPkr,
    pricePerClosePkr: {
      value: 0,
      label: 'quoted',
      source: 'INT-01 & INT-02 current Rs. 0/month ongoing bookkeeping spend baseline',
    },
  });

export function calculateMonthlyCloseEconomics(
  rawInput: MonthlyCloseInput,
  rawPrices: PriceTable = PRICES
): MonthlyCloseEconomics {
  const input = MonthlyCloseInputSchema.parse(rawInput);
  const prices = PriceTableSchema.parse(rawPrices);

  const fx = input.usdToPkr.value;
  const perTaskCostsPkr: Record<string, number> = {};
  let modelCostPkr = 0;

  for (const task of input.tasks) {
    if (task.layer === 'plain-code') {
      perTaskCostsPkr[task.id] = 0;
      continue;
    }

    const modelPrice = prices.models[task.model];
    const totalInputTokens = task.volume.value * task.tokensInPerItem.value;
    const totalOutputTokens = task.volume.value * task.tokensOutPerItem.value;

    const inputCostUsd =
      (totalInputTokens / 1_000_000) * modelPrice.inputPerMillionUsd.value;
    const outputCostUsd =
      (totalOutputTokens / 1_000_000) * modelPrice.outputPerMillionUsd.value;

    const taskCostPkr = (inputCostUsd + outputCostUsd) * fx;
    perTaskCostsPkr[task.id] = taskCostPkr;
    modelCostPkr += taskCostPkr;
  }

  const runtimeCostPkr = input.runtimeUsd.value * fx;
  const reviewCostPkr =
    (input.reviewMinutes.value / 60) * input.reviewerHourlyRatePkr.value;
  const totalDirectCostPkr = modelCostPkr + runtimeCostPkr + reviewCostPkr;
  const pricePerClosePkr = input.pricePerClosePkr.value;
  const contributionIPkr = pricePerClosePkr - totalDirectCostPkr;
  const contributionMarginPct =
    pricePerClosePkr > 0 ? (contributionIPkr / pricePerClosePkr) * 100 : null;

  return {
    perTaskCostsPkr,
    modelCostPkr,
    runtimeCostPkr,
    reviewCostPkr,
    totalDirectCostPkr,
    pricePerClosePkr,
    contributionIPkr,
    contributionMarginPct,
  };
}

function scaleSingleVariable(
  input: MonthlyCloseInput,
  variable: SensitivityVariable,
  multiplier: number
): MonthlyCloseInput {
  if (variable === 'reviewMinutes') {
    return {
      ...input,
      reviewMinutes: {
        ...input.reviewMinutes,
        value: input.reviewMinutes.value * multiplier,
      },
    };
  }
  if (variable === 'reviewerHourlyRatePkr') {
    return {
      ...input,
      reviewerHourlyRatePkr: {
        ...input.reviewerHourlyRatePkr,
        value: input.reviewerHourlyRatePkr.value * multiplier,
      },
    };
  }
  if (variable === 'runtimeUsd') {
    return {
      ...input,
      runtimeUsd: {
        ...input.runtimeUsd,
        value: input.runtimeUsd.value * multiplier,
      },
    };
  }
  if (variable === 'usdToPkr') {
    return {
      ...input,
      usdToPkr: {
        ...input.usdToPkr,
        value: input.usdToPkr.value * multiplier,
      },
    };
  }
  if (variable === 'pricePerClosePkr') {
    return {
      ...input,
      pricePerClosePkr: {
        ...input.pricePerClosePkr,
        value: input.pricePerClosePkr.value * multiplier,
      },
    };
  }
  if (variable === 'allAiTokens') {
    return {
      ...input,
      tasks: input.tasks.map((task) =>
        task.layer === 'ai-model'
          ? {
              ...task,
              tokensInPerItem: {
                ...task.tokensInPerItem,
                value: task.tokensInPerItem.value * multiplier,
              },
              tokensOutPerItem: {
                ...task.tokensOutPerItem,
                value: task.tokensOutPerItem.value * multiplier,
              },
            }
          : task
      ),
    };
  }

  if (variable.startsWith('taskVolume:')) {
    const taskId = variable.slice('taskVolume:'.length);
    const exists = input.tasks.some((t) => t.id === taskId);
    if (!exists) {
      throw new Error(`Unknown task ID in sensitivity variable: ${variable}`);
    }
    return {
      ...input,
      tasks: input.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              volume: { ...task.volume, value: task.volume.value * multiplier },
            }
          : task
      ),
    };
  }

  if (variable.startsWith('taskTokens:')) {
    const taskId = variable.slice('taskTokens:'.length);
    const exists = input.tasks.some((t) => t.id === taskId && t.layer === 'ai-model');
    if (!exists) {
      throw new Error(`Unknown AI task ID in sensitivity variable: ${variable}`);
    }
    return {
      ...input,
      tasks: input.tasks.map((task) =>
        task.id === taskId && task.layer === 'ai-model'
          ? {
              ...task,
              tokensInPerItem: {
                ...task.tokensInPerItem,
                value: task.tokensInPerItem.value * multiplier,
              },
              tokensOutPerItem: {
                ...task.tokensOutPerItem,
                value: task.tokensOutPerItem.value * multiplier,
              },
            }
          : task
      ),
    };
  }

  throw new Error(`Unsupported sensitivity variable: ${String(variable)}`);
}

export function runSingleVariableSensitivity(
  rawInput: MonthlyCloseInput,
  variable: SensitivityVariable,
  rawPrices: PriceTable = PRICES
): SensitivityResult {
  const input = MonthlyCloseInputSchema.parse(rawInput);
  const prices = PriceTableSchema.parse(rawPrices);

  const base = calculateMonthlyCloseEconomics(input, prices);
  const half = calculateMonthlyCloseEconomics(
    scaleSingleVariable(input, variable, 0.5),
    prices
  );
  const double = calculateMonthlyCloseEconomics(
    scaleSingleVariable(input, variable, 2.0),
    prices
  );

  return {
    variable,
    base,
    half,
    double,
    contributionSwingPkr: Math.abs(half.contributionIPkr - double.contributionIPkr),
  };
}
