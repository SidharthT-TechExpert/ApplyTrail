import type { UserRole } from '@jobtrack/shared';
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthenticatedUser, JwtTokenPayload } from '../interfaces/auth-context.interface';

export const ACCESS_COOKIE_NAME = 'access_token';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = request.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    let payload: JwtTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtTokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('jwtAccessSecret'),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }

    if (payload.type !== 'access' || !payload.sub || !payload.jti) {
      throw new UnauthorizedException('Invalid session token');
    }

    let isRevoked: string | null;
    try {
      isRevoked = await this.redis.get(`revoked:jti:${payload.jti}`);
    } catch {
      throw new UnauthorizedException('Session verification unavailable');
    }
    if (isRevoked) {
      throw new UnauthorizedException('Session has been revoked');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        accountStatus: true,
        tokenVersion: true,
        timezone: true,
      },
    });

    if (
      !user ||
      user.accountStatus !== AccountStatus.ACTIVE ||
      user.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    request.user = {
      id: user.id,
      email: user.email,
      role: user.role as unknown as UserRole,
      timezone: user.timezone,
      tokenVersion: user.tokenVersion,
      jti: payload.jti,
    };

    return true;
  }
}
