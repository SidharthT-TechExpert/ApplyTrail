import { AuditAction, UserRole } from '@jobtrack/shared';
import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import type { PrismaService } from '../../database/prisma.service';
import type { RedisService } from '../../redis/redis.service';
import type { AuditService } from '../audit/audit.service';
import type { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService Security', () => {
  const accessSecret = 'a'.repeat(32);
  const refreshSecret = 'b'.repeat(32);
  const jwtService = new JwtService();

  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  } as unknown as PrismaService;

  const configService = {
    getOrThrow: jest.fn((key: string) =>
      key === 'jwtAccessSecret' ? accessSecret : refreshSecret,
    ),
  } as unknown as ConfigService;

  const redis = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    incrWithTtl: jest.fn(),
  } as unknown as RedisService;

  const auditService = {
    log: jest.fn(),
  } as unknown as AuditService;

  const usersService = {
    getPublicProfile: jest.fn(),
  } as unknown as UsersService;

  let service: AuthService;
  let validPasswordHash: string;

  beforeAll(async () => {
    validPasswordHash = await argon2.hash('CorrectHorseBattery1!', { type: argon2.argon2id });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    (redis.get as jest.Mock).mockResolvedValue(null);
    (redis.incrWithTtl as jest.Mock).mockResolvedValue(1);
    (redis.set as jest.Mock).mockResolvedValue(undefined);
    (redis.del as jest.Mock).mockResolvedValue(1);
    (auditService.log as jest.Mock).mockResolvedValue(undefined);
    service = new AuthService(prisma, jwtService, configService, redis, auditService, usersService);
  });

  it('authenticates active user with Argon2id and issues distinct access/refresh tokens', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'owner@jobtrack.dev',
      passwordHash: validPasswordHash,
      role: UserRole.ADMIN,
      accountStatus: AccountStatus.ACTIVE,
      tokenVersion: 0,
      timezone: 'Asia/Kolkata',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const res = await service.login(
      { email: 'OWNER@jobtrack.dev ', password: 'CorrectHorseBattery1!' },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(res.user.email).toBe('owner@jobtrack.dev');
    expect(res.accessToken).toBeTruthy();
    expect(res.refreshToken).toBeTruthy();
    expect(res.accessToken).not.toBe(res.refreshToken);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: AuditAction.AUTH_LOGIN_SUCCESS }),
    );
  });

  it('returns uniform 401 for unknown email or wrong password and records failure', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(
      service.login(
        { email: 'nobody@jobtrack.dev', password: 'WrongPassword123!' },
        { ipAddress: '10.0.0.1', userAgent: 'jest' },
      ),
    ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));

    expect(redis.incrWithTtl).toHaveBeenCalledTimes(2);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: AuditAction.AUTH_LOGIN_FAILED, outcome: 'FAILURE' }),
    );
  });

  it('blocks login with 429 when rate limit threshold is exceeded', async () => {
    (redis.get as jest.Mock).mockResolvedValueOnce('0').mockResolvedValueOnce('10');

    let caught: unknown;
    try {
      await service.login(
        { email: 'owner@jobtrack.dev', password: 'CorrectHorseBattery1!' },
        { ipAddress: '127.0.0.1', userAgent: 'jest' },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpException);
    expect((caught as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('rotates refresh tokens and revokes previous refresh JTI', async () => {
    const refreshJwt = await jwtService.signAsync(
      {
        sub: 'user-1',
        email: 'owner@jobtrack.dev',
        role: UserRole.ADMIN,
        tokenVersion: 0,
        jti: 'old-refresh-jti',
        type: 'refresh',
      },
      { secret: refreshSecret, algorithm: 'HS256', expiresIn: 3600 },
    );
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'owner@jobtrack.dev',
      role: UserRole.ADMIN,
      accountStatus: AccountStatus.ACTIVE,
      tokenVersion: 0,
      timezone: 'Asia/Kolkata',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const refreshed = await service.refresh(refreshJwt, {
      ipAddress: '127.0.0.1',
      userAgent: 'jest',
    });

    expect(redis.set).toHaveBeenCalledWith('revoked:jti:old-refresh-jti', '1', expect.any(Number));
    expect(refreshed.accessToken).toBeTruthy();
  });

  it('increments tokenVersion and revokes JTIs on logout and password change', async () => {
    (prisma.user.update as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'owner@jobtrack.dev',
      role: UserRole.ADMIN,
      accountStatus: AccountStatus.ACTIVE,
      tokenVersion: 1,
      timezone: 'Asia/Kolkata',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    await service.logout(
      {
        id: 'user-1',
        email: 'owner@jobtrack.dev',
        role: UserRole.ADMIN,
        timezone: 'Asia/Kolkata',
        tokenVersion: 0,
        jti: 'access-jti-1',
      },
      undefined,
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(redis.set).toHaveBeenCalledWith('revoked:jti:access-jti-1', '1', expect.any(Number));
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { tokenVersion: { increment: 1 } },
    });

    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'owner@jobtrack.dev',
      passwordHash: validPasswordHash,
      role: UserRole.ADMIN,
      accountStatus: AccountStatus.ACTIVE,
      tokenVersion: 1,
      timezone: 'Asia/Kolkata',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const changed = await service.changePassword(
      {
        id: 'user-1',
        email: 'owner@jobtrack.dev',
        role: UserRole.ADMIN,
        timezone: 'Asia/Kolkata',
        tokenVersion: 1,
        jti: 'access-jti-2',
      },
      {
        currentPassword: 'CorrectHorseBattery1!',
        newPassword: 'NewStrongPassword456!',
      },
      { ipAddress: '127.0.0.1', userAgent: 'jest' },
    );

    expect(changed.accessToken).toBeTruthy();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: AuditAction.AUTH_PASSWORD_CHANGED }),
    );
  });
});
