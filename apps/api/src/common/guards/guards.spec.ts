import { UserRole } from '@jobtrack/shared';
import { type ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus } from '@prisma/client';
import type { PrismaService } from '../../database/prisma.service';
import type { AuditService } from '../../modules/audit/audit.service';
import type { RedisService } from '../../redis/redis.service';
import { CSRF_COOKIE_NAME, CsrfGuard } from './csrf.guard';
import { ACCESS_COOKIE_NAME, JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

function createHttpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('Security Guards', () => {
  describe('JwtAuthGuard', () => {
    const reflector = { getAllAndOverride: jest.fn() } as unknown as Reflector;
    const jwtService = { verifyAsync: jest.fn() } as unknown as JwtService;
    const configService = { getOrThrow: jest.fn(() => 'a'.repeat(32)) } as unknown as ConfigService;
    const prisma = { user: { findUnique: jest.fn() } } as unknown as PrismaService;
    const redis = { get: jest.fn() } as unknown as RedisService;

    beforeEach(() => {
      jest.clearAllMocks();
      (configService.getOrThrow as jest.Mock).mockReturnValue('a'.repeat(32));
    });

    it('rejects missing access_token cookie on protected routes', async () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(false);
      const guard = new JwtAuthGuard(reflector, jwtService, configService, prisma, redis);

      await expect(guard.canActivate(createHttpContext({ cookies: {} }))).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects revoked JTI or mismatched tokenVersion', async () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(false);
      (jwtService.verifyAsync as jest.Mock).mockResolvedValue({
        sub: 'user-1',
        email: 'owner@example.com',
        role: UserRole.ADMIN,
        tokenVersion: 1,
        jti: 'jti-1',
        type: 'access',
      });
      (redis.get as jest.Mock).mockResolvedValue('1');
      const guard = new JwtAuthGuard(reflector, jwtService, configService, prisma, redis);

      await expect(
        guard.canActivate(createHttpContext({ cookies: { [ACCESS_COOKIE_NAME]: 'jwt' } })),
      ).rejects.toThrow(UnauthorizedException);

      (redis.get as jest.Mock).mockResolvedValue(null);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'user-1',
        email: 'owner@example.com',
        role: UserRole.ADMIN,
        accountStatus: AccountStatus.ACTIVE,
        tokenVersion: 2,
        timezone: 'Asia/Kolkata',
      });

      await expect(
        guard.canActivate(createHttpContext({ cookies: { [ACCESS_COOKIE_NAME]: 'jwt' } })),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('RolesGuard', () => {
    it('denies non-admin users and records audit event', async () => {
      const reflector = {
        getAllAndOverride: jest.fn(() => [UserRole.ADMIN]),
      } as unknown as Reflector;
      const auditService = {
        log: jest.fn().mockResolvedValue(undefined),
      } as unknown as AuditService;
      const guard = new RolesGuard(reflector, auditService);

      await expect(
        guard.canActivate(
          createHttpContext({
            user: { id: 'u2', role: UserRole.USER },
            method: 'GET',
            url: '/api/v1/admin/overview',
            headers: {},
          }),
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(auditService.log).toHaveBeenCalledTimes(1);
    });
  });

  describe('CsrfGuard', () => {
    it('blocks mutating requests without matching CSRF cookie and header and allows safe GET', () => {
      const guard = new CsrfGuard();

      expect(
        guard.canActivate(
          createHttpContext({
            method: 'GET',
            originalUrl: '/api/v1/auth/csrf',
            cookies: {},
            headers: {},
          }),
        ),
      ).toBe(true);

      expect(() =>
        guard.canActivate(
          createHttpContext({
            method: 'POST',
            originalUrl: '/api/v1/auth/login',
            cookies: {},
            headers: {},
          }),
        ),
      ).toThrow(ForbiddenException);

      expect(() =>
        guard.canActivate(
          createHttpContext({
            method: 'POST',
            originalUrl: '/api/v1/applications',
            cookies: { [CSRF_COOKIE_NAME]: 'token-abc' },
            headers: { 'x-csrf-token': 'wrong' },
          }),
        ),
      ).toThrow(ForbiddenException);

      expect(
        guard.canActivate(
          createHttpContext({
            method: 'POST',
            originalUrl: '/api/v1/applications',
            cookies: { [CSRF_COOKIE_NAME]: 'token-abc' },
            headers: { 'x-csrf-token': 'token-abc' },
          }),
        ),
      ).toBe(true);
    });
  });
});
