import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import {
  DEFAULT_REMINDER_SETTINGS,
  NotificationChannel,
  type NotificationItem,
  type NotificationPreferencesConfig,
  NotificationStatus,
  ReminderStatus,
} from '@jobtrack/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import nodemailer from 'nodemailer';
import webpush from 'web-push';
import { isPrivateOrReservedIp } from '../../common/utils/network.util';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';
import { RedisService } from '../../redis/redis.service';
import type { CreatePushSubscriptionDto, ListNotificationsQueryDto } from './dto/notifications.dto';

function isPlaceholderValue(value: string): boolean {
  const norm = value.trim().toLowerCase();
  return !norm || norm.startsWith('replace-with-') || norm === 'changeme';
}

function mapNotification(row: {
  id: string;
  type: string;
  title: string;
  message: string;
  channel: string;
  status: string;
  readAt: Date | null;
  createdAt: Date;
}): NotificationItem {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    channel: row.channel as NotificationChannel,
    status: row.status as NotificationStatus,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    @InjectQueue(JOBTRACK_QUEUES.NOTIFICATIONS) private readonly notificationsQueue: Queue,
  ) {}

  async list(
    userId: string,
    query: ListNotificationsQueryDto = {},
  ): Promise<{ items: NotificationItem[]; unreadCount: number }> {
    const limit = Math.min(Math.max(query.limit ?? 30, 1), 100);
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: {
          userId,
          channel: NotificationChannel.IN_APP,
          ...(query.unreadOnly ? { readAt: null } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      this.prisma.notification.count({
        where: {
          userId,
          channel: NotificationChannel.IN_APP,
          readAt: null,
        },
      }),
    ]);

    return {
      items: rows.map(mapNotification),
      unreadCount,
    };
  }

  async markRead(userId: string, id: string): Promise<NotificationItem> {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true, readAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Notification not found');
    }

    const updated = await this.prisma.notification.update({
      where: { id },
      data: {
        status: NotificationStatus.READ,
        readAt: existing.readAt ?? new Date(),
      },
    });
    return mapNotification(updated);
  }

  async markAllRead(userId: string): Promise<{ updatedCount: number }> {
    const res = await this.prisma.notification.updateMany({
      where: { userId, channel: NotificationChannel.IN_APP, readAt: null },
      data: { status: NotificationStatus.READ, readAt: new Date() },
    });
    return { updatedCount: res.count };
  }

  getVapidPublicKey(): { publicKey: string | null } {
    const key = this.configService.get<string>('vapid.publicKey') ?? '';
    return {
      publicKey: isPlaceholderValue(key) ? null : key,
    };
  }

  private async assertSafePushEndpoint(rawEndpoint: string): Promise<string> {
    let parsed: URL;
    try {
      parsed = new URL(rawEndpoint.trim());
    } catch {
      throw new BadRequestException('Invalid push subscription endpoint URL');
    }

    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      throw new BadRequestException('Push subscription endpoint must be a clean HTTPS URL');
    }

    const host = parsed.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, '')
      .replace(/\.+$/, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      throw new BadRequestException('Push subscription endpoint host is not allowed');
    }

    if (isIP(host) !== 0) {
      if (isPrivateOrReservedIp(host)) {
        throw new BadRequestException('Push subscription endpoint IP is not allowed');
      }
      return parsed.toString();
    }

    try {
      const addresses = await lookup(host, { all: true });
      if (
        addresses.length === 0 ||
        addresses.some((entry) => isPrivateOrReservedIp(entry.address))
      ) {
        throw new BadRequestException(
          'Push subscription endpoint resolves to a restricted address',
        );
      }
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('Push subscription endpoint host could not be verified');
    }

    return parsed.toString();
  }

  async registerPushSubscription(
    userId: string,
    dto: CreatePushSubscriptionDto,
  ): Promise<{ id: string; endpoint: string }> {
    const endpoint = await this.assertSafePushEndpoint(dto.endpoint);
    const saved = await this.prisma.pushSubscription.upsert({
      where: { userId_endpoint: { userId, endpoint } },
      create: {
        userId,
        endpoint,
        publicKey: dto.publicKey.trim(),
        authKey: dto.authKey.trim(),
      },
      update: {
        publicKey: dto.publicKey.trim(),
        authKey: dto.authKey.trim(),
      },
      select: { id: true, endpoint: true },
    });

    return saved;
  }

  async removePushSubscription(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({
      where: { userId, endpoint: endpoint.trim() },
    });
  }

  async dispatchDueReminder(reminderId: string): Promise<void> {
    const mutexKey = `reminder:mutex:${reminderId}`;
    const locked = await this.redisService.setNxEx(mutexKey, '1', 60);
    if (!locked) {
      return;
    }

    try {
      const reminder = await this.prisma.reminder.findUnique({
        where: { id: reminderId },
        include: {
          application: {
            select: {
              deletedAt: true,
              jobTitle: true,
              company: { select: { name: true } },
            },
          },
          user: {
            select: {
              id: true,
              email: true,
              preference: {
                select: { notificationPreferences: true },
              },
            },
          },
        },
      });

      if (!reminder || reminder.notifiedAt !== null || reminder.application.deletedAt !== null) {
        return;
      }

      if (
        reminder.status !== ReminderStatus.PENDING &&
        reminder.status !== ReminderStatus.SNOOZED
      ) {
        return;
      }

      if (reminder.dueAt.getTime() - Date.now() > 15_000) {
        return;
      }

      const prefsRaw = (reminder.user.preference?.notificationPreferences ?? {}) as Record<
        string,
        unknown
      >;
      const prefs: NotificationPreferencesConfig = {
        inApp:
          typeof prefsRaw.inApp === 'boolean' ? prefsRaw.inApp : DEFAULT_REMINDER_SETTINGS.inApp,
        email:
          typeof prefsRaw.email === 'boolean' ? prefsRaw.email : DEFAULT_REMINDER_SETTINGS.email,
        browserPush:
          typeof prefsRaw.browserPush === 'boolean'
            ? prefsRaw.browserPush
            : DEFAULT_REMINDER_SETTINGS.browserPush,
        followUpAfterApplyDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
        noResponseDays: DEFAULT_REMINDER_SETTINGS.noResponseDays,
        interviewReminderHoursBefore: [...DEFAULT_REMINDER_SETTINGS.interviewReminderHoursBefore],
      };

      const summaryContext = `${reminder.application.company.name} — ${reminder.application.jobTitle}`;
      const message = reminder.message
        ? `${summaryContext}: ${reminder.message}`
        : `Reminder due for ${summaryContext}`;

      const queuedJobs = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.reminder.updateMany({
          where: {
            id: reminder.id,
            notifiedAt: null,
            status: { in: [ReminderStatus.PENDING, ReminderStatus.SNOOZED] },
          },
          data: { notifiedAt: new Date() },
        });
        if (claimed.count === 0) {
          return {
            emailNotificationId: null as string | null,
            pushNotificationId: null as string | null,
          };
        }

        if (prefs.inApp) {
          await tx.notification.create({
            data: {
              userId: reminder.userId,
              type: `REMINDER_${reminder.type}`,
              title: reminder.title,
              message,
              channel: NotificationChannel.IN_APP,
              status: NotificationStatus.SENT,
            },
          });
        }

        let emailNotificationId: string | null = null;
        if (prefs.email) {
          const createdEmail = await tx.notification.create({
            data: {
              userId: reminder.userId,
              type: `REMINDER_${reminder.type}`,
              title: reminder.title,
              message,
              channel: NotificationChannel.EMAIL,
              status: NotificationStatus.PENDING,
            },
            select: { id: true },
          });
          emailNotificationId = createdEmail.id;
        }

        let pushNotificationId: string | null = null;
        if (prefs.browserPush) {
          const createdPush = await tx.notification.create({
            data: {
              userId: reminder.userId,
              type: `REMINDER_${reminder.type}`,
              title: reminder.title,
              message,
              channel: NotificationChannel.BROWSER_PUSH,
              status: NotificationStatus.PENDING,
            },
            select: { id: true },
          });
          pushNotificationId = createdPush.id;
        }

        return { emailNotificationId, pushNotificationId };
      });

      if (queuedJobs.emailNotificationId) {
        await this.notificationsQueue.add(
          'deliver-email',
          { notificationId: queuedJobs.emailNotificationId, userId: reminder.userId },
          { jobId: `notif-email:${queuedJobs.emailNotificationId}` },
        );
      }

      if (queuedJobs.pushNotificationId) {
        await this.notificationsQueue.add(
          'deliver-push',
          { notificationId: queuedJobs.pushNotificationId, userId: reminder.userId },
          { jobId: `notif-push:${queuedJobs.pushNotificationId}` },
        );
      }
    } finally {
      await this.redisService.del(mutexKey).catch(() => undefined);
    }
  }

  async deliverEmail(notificationId: string, userId: string): Promise<void> {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
      select: { id: true, title: true, message: true, status: true },
    });
    if (
      !notification ||
      notification.status === NotificationStatus.SENT ||
      notification.status === NotificationStatus.READ
    ) {
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    const smtpHost = this.configService.get<string>('email.smtpHost') ?? '';
    const apiKey = this.configService.get<string>('email.apiKey') ?? '';
    const fromAddress =
      this.configService.get<string>('email.from') ?? 'JobTrack <no-reply@jobtrack.local>';

    if (!user?.email || (!smtpHost && isPlaceholderValue(apiKey))) {
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED },
      });
      this.logger.warn(
        `Email delivery skipped for ${notification.id}: SMTP transport not configured`,
      );
      return;
    }

    const smtpPort = this.configService.get<number>('email.smtpPort') ?? 587;
    const smtpUser = this.configService.get<string>('email.smtpUser') ?? '';

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost || 'localhost',
        port: smtpPort,
        secure: smtpPort === 465,
        ...(smtpUser || !isPlaceholderValue(apiKey)
          ? { auth: { user: smtpUser || 'apikey', pass: apiKey } }
          : {}),
      });
      await transporter.sendMail({
        from: fromAddress,
        to: user.email,
        subject: `[JobTrack] ${notification.title}`,
        text: notification.message,
      });

      await this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.SENT },
      });
    } catch (error) {
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED },
      });
      throw error;
    }
  }

  async deliverBrowserPush(notificationId: string, userId: string): Promise<void> {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
      select: { id: true, title: true, message: true, status: true },
    });
    if (
      !notification ||
      notification.status === NotificationStatus.SENT ||
      notification.status === NotificationStatus.READ
    ) {
      return;
    }

    const publicKey = this.configService.get<string>('vapid.publicKey') ?? '';
    const privateKey = this.configService.get<string>('vapid.privateKey') ?? '';
    const subject =
      this.configService.get<string>('vapid.subject') ?? 'mailto:owner@jobtrack.local';

    if (isPlaceholderValue(publicKey) || isPlaceholderValue(privateKey)) {
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED },
      });
      this.logger.warn(`Browser push skipped for ${notification.id}: VAPID keys not configured`);
      return;
    }

    // Explicit select avoids combining Prisma global omit with push delivery credentials
    const subscriptions = await this.prisma.pushSubscription.findMany({
      where: { userId },
      select: { id: true, endpoint: true, publicKey: true, authKey: true },
    });

    if (subscriptions.length === 0) {
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED },
      });
      return;
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);
    const payload = JSON.stringify({
      title: notification.title,
      body: notification.message,
      notificationId: notification.id,
    });

    let delivered = 0;
    let lastRetryableError: unknown = null;

    for (const sub of subscriptions) {
      try {
        // Re-verify endpoint DNS/IP right before delivery to defeat post-registration DNS rebinding
        await this.assertSafePushEndpoint(sub.endpoint);
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.publicKey, auth: sub.authKey },
          },
          payload,
        );
        delivered += 1;
      } catch (err: unknown) {
        if (err instanceof BadRequestException) {
          continue;
        }
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await this.prisma.pushSubscription
            .delete({ where: { id: sub.id } })
            .catch(() => undefined);
        } else if (statusCode === 0 || statusCode === 429 || statusCode >= 500) {
          lastRetryableError = err;
        }
      }
    }

    await this.prisma.notification.update({
      where: { id: notification.id },
      data: {
        status: delivered > 0 ? NotificationStatus.SENT : NotificationStatus.FAILED,
      },
    });

    if (delivered === 0 && lastRetryableError !== null) {
      throw lastRetryableError;
    }
  }
}
