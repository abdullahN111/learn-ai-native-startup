/**
 * Pre-downloads `openai/privacy-filter` (4-bit ONNX weights, Apache 2.0) into
 * `MODEL_CACHE_DIR` (default `./model-cache`) so container cold starts NEVER
 * hit the network to download model weights.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, pipeline } from '@huggingface/transformers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const modelId = process.env.PRIVACY_FILTER_MODEL_ID ?? 'openai/privacy-filter';
const dtype = process.env.PRIVACY_FILTER_DTYPE ?? 'q4';
const cacheDir = path.resolve(
  process.env.PRIVACY_FILTER_CACHE_DIR ?? path.join(__dirname, '..', 'model-cache'),
);

env.cacheDir = cacheDir;
env.allowLocalModels = true;
env.allowRemoteModels = true;

console.log(
  JSON.stringify({
    event: 'download_start',
    modelId,
    dtype,
    cacheDir,
  }),
);

const t0 = performance.now();
const clf = await pipeline('token-classification', modelId, {
  dtype,
  cache_dir: cacheDir,
});

// Verify one synthetic smoke inference immediately so we confirm weights + tokenizer work offline
const sample =
  'Paid Ayesha Khan 45,000 for October, her account 0123-4567-8901, call her on 555 0142 if the bank asks.';
const raw = await clf(sample, {
  ignore_labels: ['O'],
  aggregation_strategy: 'simple',
});
const elapsedMs = Math.round(performance.now() - t0);

console.log(
  JSON.stringify(
    {
      event: 'download_and_smoke_complete',
      modelId,
      dtype,
      cacheDir,
      elapsedMs,
      rssMiB: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
      sampleSpans: raw,
    },
    null,
    2,
  ),
);
