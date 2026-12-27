import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, pipeline } from '@huggingface/transformers';
import {
  PrivacyLabelSchema,
  type DetectedSpan,
  type DetectResponse,
  type OperatingPoint,
  type PrivacyLabel,
} from './schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_MODEL_ID =
  process.env.PRIVACY_FILTER_MODEL_ID ?? 'openai/privacy-filter';
export const DEFAULT_DTYPE = process.env.PRIVACY_FILTER_DTYPE ?? 'q4';
export const DEFAULT_CACHE_DIR = path.resolve(
  process.env.PRIVACY_FILTER_CACHE_DIR ??
    path.join(__dirname, '..', 'model-cache'),
);

/**
 * Default per-operating-point score thresholds on top of token-classification scores.
 * Calibrated for precision vs. recall trade-offs:
 * - `precise`: higher threshold (0.72) to avoid false-masking business/shop names
 * - `balanced`: default threshold (0.45)
 * - `broad`: lower threshold (0.20) to maximize recall on irreversible egress flows
 */
export const OPERATING_POINT_THRESHOLDS: Readonly<
  Record<OperatingPoint, number>
> = {
  precise: 0.72,
  balanced: 0.45,
  broad: 0.2,
};

interface RawTokenPrediction {
  readonly entity?: string;
  readonly entity_group?: string;
  readonly score?: number;
  readonly word?: string;
  readonly index?: number;
  readonly start?: number | null;
  readonly end?: number | null;
}

type TokenClassifierFn = (
  text: string,
  options?: Record<string, unknown>,
) => Promise<unknown>;

function normalizePrivacyLabel(rawLabel: string | undefined): PrivacyLabel | null {
  if (!rawLabel) return null;
  const trimmed = rawLabel.trim();
  if (!trimmed || trimmed === 'O' || trimmed === 'o') return null;
  // Strip BIO / BIOES prefix (e.g., B-private_person, I-PRIVATE_PERSON, S-account_number)
  const stripped = trimmed.replace(/^[BIES]-/i, '').toLowerCase();
  const parsed = PrivacyLabelSchema.safeParse(stripped);
  return parsed.success ? parsed.data : null;
}

function cleanTokenPiece(piece: string): string {
  // Handle SentencePiece (▁) and GPT-2/BPE (Ġ / Ċ) markers if tokenizer didn't strip them
  return piece
    .replace(/^[▁Ġ]+/, '')
    .replace(/^##/, '')
    .replace(/Ċ/g, '\n');
}

/**
 * Converts raw token-classification pipeline predictions into merged, character-aligned
 * spans strictly within `[0, text.length]`.
 */
export function alignAndMergePredictions(
  text: string,
  rawPredictions: readonly RawTokenPrediction[],
  minScore: number,
): DetectedSpan[] {
  const candidates: Array<{
    label: PrivacyLabel;
    start: number;
    end: number;
    score: number;
  }> = [];

  let cursor = 0;

  for (const pred of rawPredictions) {
    const label = normalizePrivacyLabel(pred.entity_group ?? pred.entity);
    if (!label) continue;
    const score = typeof pred.score === 'number' ? pred.score : 0;
    if (score < minScore) continue;

    let start: number | undefined;
    let end: number | undefined;

    if (
      typeof pred.start === 'number' &&
      typeof pred.end === 'number' &&
      pred.start >= 0 &&
      pred.end > pred.start &&
      pred.end <= text.length
    ) {
      start = pred.start;
      end = pred.end;
      cursor = Math.max(cursor, end);
    } else if (typeof pred.word === 'string' && pred.word.length > 0) {
      const piece = cleanTokenPiece(pred.word).trim();
      if (piece.length > 0) {
        const idx = text.indexOf(piece, cursor);
        const fallbackIdx = idx >= 0 ? idx : text.indexOf(piece);
        if (fallbackIdx >= 0) {
          start = fallbackIdx;
          end = fallbackIdx + piece.length;
          cursor = end;
        }
      }
    }

    if (start === undefined || end === undefined || end <= start) continue;

    // Trim leading/trailing whitespace from span offsets
    while (start < end && /\s/.test(text[start] ?? '')) start += 1;
    while (end > start && /\s/.test(text[end - 1] ?? '')) end -= 1;
    if (end <= start) continue;

    candidates.push({ label, start, end, score });
  }

  // Sort by start offset and merge overlapping or whitespace/hyphen-adjacent same-label spans
  candidates.sort((a, b) => a.start - b.start || b.end - a.end);

  const merged: DetectedSpan[] = [];
  for (const c of candidates) {
    const prev = merged[merged.length - 1];
    if (prev && prev.label === c.label) {
      const gap = c.start <= prev.end ? '' : text.slice(prev.end, c.start);
      if (c.start <= prev.end || /^[\s\-/]*$/.test(gap)) {
        const newEnd = Math.max(prev.end, c.end);
        const newScore = Number(Math.max(prev.score, c.score).toFixed(4));
        merged[merged.length - 1] = {
          label: prev.label,
          text: text.slice(prev.start, newEnd),
          start: prev.start,
          end: newEnd,
          score: newScore,
          source: 'model',
        };
        continue;
      }
    }

    merged.push({
      label: c.label,
      text: text.slice(c.start, c.end),
      start: c.start,
      end: c.end,
      score: Number(c.score.toFixed(4)),
      source: 'model',
    });
  }

  return merged;
}

export class PrivacyFilterDetector {
  #classifier: TokenClassifierFn | null = null;
  #loadPromise: Promise<TokenClassifierFn> | null = null;
  #coldStartMs: number | null = null;
  readonly modelId: string;
  readonly dtype: string;
  readonly cacheDir: string;
  readonly offlineOnly: boolean;

  constructor(options?: {
    readonly modelId?: string;
    readonly dtype?: string;
    readonly cacheDir?: string;
    readonly offlineOnly?: boolean;
  }) {
    this.modelId = options?.modelId ?? DEFAULT_MODEL_ID;
    this.dtype = options?.dtype ?? DEFAULT_DTYPE;
    this.cacheDir = options?.cacheDir ?? DEFAULT_CACHE_DIR;
    this.offlineOnly =
      options?.offlineOnly ?? process.env.PRIVACY_FILTER_OFFLINE === 'true';
  }

  get loaded(): boolean {
    return this.#classifier !== null;
  }

  get coldStartMs(): number | null {
    return this.#coldStartMs;
  }

  async ensureLoaded(): Promise<TokenClassifierFn> {
    if (this.#classifier) return this.#classifier;
    if (this.#loadPromise) return this.#loadPromise;

    this.#loadPromise = (async () => {
      const t0 = performance.now();
      env.cacheDir = this.cacheDir;
      env.allowLocalModels = true;
      env.allowRemoteModels = !this.offlineOnly;

      const clf = (await pipeline('token-classification', this.modelId, {
        dtype: this.dtype as 'q4',
        cache_dir: this.cacheDir,
      })) as unknown as TokenClassifierFn;

      this.#coldStartMs = Math.round(performance.now() - t0);
      this.#classifier = clf;
      return clf;
    })();

    return this.#loadPromise;
  }

  async detect(params: {
    readonly text: string;
    readonly operatingPoint: OperatingPoint;
    readonly minScore?: number | undefined;
  }): Promise<DetectResponse> {
    const t0 = performance.now();
    const text = params.text;

    if (text.trim().length === 0) {
      return {
        modelId: this.modelId,
        dtype: this.dtype,
        operatingPoint: params.operatingPoint,
        spans: [],
        durationMs: 0,
        charCount: text.length,
      };
    }

    const clf = await this.ensureLoaded();
    const raw = (await clf(text, {
      ignore_labels: ['O'],
      aggregation_strategy: 'simple',
    })) as RawTokenPrediction[];

    const threshold =
      params.minScore ?? OPERATING_POINT_THRESHOLDS[params.operatingPoint];
    const spans = alignAndMergePredictions(
      text,
      Array.isArray(raw) ? raw : [],
      threshold,
    );

    const durationMs = Math.round((performance.now() - t0) * 100) / 100;
    return {
      modelId: this.modelId,
      dtype: this.dtype,
      operatingPoint: params.operatingPoint,
      spans,
      durationMs,
      charCount: text.length,
    };
  }
}
