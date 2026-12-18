# JobTrack REST API Reference

All endpoints are served under `/api/v1`. OpenAPI/Swagger documentation is mounted when `NODE_ENV !== 'production'` (see `apps/api/src/main.ts`).

## Authentication & Request Conventions

- **Authentication:** HTTP-only `access_token` and `refresh_token` cookies set on `POST /api/v1/auth/login` and `POST /api/v1/auth/register` (and rotated on `POST /api/v1/auth/refresh` and `POST /api/v1/auth/change-password`).
- **CSRF Protection:** State-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`) require the `X-CSRF-Token` header obtained from `GET /api/v1/auth/csrf` / CSRF cookie.
- **Validation:** All DTOs enforce `whitelist: true` and `forbidNonWhitelisted: true`.

## Endpoint Groups

### Auth & User Preferences

- `GET /auth/csrf` — Issue CSRF token cookie + token payload.
- `GET /auth/config` — Public auth capability status (`publicRegistrationEnabled`).
- `POST /auth/register` — Self-registration (`USER` role, Argon2id hash, starter job sources/preferences) when `PUBLIC_REGISTRATION_ENABLED=true`.
- `POST /auth/login` — Rate-limited credential login with Argon2id verification.
- `POST /auth/logout` — Clears auth cookies, bumps `tokenVersion` in DB/Redis, records audit event.
- `POST /auth/refresh` — Rotates access/refresh cookies if `tokenVersion` is still valid.
- `GET /auth/me` — Returns current authenticated user profile (no `passwordHash`).
- `POST /auth/change-password` — Verifies current password, re-hashes with Argon2id, revokes active tokens.
- `GET /users/me` & `PATCH /users/me` — Read/update current user profile settings (`timezone`).
- `GET /users/me/preferences` & `PATCH /users/me/preferences` — Manage timezone, default reminder days, and notification channel settings.

### Reference Data

- `GET|POST /job-sources` — List and create user job sources.
- `GET|POST /application-statuses` & `PATCH /application-statuses/:id` — List system + custom statuses and create/update custom statuses.
- `GET|POST /tags` & `DELETE /tags/:id` — Manage user tags.
- `GET|POST /companies` & `PATCH /companies/:id` — Manage companies owned by the current user.

### Applications & Status History

- `GET /applications` — Paginated, sortable, filterable list (`q`, `statusId`, `statusCategory`, `jobSourceId`, `workMode`, `employmentType`, `priority`, `tagId`, `archiveState=active|archived|trashed|all`, `appliedFrom`, `appliedTo`, `updatedFrom`, `updatedTo`, `salaryMin`, `salaryMax`, `followUpDue`, `sortBy`, `sortOrder`, `page`, `limit`).
- `POST /applications` — Create application + company upsert + initial `ApplicationStatusHistory` + optional auto follow-up reminder inside a transaction.
- `POST /applications/extract` — SSRF-guarded URL metadata & JSON-LD `JobPosting` extractor returning a draft preview.
- `POST /applications/duplicates` — Normalized company/title/canonical URL duplicate check.
- `GET /applications/saved-views` | `POST /applications/saved-views` | `DELETE /applications/saved-views/:viewId` — Manage reusable saved filter views.
- `GET|PATCH|DELETE /applications/:id` — Retrieve details (including interviews, reminders, tags, timeline), edit metadata (without mutating `statusChangedAt`), or permanently delete.
- `PATCH /applications/:id/status` — Atomically update `currentStatusId`, set `statusChangedAt`, and append permanent `ApplicationStatusHistory`.
- `GET /applications/:id/history` — Read permanent status timeline.
- `POST /applications/:id/archive` | `/restore` | `/trash` — Archive, restore from archive/trash, or soft-delete.

### Interviews, Reminders & Notifications

- `GET|POST /interviews` & `GET|PATCH|DELETE /interviews/:id` — Manage multiple interview rounds; upcoming interviews automatically schedule 24h and 1h reminders when enabled in user preferences.
- `GET|POST /reminders` & `GET|PATCH|DELETE /reminders/:id` — Create/update/delete persistent reminders synced with BullMQ delayed jobs.
- `POST /reminders/:id/complete` | `POST /reminders/:id/snooze` — Complete or snooze reminder and cancel/reschedule queued jobs.
- `GET /notifications` — List notifications (`?unreadOnly=true|false`).
- `PATCH /notifications/:id/read` & `POST /notifications/read-all` — Mark notifications read.
- `GET /notifications/push-public-key` — Get Web Push VAPID public key.
- `POST /notifications/push-subscriptions` & `DELETE /notifications/push-subscriptions` — Register or remove browser Web Push VAPID subscriptions.

### Dashboard & Analytics

- `GET /dashboard/overview` | `/dashboard/trends` | `/dashboard/funnel`
- `GET /analytics/overview` | `/analytics/sources` | `/analytics/status-duration`

#### Documented Analytics Metric Formulas

1. **Submitted Denominator (`submittedDenominator`):** Applications with `appliedAt !== null`, excluding `SAVED` drafts and `WITHDRAWN` applications so unsubmitted or withdrawn records never distort submission conversion rates.
2. **Response Rate (`responseRatePct`):** Submitted applications with ≥ 1 `Interview` or moving past `interested-saved` / `applied` / `application-viewed` / `no-response-ghosted` into Screening, Assessment, `INTERVIEW`, `OFFER`, or `REJECTED` ÷ `submittedDenominator` × 100.
3. **Interview Conversion Rate (`interviewConversionRatePct`):** Submitted applications with ≥ 1 `Interview` or reaching `INTERVIEW` / `OFFER` status (currently or in history) ÷ `submittedDenominator` × 100.
4. **Offer Conversion Rate (`offerConversionRatePct`):** Submitted applications reaching `OFFER` status (currently or in history) ÷ `submittedDenominator` × 100.
5. **Rejection Rate (`rejectionRatePct`):** Submitted applications currently in `REJECTED` category ÷ `submittedDenominator` × 100.

### Import / Export & Backup / Restore

- `POST /import-export/csv/import` — Column-mapped CSV import (`mode='preview'` validation or `mode='commit'` commit, plus optional `skipDuplicates`) returning invalid row details, duplicates, and created counts.
- `POST /import-export/csv/export` — Formula-injection-safe CSV export (`all`, `filtered`, or `selected`).
- `POST /import-export/backup` — Generate versioned `1.0` JSON or ZIP full backup (explicitly excludes `passwordHash`, secrets, and push auth tokens).
- `POST /import-export/restore` — Bounded-size validated preview (`mode='preview'`) or transactional restore (`mode='commit'` + `confirm=true`) preserving existing records cleanly.
- `GET /import-export/jobs` — User import/export/backup job history.

### Admin Control Plane (`ADMIN` Role Only)

- `GET /admin/overview` — Platform totals, health status, queue counts, notification delivery stats, recent audit events.
- `GET /admin/users` | `GET /admin/users/:id` | `PATCH /admin/users/:id/status` — User governance (`ACTIVE` / `INACTIVE` / `SUSPENDED`) with self-lockout protection and privacy-safe usage counts only (no private application notes/descriptions).
- `GET /admin/audit-logs` — Searchable security & admin audit trail.
- `GET /admin/system/health` — Live DB/Redis connectivity check.
- `GET /admin/queues` — BullMQ `jobtrack-reminders`, `jobtrack-notifications`, and `jobtrack-maintenance` queue counts and failed job summaries.
- `GET /admin/notifications` — Platform delivery status logs without private message bodies.
- `GET /admin/import-export/jobs` — Platform import/export/backup job monitor.
- `GET /admin/config` — Non-secret system configuration summary.

### Health

- `GET /health` — Public dependency readiness probe (PostgreSQL + Redis latency).
