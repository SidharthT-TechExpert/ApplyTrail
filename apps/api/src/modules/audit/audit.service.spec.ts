import { AuditAction } from '@jobtrack/shared';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  it('redacts passwords, tokens, and private notes from audit metadata', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'log-1' });
    const prisma = { auditLog: { create } } as unknown as PrismaService;
    const service = new AuditService(prisma);

    await service.log({
      actorUserId: 'user-1',
      action: AuditAction.AUTH_LOGIN_SUCCESS,
      entityType: 'User',
      entityId: 'user-1',
      metadata: {
        password: 'super-secret-password',
        notes: 'private interview note',
        accessToken: 'jwt-value',
        method: 'cookie',
      },
    });

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: AuditAction.AUTH_LOGIN_SUCCESS,
        metadata: {
          password: '[REDACTED]',
          notes: '[REDACTED]',
          accessToken: '[REDACTED]',
          method: 'cookie',
        },
      }),
    });
  });
});
