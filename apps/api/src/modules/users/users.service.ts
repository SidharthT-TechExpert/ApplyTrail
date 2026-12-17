import { AuditAction, type AuthUser, type UserRole } from '@jobtrack/shared';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { UpdateProfileDto } from './dto/update-profile.dto';

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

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
          ...(dto.timezone ? { timezone: dto.timezone } : {}),
        },
        select: {
          id: true,
          email: true,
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
      metadata: { timezone: updated.timezone },
    });

    return {
      id: updated.id,
      email: updated.email,
      role: updated.role as unknown as UserRole,
      accountStatus: updated.accountStatus as unknown as AuthUser['accountStatus'],
      timezone: updated.timezone,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }
}
