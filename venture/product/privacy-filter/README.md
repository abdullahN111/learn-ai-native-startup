# Ledger Desk Privacy Filter Service (`venture/product/privacy-filter/`)

Standalone Node 24 TypeScript HTTP service running **OpenAI Privacy Filter** (`openai/privacy-filter`, Apache 2.0, `q4` 4-bit ONNX weights) locally on CPU via `@huggingface/transformers` (`4.3.2`).

## Endpoints
- `GET /health` — readiness, model ID, dtype, offline cold-start time (`coldStartMs`), and Node RSS / heap memory (`rssMiB`).
- `POST /detect` — Zod-validated `{ text, operatingPoint: 'precise' | 'balanced' | 'broad', minScore? }` → `{ modelId, dtype, operatingPoint, spans, durationMs, charCount }`.

## Cloudflare Containers (`standard-1`)
- Even 4-bit weights + ONNX Runtime use **`~1.5–1.7 GiB` RSS**, far beyond a Worker isolate's `128 MiB` and beyond `lite` (`256 MiB`) and `basic` (`1 GiB`).
- Minimum safe Cloudflare Container instance type: **`standard-1`** (`4 GiB` RAM, `0.5` vCPU, `8 GB` disk; requires Workers Paid plan).
- Weights are baked into `/app/model-cache` in `Dockerfile` with `PRIVACY_FILTER_OFFLINE=true` so cold starts never download from the network.
- See `wrangler.container.example.jsonc` for the staging/production binding scaffold (held `[ ] pending` until the Step 15 deploy freeze lifts).
