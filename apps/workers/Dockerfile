# Explorer and Press workers (Playwright + ffmpeg). Build from the repo root:
#   flyctl deploy --config apps/workers/fly.toml --dockerfile apps/workers/Dockerfile .
FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=1
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

FROM base AS deps
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/workers/package.json apps/workers/
COPY packages/db/package.json packages/db/
COPY packages/taste/package.json packages/taste/
RUN pnpm install --frozen-lockfile --filter @1press/workers...

FROM base AS runtime
WORKDIR /app
# Chromium for Playwright (same version as the lockfile), ffmpeg for interaction videos, fonts for faithful renders.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/workers/node_modules ./apps/workers/node_modules
COPY --from=deps /app/packages/db/node_modules ./packages/db/node_modules
COPY --from=deps /app/packages/taste/node_modules ./packages/taste/node_modules
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg fonts-noto fonts-noto-color-emoji fonts-liberation ca-certificates \
  && cd apps/workers && npx playwright install --with-deps chromium \
  && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/db packages/db
COPY packages/taste packages/taste
COPY apps/workers apps/workers
# Models for embeddings are fetched on first use into a volume-backed cache.
ENV NODE_ENV=production ONEPRESS_MODELS_DIR=/data/models ONEPRESS_STORAGE_DIR=/data/storage
RUN useradd --create-home --uid 1001 worker && mkdir -p /data && chown -R worker /data /ms-playwright
USER worker
WORKDIR /app/apps/workers
CMD ["pnpm", "worker"]
