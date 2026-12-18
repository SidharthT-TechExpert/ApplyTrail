import {
  AuditAction,
  type AuthUser,
  DEFAULT_REMINDER_SETTINGS,
  type NotificationPreferencesConfig,
  type UserPreferencesResponse,
  type UserRole,
} from '@jobtrack/shared';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { isValidTimeZone } from '../../common/utils/network.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { UpdateUserPreferencesDto } from './dto/update-preferences.dto';
import type { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getPublicProfile(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        accountStatus: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName ?? null,
      role: user.role as unknown as UserRole,
      accountStatus: user.accountStatus as unknown as AuthUser['accountStatus'],
      timezone: user.timezone,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<AuthUser> {
    if (dto.timezone && !isValidTimeZone(dto.timezone)) {
      throw new BadRequestException('Invalid IANA timezone');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName || null } : {}),
          ...(dto.timezone ? { timezone: dto.timezone } : {}),
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          accountStatus: true,
          timezone: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (dto.timezone) {
        await tx.userPreference.updateMany({
          where: { userId },
          data: { timezone: dto.timezone },
        });
      }

      return user;
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.USER_PROFILE_UPDATED,
      entityType: 'User',
      entityId: userId,
      metadata: {
        timezone: updated.timezone,
        fullNameUpdated: dto.fullName !== undefined,
      },
    });

    return {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName ?? null,
      role: updated.role as unknown as UserRole,
      accountStatus: updated.accountStatus as unknown as AuthUser['accountStatus'],
      timezone: updated.timezone,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async getPreferences(userId: string): Promise<UserPreferencesResponse> {
    const pref = await this.prisma.userPreference.findUnique({ where: { userId } });
    const rawNotif = (pref?.notificationPreferences as Record<string, unknown> | null) ?? {};
    const rawDash = (pref?.dashboardPreferences as Record<string, unknown> | null) ?? {};

    const notificationPreferences: NotificationPreferencesConfig = {
      inApp: typeof rawNotif.inApp === 'boolean' ? rawNotif.inApp : DEFAULT_REMINDER_SETTINGS.inApp,
      email: typeof rawNotif.email === 'boolean' ? rawNotif.email : DEFAULT_REMINDER_SETTINGS.email,
      browserPush:
        typeof rawNotif.browserPush === 'boolean'
          ? rawNotif.browserPush
          : DEFAULT_REMINDER_SETTINGS.browserPush,
      followUpAfterApplyDays:
        typeof rawNotif.followUpAfterApplyDays === 'number'
          ? rawNotif.followUpAfterApplyDays
          : (pref?.defaultReminderDays ?? DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays),
      noResponseDays:
        typeof rawNotif.noResponseDays === 'number'
          ? rawNotif.noResponseDays
          : DEFAULT_REMINDER_SETTINGS.noResponseDays,
      interviewReminderHoursBefore: Array.isArray(rawNotif.interviewReminderHoursBefore)
        ? (rawNotif.interviewReminderHoursBefore as number[])
        : [...DEFAULT_REMINDER_SETTINGS.interviewReminderHoursBefore],
    };

    return {
      defaultReminderDays:
        pref?.defaultReminderDays ?? DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
      timezone: pref?.timezone ?? 'Asia/Kolkata',
      notificationPreferences,
      dashboardPreferences: rawDash,
    };
  }

  async updatePreferences(
    userId: string,
    dto: UpdateUserPreferencesDto,
  ): Promise<UserPreferencesResponse> {
    if (dto.timezone && !isValidTimeZone(dto.timezone)) {
      throw new BadRequestException('Invalid IANA timezone');
    }

    const current = await this.getPreferences(userId);
    const mergedNotif: NotificationPreferencesConfig = {
      ...current.notificationPreferences,
      ...(dto.notificationPreferences ?? {}),
    };
    const nextTimezone = dto.timezone ?? current.timezone;
    const nextReminderDays =
      dto.defaultReminderDays ?? mergedNotif.followUpAfterApplyDays ?? current.defaultReminderDays;

    await this.prisma.$transaction(async (tx) => {
      await tx.userPreference.upsert({
        where: { userId },
        update: {
          defaultReminderDays: nextReminderDays,
          timezone: nextTimezone,
          notificationPreferences: mergedNotif as unknown as Prisma.InputJsonValue,
        },
        create: {
          userId,
          defaultReminderDays: nextReminderDays,
          timezone: nextTimezone,
          notificationPreferences: mergedNotif as unknown as Prisma.InputJsonValue,
        },
      });

      if (dto.timezone) {
        await tx.user.update({
          where: { id: userId },
          data: { timezone: nextTimezone },
        });
      }
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.USER_PROFILE_UPDATED,
      entityType: 'UserPreference',
      entityId: userId,
      metadata: { timezone: nextTimezone, defaultReminderDays: nextReminderDays },
    });

    return this.getPreferences(userId);
  }
}
