# syntax=docker/dockerfile:1.7
FROM docker.io/library/node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.15.0 --activate
WORKDIR /app

FROM base AS builder
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/mcp/package.json apps/mcp/
RUN pnpm install --frozen-lockfile

COPY packages/shared packages/shared
COPY apps/mcp apps/mcp
RUN pnpm turbo run build --filter=@street-fut/mcp...

FROM docker.io/library/node:22-alpine AS runner
ENV NODE_ENV=production \
    MCP_PORT=4200 \
    API_INTERNAL_URL=http://api:4000

COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder --chown=node:node /app/packages/shared ./packages/shared
COPY --from=builder --chown=node:node /app/apps/mcp ./apps/mcp

USER node
EXPOSE 4200

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.MCP_PORT || 4200) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/mcp/dist/http.js"]
