# JobTrack Deployment & Operations Guide

## Prerequisites

- **Node.js:** `>= 20.0.0` (Dockerfiles use `node:20-alpine`)
- **pnpm:** `9.x` (workspace package manager)
- **PostgreSQL:** Neon PostgreSQL (`DATABASE_URL` pooled + `DIRECT_URL` direct) or local PostgreSQL 16 via Docker
- **Redis:** Redis 7+ for BullMQ queues, delayed reminder timers, and token-version cache

## Environment Setup

1. Copy `.env.example` to `.env` (never commit `.env`):
   - Generate strong >= 32-character secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `COOKIE_SECRET`.
   - Set `DATABASE_URL` (pooled Neon URL in production) and `DIRECT_URL` (direct Neon URL for Prisma migrations).
   - Set `REDIS_URL`.
   - Configure `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` before running the initial seed.
   - Optional notification channels: `EMAIL_PROVIDER` (`smtp`), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `EMAIL_API_KEY`, `EMAIL_FROM`, plus Web Push `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

## Database Migrations & Owner Seed

```powershell
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

For production deploys against Neon:

```powershell
pnpm --filter @jobtrack/api exec prisma migrate deploy
pnpm db:seed
```

## Running Locally (Development)

Start PostgreSQL and Redis infrastructure:

```powershell
pnpm docker:up
```

Then start the three processes in separate terminals:

```powershell
pnpm dev:api      # NestJS API on PORT (default 3001)
pnpm dev:worker   # Standalone BullMQ reminder/notification worker
pnpm dev:web      # Vite React dev server on port 5173
```

## Production Containers (`infra/docker`)

Three multi-stage Dockerfiles are provided under `infra/docker/`:

- `api.Dockerfile` — Builds `@jobtrack/shared` + `@jobtrack/api`, runs `dist/main.js` as non-root `node` user.
- `worker.Dockerfile` — Runs standalone `dist/main.worker.js` for independent queue scaling.
- `web.Dockerfile` — Builds static Vite bundle and serves it behind unprivileged Nginx (`nginxinc/nginx-unprivileged:1.27-alpine`, `infra/docker/nginx.conf`) listening on port `8080` and proxying `/api/` to `api:3001`.

Launch the full production stack with Docker Compose:

```powershell
docker compose -f infra/docker-compose.yml --profile app up -d --build
```

## Testing & Verification

```powershell
pnpm format:check
pnpm typecheck
pnpm lint
pnpm build
pnpm test
pnpm --filter @jobtrack/web test:e2e
pnpm audit --prod --audit-level=high
```

> **Note on Playwright E2E:** If Chromium has not been downloaded yet in CI/local environments, run `pnpm --filter @jobtrack/web exec playwright install chromium` before `test:e2e`.
