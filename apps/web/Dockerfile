# Multi-stage build for apps/web (Next.js standalone)
# Usage: docker build -f apps/web/Dockerfile -t compendium-web .

ARG NODE_VERSION=24
ARG PNPM_VERSION=10.13.1

FROM node:${NODE_VERSION}-bookworm AS base
ARG PNPM_VERSION
# pnpm 11+ rejects this lockfile (it no longer reads the overrides in package.json).
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/application/package.json packages/application/
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
COPY packages/errors/package.json packages/errors/
COPY packages/intake/package.json packages/intake/
COPY packages/logging/package.json packages/logging/
COPY packages/processing/package.json packages/processing/
COPY packages/providers/package.json packages/providers/
COPY packages/retrieval/package.json packages/retrieval/
COPY packages/vault/package.json packages/vault/
COPY packages/store/package.json packages/store/
COPY packages/workers/package.json packages/workers/
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=deps /app/packages ./packages
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @alexander-llm/web build

FROM node:${NODE_VERSION}-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

# git: the vault is a git repository, which the dashboard reads through the git CLI.
RUN apt-get update && \
    apt-get install -y --no-install-recommends git && \
    rm -rf /var/lib/apt/lists/*
# A mounted vault is owned by the host user, which git refuses to read unless listed.
RUN git config --system --add safe.directory /vault

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static

# Session secret and revocation list; mount a volume here to keep them across restarts.
RUN mkdir /data && chown nextjs:nodejs /data
ENV COMP_DATA_DIR=/data

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

CMD ["node", "apps/web/server.js"]
