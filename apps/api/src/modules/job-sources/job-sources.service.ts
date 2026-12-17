import { DEFAULT_JOB_SOURCES, type JobSourceSummary } from '@jobtrack/shared';
import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { CreateJobSourceDto } from './dto/job-sources.dto';

@Injectable()
export class JobSourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<JobSourceSummary[]> {
    const existing = await this.prisma.jobSource.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, isDefault: true },
    });

    if (existing.length > 0) {
      return existing;
    }

    await this.prisma.jobSource.createMany({
      data: DEFAULT_JOB_SOURCES.map((name) => ({
        userId,
        name,
        isDefault: true,
      })),
      skipDuplicates: true,
    });

    return this.prisma.jobSource.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, isDefault: true },
    });
  }

  async create(userId: string, dto: CreateJobSourceDto): Promise<JobSourceSummary> {
    const trimmed = dto.name.trim();
    const duplicate = await this.prisma.jobSource.findFirst({
      where: { userId, name: { equals: trimmed, mode: 'insensitive' } },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('Job source already exists');
    }

    return this.prisma.jobSource.create({
      data: { userId, name: trimmed, isDefault: false },
      select: { id: true, name: true, isDefault: true },
    });
  }

  async findOrCreateByName(
    tx: Prisma.TransactionClient,
    userId: string,
    name: string,
  ): Promise<string> {
    const trimmed = name.trim();
    const existing = await tx.jobSource.findFirst({
      where: { userId, name: { equals: trimmed, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      return existing.id;
    }

    const created = await tx.jobSource.create({
      data: { userId, name: trimmed, isDefault: false },
      select: { id: true },
    });
    return created.id;
  }
}
