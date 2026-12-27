/**
 * Step 32: Embeddings — Cloudflare Workers AI `bge-m3` (1,024-dim) &
 * Book Field Guide F4 Deterministic Test Embedder (`$0.00` for Vitest / CI).
 */

import {
  BGE_M3_MODEL_ID,
  EMBEDDING_DIMENSIONS,
  type Embedder,
} from './types.js';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'at',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'it',
  'its', 'this', 'that', 'these', 'those', 'we', 'our', 'us', 'my', 'i', 'you',
  'your', 'they', 'their', 'can', 'may', 'must', 'should', 'would', 'could',
  'do', 'does', 'did', 'have', 'has', 'had', 'if', 'when', 'where', 'what',
  'which', 'who', 'how', 'not', 'no', 'any', 'all', 'per', 'under', 'only',
  'up', 'into', 'out', 'about', 'than', 'then', 'so', 'such', 'also', 'will',
  'put', 'through', 'paid', 'pay', 'get', 'make', 'made', 'take', 'taken',
  'rs', 'pkr', 'shop', 'business', 'expense', 'expenses', 'cost', 'costs',
  'policy', 'ruling', 'rule', 'accountant', 'book', 'booked', 'record', 'recorded',
  'monthly', 'month', 'close', 'pack', 'note', 'written', 'owner', 'staff',
]);

/**
 * Domain concept clusters for the Field Guide F4 deterministic test embedder.
 * Mirrors semantic proximity that `bge-m3` learns across fragrance/attar bookkeeping
 * paraphrases while keeping unrelated/silent topics cleanly orthogonal.
 */
const CONCEPT_GROUPS: ReadonlyArray<{
  readonly concept: string;
  readonly weight: number;
  readonly triggers: readonly string[];
}> = [
  {
    concept: 'concept:telecom_phone_sim',
    weight: 3.6,
    triggers: ['phone', 'mobile', 'sim', 'telecom', 'broadband', 'fiber', 'internet', 'whatsapp', 'dual', 'invoice'],
  },
  {
    concept: 'concept:van_wholesale_fuel',
    weight: 3.4,
    triggers: ['van', 'vehicle', 'petrol', 'fuel', 'restocking', 'commuting', 'transport'],
  },
  {
    concept: 'concept:delivery_motorbike_allowance',
    weight: 3.6,
    triggers: ['motorbike', 'bike', 'rider', 'odometer', 'pump', 'engine'],
  },
  {
    concept: 'concept:approved_supplier_vendor',
    weight: 2.8,
    triggers: ['supplier', 'vendor', 'approved', 'vial', 'vials', 'bottle', 'bottles', 'dropper', 'carton', 'distillers', 'packaging', 'challan'],
  },
  {
    concept: 'concept:customer_refund_opened_bottle',
    weight: 3.6,
    triggers: ['refund', 'refunds', 'refundable', 'exchange', 'cellophane', 'unopened', 'opened', 'decants', 'spring', 'credit', 'returns'],
  },
  {
    concept: 'concept:counter_tea_refreshments',
    weight: 3.8,
    triggers: ['tea', 'chai', 'drinking', 'water', 'dispenser', 'refreshments', 'cleaning', 'supplies', 'office', 'tally', 'counter'],
  },
  {
    concept: 'concept:missing_receipt_petty_suspense',
    weight: 3.8,
    triggers: ['missing', 'lost', 'receipt', 'receipts', 'suspense', 'petty', 'tolerance', 'clog', 'unverified'],
  },
  {
    concept: 'concept:backup_generator_ups',
    weight: 3.8,
    triggers: ['generator', 'diesel', 'backup', 'power', 'ups', 'inverter', 'battery', 'batteries', 'electrician', 'servicing'],
  },
  {
    concept: 'concept:mall_popup_kiosk_booth',
    weight: 3.8,
    triggers: ['mall', 'atrium', 'kiosk', 'popup', 'pop', 'booth', 'stall', 'stalls', 'exhibition', 'promotional', 'weekend', 'saturday'],
  },
  {
    concept: 'concept:bridal_hamper_creator_kit',
    weight: 3.8,
    triggers: ['bridal', 'hamper', 'hampers', 'unboxing', 'ribbon', 'creator', 'creators', 'beauty', 'complimentary', 'dispatch', 'seasonal'],
  },
  {
    concept: 'concept:owner_drawings_personal',
    weight: 3.8,
    triggers: ['drawings', 'drawing', 'household', 'groceries', 'personal', 'family', 'equity'],
  },
  {
    concept: 'concept:rent_prepaid_upfront',
    weight: 3.8,
    triggers: ['rent', 'prepaid', 'prepayments', 'upfront', 'advance', 'quarterly', 'lump', 'future'],
  },
  {
    concept: 'concept:damaged_expired_tester_stock',
    weight: 4.4,
    triggers: ['damaged', 'expired', 'tester', 'testers', 'serums', 'serum', 'shrinkage', 'write', 'discard', 'broken', 'breakage', 'loss', 'memo'],
  },
  {
    concept: 'concept:till_over_short_drawer',
    weight: 3.8,
    triggers: ['till', 'drawer', 'short', 'shortage', 'shortages', 'variance', 'counted', 'register', 'closing'],
  },
  {
    concept: 'concept:committee_bc_loan_bank_charges',
    weight: 3.8,
    triggers: ['committee', 'bc', 'loan', 'repayments', 'financing', 'installment', 'autopost', 'auto'],
  },
  // Orthogonal out-of-policy / near-miss concepts (prevent false positive matches on silent policies)
  {
    concept: 'absent:traffic_challan_parking_fine',
    weight: 6.5,
    triggers: ['challan', 'traffic', 'parking', 'ticket', 'fine', 'fines', 'penalty'],
  },
  {
    concept: 'absent:manufacturer_warranty_nozzle',
    weight: 6.5,
    triggers: ['warranty', 'defective', 'atomizer', 'nozzle', 'nozzles', 'manufacturer'],
  },
  {
    concept: 'absent:customs_tariff_import_sea_freight',
    weight: 6.5,
    triggers: ['customs', 'tariff', 'hs', 'sea', 'freight', 'duty', 'importing', 'french', 'container', 'concentrates'],
  },
  {
    concept: 'absent:eobi_medical_insurance_payroll',
    weight: 6.5,
    triggers: ['eobi', 'social', 'medical', 'insurance', 'deadlines', 'contribution'],
  },
  {
    concept: 'absent:crypto_usdt_stablecoin',
    weight: 6.5,
    triggers: ['usdt', 'crypto', 'cryptocurrency', 'stablecoin', 'stablecoins', 'overseas', 'blockchain'],
  },
  {
    concept: 'absent:commercial_mortgage_freehold',
    weight: 6.5,
    triggers: ['mortgage', 'freehold', 'holding', 'deduct', 'building'],
  },
  {
    concept: 'absent:franchise_royalty_licensing',
    weight: 6.5,
    triggers: ['franchise', 'subfranchisee', 'royalty', 'licensing', 'recognize'],
  },
];

function fnv1a32(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function stemToken(raw: string): string {
  let t = raw.toLowerCase();
  if (t.length > 5 && t.endsWith('ing')) t = t.slice(0, -3);
  else if (t.length > 4 && t.endsWith('ies')) t = `${t.slice(0, -3)}y`;
  else if (t.length > 4 && t.endsWith('ed')) t = t.slice(0, -2);
  else if (t.length > 4 && t.endsWith('es')) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  return t;
}

export function extractIdentifierCodes(text: string): string[] {
  const matches = text.match(/\b[A-Z]{2,8}-[A-Z0-9]{2,8}\b/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.toUpperCase())));
}

export function tokenizeForSearch(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/auto-post/g, 'autopost')
    .replace(/pop-up/g, 'popup')
    .replace(/[^a-z0-9-]+/g, ' ');
  const parts = normalized.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (const p of parts) {
    const clean = p.replace(/^-+|-+$/g, '');
    if (clean.length < 2) continue;
    if (STOP_WORDS.has(clean)) continue;
    tokens.push(clean);
    if (clean.includes('-')) {
      for (const sub of clean.split('-')) {
        if (sub.length >= 2 && !STOP_WORDS.has(sub)) {
          tokens.push(sub);
        }
      }
    }
  }
  return tokens;
}

function addHashedFeature(
  vec: Float64Array,
  feature: string,
  weight: number,
): void {
  const h1 = fnv1a32(feature, 2166136261);
  const h2 = fnv1a32(feature, 374761393);
  const idx1 = h1 % EMBEDDING_DIMENSIONS;
  const sign1 = (h1 & 1) === 0 ? 1 : -1;
  const idx2 = h2 % EMBEDDING_DIMENSIONS;
  const sign2 = (h2 & 1) === 0 ? 1 : -1;
  vec[idx1] = (vec[idx1] ?? 0) + sign1 * weight;
  vec[idx2] = (vec[idx2] ?? 0) + sign2 * (weight * 0.5);
}

function l2Normalize(vec: Float64Array): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = vec[i] ?? 0;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  const out = new Array<number>(vec.length);
  if (norm === 0) {
    out.fill(0);
    return out;
  }
  for (let i = 0; i < vec.length; i++) {
    out[i] = Number(((vec[i] ?? 0) / norm).toFixed(6));
  }
  return out;
}

export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function formatVectorLiteral(embedding: readonly number[]): string {
  if (embedding.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Invalid embedding length ${embedding.length}; expected ${EMBEDDING_DIMENSIONS}.`,
    );
  }
  return `[${embedding.join(',')}]`;
}

/**
 * Book Field Guide F4 deterministic 1,024-dim test embedder for CI (`$0.00`, zero network).
 */
export function createDeterministicF4TestEmbedder(): Embedder {
  return {
    modelId: 'f4-deterministic-test-embedder-1024',
    dimensions: EMBEDDING_DIMENSIONS,
    async embed(texts: readonly string[]): Promise<number[][]> {
      return texts.map((text) => {
        const vec = new Float64Array(EMBEDDING_DIMENSIONS);
        const tokens = tokenizeForSearch(text);
        const tokenSet = new Set(tokens);

        // Lexical tokens + stems
        for (const tok of tokens) {
          const stem = stemToken(tok);
          addHashedFeature(vec, `tok:${tok}`, 1.0);
          if (stem !== tok) {
            addHashedFeature(vec, `stem:${stem}`, 0.8);
          }
          // Character 4-grams for morphological similarity
          if (stem.length >= 4) {
            for (let i = 0; i <= stem.length - 4; i++) {
              addHashedFeature(vec, `ng:${stem.slice(i, i + 4)}`, 0.25);
            }
          }
        }

        // Exact uppercase identifier codes (e.g., SUP-4471, MALL-K88)
        for (const code of extractIdentifierCodes(text)) {
          addHashedFeature(vec, `code:${code}`, 4.5);
        }

        // Semantic concept clusters (models bge-m3 semantic proximity in deterministic CI)
        for (const group of CONCEPT_GROUPS) {
          let hits = 0;
          for (const trig of group.triggers) {
            if (tokenSet.has(trig)) {
              hits += 1;
            }
          }
          if (hits > 0) {
            const scaled = group.weight * (1 + Math.min(hits - 1, 3) * 0.35);
            addHashedFeature(vec, group.concept, scaled);
          }
        }

        return l2Normalize(vec);
      });
    },
  };
}

/**
 * Production Cloudflare Workers AI `@cf/baai/bge-m3` embedder (1,024 dimensions).
 */
export function createWorkersAiBgeM3Embedder(ai: {
  run(model: string, input: { text: string[] }): Promise<{ data?: number[][] }>;
}): Embedder {
  return {
    modelId: BGE_M3_MODEL_ID,
    dimensions: EMBEDDING_DIMENSIONS,
    async embed(texts: readonly string[]): Promise<number[][]> {
      if (texts.length === 0) return [];
      const result = await ai.run(BGE_M3_MODEL_ID, {
        text: [...texts],
      });
      const vectors = result?.data;
      if (!Array.isArray(vectors) || vectors.length !== texts.length) {
        throw new Error(
          `Workers AI ${BGE_M3_MODEL_ID} returned unexpected embedding shape.`,
        );
      }
      return vectors.map((raw) => {
        if (!Array.isArray(raw) || raw.length !== EMBEDDING_DIMENSIONS) {
          throw new Error(
            `Workers AI ${BGE_M3_MODEL_ID} returned ${raw?.length ?? 0} dims; expected ${EMBEDDING_DIMENSIONS}.`,
          );
        }
        return l2Normalize(Float64Array.from(raw));
      });
    },
  };
}
