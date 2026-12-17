import { AuditAction, type UserRole } from '@jobtrack/shared';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuditService } from '../../modules/audit/audit.service';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthenticatedUser } from '../interfaces/auth-context.interface';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user || !requiredRoles.includes(user.role)) {
      await this.auditService.log({
        actorUserId: user?.id ?? null,
        action: AuditAction.AUTH_ACCESS_DENIED,
        entityType: 'Route',
        entityId: (request.originalUrl ?? request.url ?? '').split('?')[0] ?? '',
        outcome: 'DENIED',
        ipAddress: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
        metadata: {
          requiredRoles,
          actorRole: user?.role ?? 'ANONYMOUS',
          method: request.method,
        },
      });
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
