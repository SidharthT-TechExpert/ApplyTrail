# JobTrack

A production-quality, SaaS-ready **personal job application tracking and job-search management platform** built with **React + TypeScript**, **NestJS + TypeScript**, **Prisma ORM**, **PostgreSQL (Neon)**, and **Redis + BullMQ**.

JobTrack lets you record applications manually or via SSRF-guarded URL extraction, track non-linear status transitions with permanent immutable history, schedule multiple interview rounds and automated follow-up reminders, analyze funnel conversion metrics, import/export CSVs, create/restore full backups, and oversee platform health through a protected `/admin` control plane.

> **Product Scope Note:** JobTrack tracks jobs you apply for externally. It intentionally excludes external auto-apply bots, resume/cover-letter storage, recruiter portals, social feeds, and payment billing.

## Tech Stack

- **Frontend (`apps/web`):** React 18, TypeScript, Vite, React Router v7, Tailwind CSS, shadcn/ui patterns, Lucide React, TanStack Query v5, TanStack Table v8, React Hook Form + Zod, Recharts, `@dnd-kit`, Vitest + React Testing Library, Playwright.
- **Backend (`apps/api`):** NestJS 10, TypeScript, REST API (`/api/v1`), Prisma ORM, `class-validator` / `class-transformer`, Swagger/OpenAPI, Argon2id (`argon2`), HTTP-only JWT cookies + CSRF protection, Redis (`ioredis`), BullMQ (`@nestjs/bullmq`), `nodemailer`, `web-push`, Jest.
- **Shared (`packages/shared`):** Common enums, domain types, default statuses, and constants.
- **Infrastructure (`infra/docker`):** Dockerfiles for API, standalone Worker (`main.worker.ts`), Nginx Web static server, and `docker-compose.yml`.

## Quick Start

### 1. Install Dependencies

```powershell
pnpm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and fill in your database, Redis, JWT/cookie secrets, and bootstrap owner credentials.

### 3. Start Postgres & Redis (Local Infrastructure)

```powershell
pnpm docker:up
```

### 4. Generate Prisma Client, Migrate & Seed Owner Account

```powershell
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

### 5. Run Development Servers

```powershell
pnpm dev:api
pnpm dev:worker
pnpm dev:web
```

## Available Workspace Scripts

- `pnpm dev:api` — Start NestJS REST API in watch mode
- `pnpm dev:worker` — Start standalone BullMQ background worker
- `pnpm dev:web` — Start Vite React frontend
- `pnpm build` — Build shared package, API, and Web bundles
- `pnpm typecheck` — Run TypeScript typechecking across all packages
- `pnpm lint` — Run ESLint across workspace
- `pnpm format` / `pnpm format:check` — Run Prettier formatting / verification
- `pnpm test` — Run API Jest suites and Web Vitest component suites
- `pnpm --filter @jobtrack/web test:e2e` — Run Playwright end-to-end flows against built bundle
- `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:seed` — Prisma operations

## Documentation

- [Architecture](docs/architecture.md)
- [Database Design](docs/database.md)
- [API Reference & Metric Formulas](docs/api.md)
- [Deployment & Operations](docs/deployment.md)
