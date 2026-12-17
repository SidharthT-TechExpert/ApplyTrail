import type { StatusCategory, StatusHistoryItem } from '@jobtrack/shared';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class StatusHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listForApplication(userId: string, applicationId: string): Promise<StatusHistoryItem[]> {
    const application = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
      select: { id: true },
    });
    if (!application) {
      throw new NotFoundException('Application not found');
    }

    const rows = await this.prisma.applicationStatusHistory.findMany({
      where: { applicationId },
      include: {
        previousStatus: true,
        newStatus: true,
      },
      orderBy: [{ changedAt: 'asc' }, { createdAt: 'asc' }],
    });

    return rows.map((row) => ({
      id: row.id,
      applicationId: row.applicationId,
      previousStatus: row.previousStatus
        ? {
            ...row.previousStatus,
            category: row.previousStatus.category as unknown as StatusCategory,
          }
        : null,
      newStatus: {
        ...row.newStatus,
        category: row.newStatus.category as unknown as StatusCategory,
      },
      changedByUserId: row.changedByUserId,
      notes: row.notes,
      changedAt: row.changedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
