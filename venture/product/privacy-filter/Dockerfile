# Ledger Desk — OpenAI Privacy Filter Container (`standard-1`, 4 GiB RAM)
# Bakes the Apache 2.0 `openai/privacy-filter` 4-bit ONNX weights into the image
# so Cloudflare Container cold starts NEVER download weights over the network.

FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
COPY model-cache ./model-cache

RUN npm run build

# Bake openai/privacy-filter q4 weights into /app/model-cache during image build
# (reuses pre-populated local model-cache if present, otherwise downloads during build)
ENV PRIVACY_FILTER_MODEL_ID=openai/privacy-filter
ENV PRIVACY_FILTER_DTYPE=q4
ENV PRIVACY_FILTER_CACHE_DIR=/app/model-cache
RUN test -f /app/model-cache/openai/privacy-filter/onnx/model_q4.onnx || npm run download-model

FROM node:24-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0
ENV PRIVACY_FILTER_MODEL_ID=openai/privacy-filter
ENV PRIVACY_FILTER_DTYPE=q4
ENV PRIVACY_FILTER_CACHE_DIR=/app/model-cache
ENV PRIVACY_FILTER_OFFLINE=true

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/model-cache ./model-cache

EXPOSE 8080

CMD ["node", "dist/server.js"]
