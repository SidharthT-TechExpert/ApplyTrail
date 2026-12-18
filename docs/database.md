# JobTrack Database Design

JobTrack uses **PostgreSQL** (managed via **Neon** in production or Docker locally) accessed exclusively through **Prisma ORM** (`apps/api/prisma/schema.prisma`).

## Connection Strategy

- `DATABASE_URL`: Neon **pooled** connection string used by the API and worker runtimes.
- `DIRECT_URL`: Neon **direct** (unpooled) connection string used by `prisma migrate deploy` and schema management.

## Timestamp & Timezone Rules

- All database timestamps are stored in UTC (`DateTime`).
- `User.timezone` and `UserPreference.timezone` default to `Asia/Kolkata` and can be updated per account.
- Four distinct application timestamps are strictly separated:
  - `createdAt`: Record creation time.
  - `updatedAt`: Last edit to any application field.
  - `appliedAt`: Actual external submission date.
  - `statusChangedAt`: Last time `currentStatusId` changed (editing notes or priority never mutates `statusChangedAt`).

## Core Entities (`apps/api/prisma/schema.prisma`)

1. **`User` (`users`)**: `id` (UUID), `email` (unique), `passwordHash` (Argon2id), `role` (`ADMIN` | `USER`), `accountStatus` (`ACTIVE` | `INACTIVE` | `SUSPENDED`), `tokenVersion` (for immediate session revocation), `passwordChangedAt`, `timezone`.
2. **`Company` (`companies`)**: User-scoped employer directory (`name`, `website`, `logoUrl`, `location`).
3. **`JobSource` (`job_sources`)**: User-scoped sources (LinkedIn, Indeed, Company Career Page, Referral, etc.).
4. **`ApplicationStatus` (`application_statuses`)**: System defaults (`userId = null`, 13 predefined stages including `SAVED`, `IN_PROGRESS`, `INTERVIEW`, `OFFER`, `REJECTED`, `WITHDRAWN`, `CLOSED`) plus optional custom user statuses.
5. **`Application` (`applications`)**: Core user-owned record tracking company, role, `jobUrl`, `canonicalJobUrl`, `workMode`, `employmentType`, salary range, source, `currentStatusId`, `appliedAt`, `priority`, `notes`, `statusChangedAt`, `archivedAt`, and `deletedAt` (soft trash).
6. **`ApplicationStatusHistory` (`application_status_history`)**: Permanent, append-only audit timeline (`previousStatusId`, `newStatusId`, `changedByUserId`, `notes`, `changedAt`) created inside `prisma.$transaction` alongside application status transitions.
7. **`Interview` (`interviews`)**: Multiple rounds per application (`roundName`, `interviewType`, `scheduledAt`, `durationMinutes`, `timezone`, `meetingUrl`, `interviewerName`, `interviewerDetails`, `preparationNotes`, `questionsToPrepare`, `outcome`, `feedback`, `followUpNotes`).
8. **`Reminder` (`reminders`)**: Persistent reminder records (`type`, `title`, `message`, `dueAt`, `status`, `completedAt`, `notifiedAt`) backed by BullMQ delayed jobs.
9. **`Notification` (`notifications`)**: Per-channel delivery records (`IN_APP`, `EMAIL`, `BROWSER_PUSH`) tracking `PENDING` / `SENT` / `FAILED` / `READ` state and `readAt`.
10. **`PushSubscription` (`push_subscriptions`)**: Web Push endpoint + `publicKey` + `authKey` bound to `userId`.
11. **`Tag` (`tags`) & `ApplicationTag` (`application_tags`)**: Many-to-many user tags per application.
12. **`AuditLog` (`audit_logs`)**: Security and admin actions (`actorUserId`, `action`, `entityType`, `entityId`, `outcome`, `ipAddress`, `userAgent`, `metadata`).
13. **`ImportExportJob` (`import_export_jobs`)**: Auditable job history for CSV imports, exports, backups, and restores.
14. **`UserPreference` (`user_preferences`)**: Per-user `defaultReminderDays` (default `5`), `notificationPreferences`, `dashboardPreferences`, and `timezone`.

_(Note: Saved views/filters are stored in structured `UserPreference.dashboardPreferences` / user filter structures with Zod validation.)_

## Indexing Strategy

Frequently queried paths use dedicated B-tree and compound indexes including:

- `[userId, currentStatusId]` and `[userId, archivedAt, deletedAt, statusChangedAt]` on `applications`
- `[userId, appliedAt]` and `[userId, canonicalJobUrl]` (for duplicate detection) on `applications`
- `[userId, status, dueAt]` and `[userId, status, notifiedAt, dueAt]` on `reminders`
- `[applicationId, scheduledAt]` on `interviews`
- `[actorUserId, createdAt]` and `[action, createdAt]` on `audit_logs`

## Seed & Bootstrap

`apps/api/prisma/seed.ts` creates:

- The 13 default system `ApplicationStatus` rows.
- The single initial `ADMIN` owner user from `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` (hashed with Argon2id), default `UserPreference`, and starter `JobSource` entries.
