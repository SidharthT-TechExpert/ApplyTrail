import {
  DEFAULT_APPLICATION_STATUSES,
  DEFAULT_JOB_SOURCES,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TIMEZONE,
} from '@jobtrack/shared';
import { AccountStatus, PrismaClient, type StatusCategory, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

function resolveBootstrapCredentials(): { email: string; password: string; timezone: string } {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? '';
  const timezone = process.env.TIMEZONE?.trim() || DEFAULT_TIMEZONE;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL must be set to a valid email address before seeding');
  }
  if (password.trim().length < 12) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 12 non-whitespace characters');
  }
  if (process.env.NODE_ENV === 'production') {
    if (email.endsWith('.local')) {
      throw new Error('Production seed cannot use a .local BOOTSTRAP_ADMIN_EMAIL');
    }
    const lowerPwd = password.trim().toLowerCase();
    if (lowerPwd.startsWith('replace-with-') || lowerPwd === 'changeme') {
      throw new Error('Production seed cannot use placeholder BOOTSTRAP_ADMIN_PASSWORD');
    }
  }

  return { email, password, timezone };
}

async function seedSystemStatuses(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    for (const status of DEFAULT_APPLICATION_STATUSES) {
      const existing = await tx.applicationStatus.findFirst({
        where: { userId: null, slug: status.slug },
        select: { id: true },
      });

      const data = {
        name: status.name,
        slug: status.slug,
        category: status.category as unknown as StatusCategory,
        color: status.color,
        sortOrder: status.sortOrder,
        isSystem: status.isSystem,
        isTerminal: status.isTerminal,
        isActive: status.isActive,
      };

      if (existing) {
        await tx.applicationStatus.update({
          where: { id: existing.id },
          data,
        });
      } else {
        await tx.applicationStatus.create({
          data: {
            ...data,
            userId: null,
          },
        });
      }
    }
  });
}

async function main(): Promise<void> {
  const { email, password, timezone } = resolveBootstrapCredentials();

  const existingOwner = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true },
  });

  const owner =
    existingOwner ??
    (await prisma.user.create({
      data: {
        email,
        fullName: 'Workspace Owner',
        passwordHash: await argon2.hash(password, {
          type: argon2.argon2id,
          memoryCost: 19456,
          timeCost: 2,
          parallelism: 1,
        }),
        role: UserRole.ADMIN,
        accountStatus: AccountStatus.ACTIVE,
        timezone,
      },
      select: { id: true, email: true, role: true },
    }));

  await prisma.userPreference.upsert({
    where: { userId: owner.id },
    update: {},
    create: {
      userId: owner.id,
      defaultReminderDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
      notificationPreferences: {
        inApp: true,
        email: true,
        browserPush: false,
        followUpAfterApplyDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
        noResponseDays: DEFAULT_REMINDER_SETTINGS.noResponseDays,
        interviewReminderHoursBefore: [...DEFAULT_REMINDER_SETTINGS.interviewReminderHoursBefore],
      },
      dashboardPreferences: {
        theme: 'system',
        defaultDateRange: 'last_30_days',
      },
      timezone,
    },
  });

  await seedSystemStatuses();

  for (const sourceName of DEFAULT_JOB_SOURCES) {
    await prisma.jobSource.upsert({
      where: {
        userId_name: {
          userId: owner.id,
          name: sourceName,
        },
      },
      update: { isDefault: true },
      create: {
        userId: owner.id,
        name: sourceName,
        isDefault: true,
      },
    });
  }

  console.log(
    `Seeded JobTrack owner (${owner.role}), ${DEFAULT_APPLICATION_STATUSES.length} system statuses, and ${DEFAULT_JOB_SOURCES.length} job sources.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Database seed failed:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
