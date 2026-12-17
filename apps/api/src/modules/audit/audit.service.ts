import type { AuditAction } from '@jobtrack/shared';
import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { sanitizeAuditMetadata } from './audit-redaction';

export interface RecordAuditLogInput {
  actorUserId?: string | null;
  action: AuditAction | string;
  entityType: string;
  entityId?: string | null;
  outcome?: 'SUCCESS' | 'FAILURE' | 'DENIED';
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(input: RecordAuditLogInput): Promise<void> {
    try {
      const sanitizedMetadata = sanitizeAuditMetadata(input.metadata);
      await this.prisma.auditLog.create({
        data: {
          actorUserId: input.actorUserId ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          outcome: input.outcome ?? 'SUCCESS',
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
          metadata: sanitizedMetadata as Prisma.InputJsonValue | undefined,
        },
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to persist audit log (${input.action}): ${msg}`);
    }
  }
}
