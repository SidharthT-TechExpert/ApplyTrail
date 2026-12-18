# JobTrack Architecture

JobTrack is a **personal job application tracking and job-search management platform** built as a **modular monolith** in a `pnpm` workspace monorepo, designed for a single initial `ADMIN` owner account with a SaaS-ready multi-tenant data boundary (`userId` ownership isolation across all user-owned records).

## Explicitly Excluded Scope

JobTrack intentionally does **not** implement:

- Automated or external job application submission (LinkedIn Easy Apply, bots, etc.)
- Resume or cover-letter file uploads / storage
- Recruiter portals or social networking
- Subscriptions, payment processing, or billing

## Monorepo Layout

```text
jobtrack/
├── apps/
│   ├── api/                 # NestJS 11 REST API + standalone BullMQ worker (main.worker.ts)
│   └── web/                 # React 19 + Vite + Tailwind + shadcn/ui + Playwright E2E
├── packages/
│   └── shared/              # Shared TypeScript contracts, DTO types, enums, and defaults (@jobtrack/shared)
├── infra/
│   ├── docker/              # Multi-stage Dockerfiles for api, worker, web (Nginx)
│   └── docker-compose.yml   # Local Postgres/Redis + optional --profile app containers
├── docs/                    # Architecture, database, API, and deployment documentation
└── .env.example             # Complete environment template
```

## Backend Architecture (`apps/api`)

### Modular Monolith & Domain Modules

Registered in `apps/api/src/app.module.ts`:

- **Core Infrastructure:** `ConfigModule` (validated via `env.validation.ts`), `DatabaseModule` (`PrismaService` with Neon pooled runtime URL + direct migration URL), `RedisModule`, `QueueModule`, `HealthModule`.
- **Auth & Governance:** `AuthModule` (Argon2id hashing, HTTP-only JWT cookies, CSRF double-submit token guard, Redis `tokenVersion` revocation, login rate limiting, bootstrap-only owner model), `UsersModule` (`/users/me/preferences`), `AuditModule` (`AuditLog`), `AdminModule` (`@Roles(UserRole.ADMIN)` control plane).
- **Application Domain:** `CompaniesModule`, `JobSourcesModule`, `ApplicationStatusesModule` (13 system defaults + custom per-user statuses), `TagsModule`, `ApplicationsModule` (CRUD, SSRF-guarded URL extractor with redirect/IP validation, duplicate detector, archive/trash), `StatusHistoryModule` (permanent immutable status timeline).
- **Engagement & Analytics:** `InterviewsModule` (multiple interview rounds + 24h/1h automatic reminders), `RemindersModule` (PostgreSQL source of truth + delayed BullMQ jobs), `NotificationsModule` (In-App, SMTP Email via `nodemailer`, Browser Web Push via `web-push` with VAPID + DNS rebinding checks), `DashboardModule`, `AnalyticsModule` (`AnalyticsAggregationService` computing conversion funnels without SAVED/WITHDRAWN distortion).
- **Data Portability:** `ImportExportModule` (column-mapped CSV import with duplicate/validation reports, formula-injection-safe CSV export, versioned JSON/ZIP backup & transactional restore).

### Standalone Background Worker (`main.worker.ts`)

Background job processing runs cleanly in an independent worker process (`apps/api/src/main.worker.ts` / `WorkerModule`):

- **Queues:** `jobtrack-reminders`, `jobtrack-notifications`, `jobtrack-maintenance`.
- **Reliability:** PostgreSQL remains the source of truth for every `Reminder` and `Notification`. Delayed BullMQ jobs use versioned job IDs (`reminder:<id>:<dueAtMs>`) for idempotent dispatch, automatic rescheduling/cancellation on updates, startup reconstruction of pending reminders, exponential backoff retries, and `notifiedAt` deduplication.

### Security Controls

1. **Global NestJS Guards (`APP_GUARD`):** `JwtAuthGuard` -> `RolesGuard` -> `CsrfGuard`.
2. **IDOR Prevention:** All user queries scope by authenticated `req.user.id` derived from the verified cookie token — client-supplied `userId` values are rejected by `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`) and never trusted.
3. **Admin Privacy Boundary:** `AdminModule` provides system health, queue depth, notification delivery logs, user status governance (`ACTIVE` / `INACTIVE` / `SUSPENDED` with token revocation and self-lockout prevention), and audit logs **without exposing private application notes, job descriptions, or notification message bodies**.
4. **URL Extraction & Web Push SSRF Guards:** Only `http:` / `https:` allowed; DNS resolves public IPs before socket connection; loopback/private/link-local ranges blocked; bounded timeouts and body sizes (`4mb` JSON ceiling in `main.ts`, bounded ZIP/CSV entry decompression).

## Frontend Architecture (`apps/web`)

Feature-sliced React + TypeScript architecture:

- **Layouts:** `UserLayout` (sidebar, quick search, Quick Add modal, `NotificationBell`, theme/user actions) and separate `AdminLayout` (`/admin/*` routes gated by `AdminRoute`).
- **State & Forms:** TanStack Query v5 for API caching/invalidation (`apps/web/src/hooks/`), React Hook Form + Zod (`apps/web/src/schemas/`), TanStack Table (`DataTable`), `dnd-kit` Kanban board, Recharts visualizations (`AnalyticsCharts`), and shared timezone-aware formatting utilities (`Asia/Kolkata` initial default).
