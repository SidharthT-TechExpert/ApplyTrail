FROM node:20-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN pnpm install --frozen-lockfile --filter @jobtrack/api...

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN pnpm --filter @jobtrack/shared build
RUN pnpm --filter @jobtrack/api exec prisma generate
RUN pnpm --filter @jobtrack/api build
RUN PRISMA_DIR="$(dirname "$(readlink -f /app/apps/api/node_modules/@prisma/client)")/.." && mkdir -p /tmp/prisma-gen && cp -r "$PRISMA_DIR/.prisma" /tmp/prisma-gen/.prisma

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/web/package.json ./apps/web/
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /tmp/prisma-gen/.prisma /tmp/prisma-gen/.prisma

RUN pnpm install --prod --frozen-lockfile --filter @jobtrack/api... \
  && PRISMA_DIR="$(dirname "$(readlink -f /app/apps/api/node_modules/@prisma/client)")/.." \
  && rm -rf "$PRISMA_DIR/.prisma" \
  && cp -r /tmp/prisma-gen/.prisma "$PRISMA_DIR/.prisma" \
  && rm -rf /tmp/prisma-gen \
  && chown -R node:node /app

USER node
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
