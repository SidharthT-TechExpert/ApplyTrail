import {
  type ApplicationStatusSummary,
  DEFAULT_APPLICATION_STATUSES,
  type StatusCategory,
} from '@jobtrack/shared';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { StatusCategory as PrismaStatusCategory } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type {
  CreateApplicationStatusDto,
  UpdateApplicationStatusDto,
} from './dto/application-statuses.dto';

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class ApplicationStatusesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<ApplicationStatusSummary[]> {
    const rows = await this.prisma.applicationStatus.findMany({
      where: {
        OR: [{ userId: null }, { userId }],
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    if (rows.length > 0) {
      return rows.map((row) => ({
        ...row,
        category: row.category as unknown as StatusCategory,
      }));
    }

    // Fallback: seed system statuses idempotently if an empty DB hasn't been seeded yet.
    for (const status of DEFAULT_APPLICATION_STATUSES) {
      const existing = await this.prisma.applicationStatus.findFirst({
        where: { userId: null, slug: status.slug },
        select: { id: true },
      });
      if (!existing) {
        await this.prisma.applicationStatus.create({
          data: {
            userId: null,
            name: status.name,
            slug: status.slug,
            category: status.category as unknown as PrismaStatusCategory,
            color: status.color,
            sortOrder: status.sortOrder,
            isSystem: status.isSystem,
            isTerminal: status.isTerminal,
            isActive: status.isActive,
          },
        });
      }
    }

    const seeded = await this.prisma.applicationStatus.findMany({
      where: { OR: [{ userId: null }, { userId }] },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return seeded.map((row) => ({
      ...row,
      category: row.category as unknown as StatusCategory,
    }));
  }

  async create(userId: string, dto: CreateApplicationStatusDto): Promise<ApplicationStatusSummary> {
    const name = dto.name.trim();
    const slug = toSlug(name);
    if (!slug) {
      throw new ConflictException('Status name must contain alphanumeric characters');
    }

    const conflict = await this.prisma.applicationStatus.findFirst({
      where: {
        OR: [
          { userId, slug },
          { userId, name: { equals: name, mode: 'insensitive' } },
          { userId: null, slug },
        ],
      },
      select: { id: true },
    });
    if (conflict) {
      throw new ConflictException('A status with this name already exists');
    }

    const existingCount = await this.prisma.applicationStatus.count({
      where: { OR: [{ userId: null }, { userId }] },
    });

    const created = await this.prisma.applicationStatus.create({
      data: {
        userId,
        name,
        slug,
        category: dto.category as unknown as PrismaStatusCategory,
        color: dto.color,
        sortOrder: dto.sortOrder ?? existingCount + 1,
        isSystem: false,
        isTerminal: dto.isTerminal ?? false,
        isActive: true,
      },
    });

    return {
      ...created,
      category: created.category as unknown as StatusCategory,
    };
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateApplicationStatusDto,
  ): Promise<ApplicationStatusSummary> {
    const status = await this.prisma.applicationStatus.findUnique({
      where: { id },
    });
    if (!status) {
      throw new NotFoundException('Application status not found');
    }
    if (status.isSystem || status.userId !== userId) {
      throw new ForbiddenException('Only custom statuses owned by you can be modified');
    }

    let nextSlug: string | undefined;
    let nextName: string | undefined;
    if (typeof dto.name === 'string') {
      nextName = dto.name.trim();
      nextSlug = toSlug(nextName);
      if (!nextSlug) {
        throw new ConflictException('Status name must contain alphanumeric characters');
      }
      const conflict = await this.prisma.applicationStatus.findFirst({
        where: {
          id: { not: id },
          OR: [
            { userId, slug: nextSlug },
            { userId, name: { equals: nextName, mode: 'insensitive' } },
            { userId: null, slug: nextSlug },
          ],
        },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException('A status with this name already exists');
      }
    }

    const updated = await this.prisma.applicationStatus.update({
      where: { id },
      data: {
        ...(nextName !== undefined && nextSlug !== undefined
          ? { name: nextName, slug: nextSlug }
          : {}),
        ...(dto.category !== undefined
          ? { category: dto.category as unknown as PrismaStatusCategory }
          : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isTerminal !== undefined ? { isTerminal: dto.isTerminal } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    return {
      ...updated,
      category: updated.category as unknown as StatusCategory,
    };
  }

  async resolveAccessibleStatus(userId: string, statusId?: string) {
    if (statusId) {
      const status = await this.prisma.applicationStatus.findFirst({
        where: {
          id: statusId,
          isActive: true,
          OR: [{ userId: null }, { userId }],
        },
      });
      if (!status) {
        throw new NotFoundException('Selected application status not found');
      }
      return status;
    }

    const all = await this.list(userId);
    const defaultSaved =
      all.find((s) => s.slug === 'applied') ??
      all.find((s) => s.slug === 'interested-saved') ??
      all[0];
    if (!defaultSaved) {
      throw new NotFoundException('No active application statuses available');
    }
    return defaultSaved;
  }
}
