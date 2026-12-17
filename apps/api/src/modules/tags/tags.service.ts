import type { TagSummary } from '@jobtrack/shared';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { CreateTagDto } from './dto/tags.dto';

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<TagSummary[]> {
    return this.prisma.tag.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, color: true },
    });
  }

  async create(userId: string, dto: CreateTagDto): Promise<TagSummary> {
    const trimmed = dto.name.trim();
    const existing = await this.prisma.tag.findFirst({
      where: { userId, name: { equals: trimmed, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Tag already exists');
    }

    return this.prisma.tag.create({
      data: {
        userId,
        name: trimmed,
        color: dto.color ?? '#475569',
      },
      select: { id: true, name: true, color: true },
    });
  }

  async remove(userId: string, id: string): Promise<{ success: boolean }> {
    const existing = await this.prisma.tag.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Tag not found');
    }

    await this.prisma.tag.delete({ where: { id } });
    return { success: true };
  }
}
