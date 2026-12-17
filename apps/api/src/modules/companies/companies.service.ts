import type { CompanySummary } from '@jobtrack/shared';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { CreateCompanyDto, UpdateCompanyDto } from './dto/companies.dto';

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<CompanySummary[]> {
    return this.prisma.company.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        website: true,
        logoUrl: true,
        location: true,
      },
    });
  }

  async create(userId: string, dto: CreateCompanyDto): Promise<CompanySummary> {
    return this.prisma.company.create({
      data: {
        userId,
        name: dto.name.trim(),
        website: dto.website?.trim() || null,
        location: dto.location?.trim() || null,
      },
      select: {
        id: true,
        name: true,
        website: true,
        logoUrl: true,
        location: true,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateCompanyDto): Promise<CompanySummary> {
    const existing = await this.prisma.company.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Company not found');
    }

    return this.prisma.company.update({
      where: { id },
      data: {
        ...(typeof dto.name === 'string' && dto.name.trim() ? { name: dto.name.trim() } : {}),
        ...(dto.website !== undefined
          ? { website: typeof dto.website === 'string' ? dto.website.trim() || null : null }
          : {}),
        ...(dto.location !== undefined
          ? { location: typeof dto.location === 'string' ? dto.location.trim() || null : null }
          : {}),
      },
      select: {
        id: true,
        name: true,
        website: true,
        logoUrl: true,
        location: true,
      },
    });
  }

  async findOrCreateByName(
    tx: Prisma.TransactionClient,
    userId: string,
    input: { name: string; website?: string; location?: string },
  ): Promise<{ id: string; name: string }> {
    const normalizedName = input.name.trim();
    const existing = await tx.company.findFirst({
      where: {
        userId,
        name: { equals: normalizedName, mode: 'insensitive' },
      },
      select: { id: true, name: true, website: true, location: true },
    });

    if (existing) {
      if ((input.website && !existing.website) || (input.location && !existing.location)) {
        await tx.company.update({
          where: { id: existing.id },
          data: {
            ...(input.website && !existing.website ? { website: input.website.trim() } : {}),
            ...(input.location && !existing.location ? { location: input.location.trim() } : {}),
          },
        });
      }
      return { id: existing.id, name: existing.name };
    }

    return tx.company.create({
      data: {
        userId,
        name: normalizedName,
        website: input.website?.trim() || null,
        location: input.location?.trim() || null,
      },
      select: { id: true, name: true },
    });
  }
}
