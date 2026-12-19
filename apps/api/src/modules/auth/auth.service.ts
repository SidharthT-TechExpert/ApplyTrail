import { randomBytes, randomUUID } from 'node:crypto';
import {
  AuditAction,
  type AuthConfigResponse,
  type AuthUser,
  DEFAULT_JOB_SOURCES,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TIMEZONE,
  type UserRole,
} from '@jobtrack/shared';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountStatus, UserRole as PrismaUserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import type {
  AuthenticatedUser,
  JwtTokenPayload,
} from '../../common/interfaces/auth-context.interface';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS } from './auth.cookies';
import type { ChangePasswordDto } from './dto/change-password.dto';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';

const LOGIN_WINDOW_SECONDS = 15 * 60;
const MAX_IP_ATTEMPTS = 20;
const MAX_ACCOUNT_ATTEMPTS = 10;
const MAX_REGISTER_IP_ATTEMPTS = 10;
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRmb3JkdW1teQ$q4sX0P2qH7m9k6bR1xL5zN8wT3yV2uC4aF6eG8hJ0kM';

export interface SessionTokensResult {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  persistent: boolean;
}

export interface RequestMetadata {
  ipAddress: string;
  userAgent: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
    private readonly auditService: AuditService,
    private readonly usersService: UsersService,
  ) {}

  generateCsrfToken(): string {
    return randomBytes(32).toString('hex');
  }

  getAuthConfig(): AuthConfigResponse {
    return {
      publicRegistrationEnabled: Boolean(
        this.configService.get<boolean>('publicRegistrationEnabled'),
      ),
    };
  }

  async register(dto: RegisterDto, meta: RequestMetadata): Promise<SessionTokensResult> {
    if (!this.configService.get<boolean>('publicRegistrationEnabled')) {
      throw new ForbiddenException('Public registration is currently disabled');
    }

    const regAttempts = Number(
      (await this.redis.incrWithTtl(`auth:reg:rl:ip:${meta.ipAddress}`, LOGIN_WINDOW_SECONDS)) ?? 0,
    );
    if (regAttempts > MAX_REGISTER_IP_ATTEMPTS) {
      throw new HttpException(
        'Too many signup attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (dto.password.trim().length < 12) {
      throw new BadRequestException('Password must be at least 12 non-whitespace characters');
    }

    const timezone =
      dto.timezone?.trim() || this.configService.get<string>('timezone') || DEFAULT_TIMEZONE;
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone });
    } catch {
      throw new BadRequestException('Invalid IANA timezone identifier');
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    let createdUser: {
      id: string;
      email: string;
      fullName?: string | null;
      role: PrismaUserRole;
      accountStatus: AccountStatus;
      tokenVersion: number;
      timezone: string;
      createdAt: Date;
      updatedAt: Date;
    };

    const fullName = dto.fullName?.trim() || null;

    try {
      createdUser = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            fullName,
            passwordHash,
            role: PrismaUserRole.USER,
            accountStatus: AccountStatus.ACTIVE,
            timezone,
          },
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            accountStatus: true,
            tokenVersion: true,
            timezone: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        await tx.userPreference.create({
          data: {
            userId: created.id,
            timezone,
            defaultReminderDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
            notificationPreferences: {
              inApp: true,
              email: true,
              browserPush: false,
              followUpAfterApplyDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
              noResponseDays: DEFAULT_REMINDER_SETTINGS.noResponseDays,
              interviewReminderHoursBefore: [
                ...DEFAULT_REMINDER_SETTINGS.interviewReminderHoursBefore,
              ],
            },
            dashboardPreferences: {
              theme: 'system',
              defaultDateRange: 'last_30_days',
            },
          },
        });

        await tx.jobSource.createMany({
          data: DEFAULT_JOB_SOURCES.map((name) => ({
            userId: created.id,
            name,
            isDefault: true,
          })),
          skipDuplicates: true,
        });

        return created;
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: string }).code === 'P2002'
      ) {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }

    const tokens = await this.issueTokenPair(
      createdUser.id,
      createdUser.email,
      createdUser.role as unknown as UserRole,
      createdUser.tokenVersion,
    );

    await this.auditService.log({
      actorUserId: createdUser.id,
      action: AuditAction.AUTH_REGISTER,
      entityType: 'User',
      entityId: createdUser.id,
      outcome: 'SUCCESS',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { email: createdUser.email, timezone: createdUser.timezone },
    });

    return {
      ...tokens,
      persistent: true,
      user: this.toAuthUser(createdUser),
    };
  }

  async login(dto: LoginDto, meta: RequestMetadata): Promise<SessionTokensResult> {
    const email = dto.email.trim().toLowerCase();
    await this.enforceRateLimit(email, meta.ipAddress);

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        fullName: true,
        passwordHash: true,
        role: true,
        accountStatus: true,
        tokenVersion: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const hashToVerify = user?.passwordHash ?? DUMMY_ARGON2_HASH;
    let passwordValid = false;
    try {
      passwordValid = await argon2.verify(hashToVerify, dto.password);
    } catch {
      passwordValid = false;
    }

    if (!user || user.accountStatus !== AccountStatus.ACTIVE || !passwordValid) {
      await this.recordFailedAttempt(email, meta.ipAddress);
      await this.auditService.log({
        actorUserId: user?.id ?? null,
        action: AuditAction.AUTH_LOGIN_FAILED,
        entityType: 'User',
        entityId: user?.id ?? null,
        outcome: 'FAILURE',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { email, reason: !user ? 'unknown_user' : 'invalid_credentials_or_inactive' },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.clearAttemptCounters(email, meta.ipAddress);
    const persistent = dto.rememberMe ?? true;
    const tokens = await this.issueTokenPair(
      user.id,
      user.email,
      user.role as unknown as UserRole,
      user.tokenVersion,
      persistent,
    );

    await this.auditService.log({
      actorUserId: user.id,
      action: AuditAction.AUTH_LOGIN_SUCCESS,
      entityType: 'User',
      entityId: user.id,
      outcome: 'SUCCESS',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      ...tokens,
      persistent,
      user: this.toAuthUser(user),
    };
  }

  async refresh(
    refreshToken: string | undefined,
    meta: RequestMetadata,
  ): Promise<SessionTokensResult> {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token required');
    }

    let payload: JwtTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtTokenPayload>(refreshToken, {
        secret: this.configService.getOrThrow<string>('jwtRefreshSecret'),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh' || !payload.sub || !payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    let revoked: string | null;
    try {
      revoked = await this.redis.get(`revoked:jti:${payload.jti}`);
    } catch {
      throw new UnauthorizedException('Session verification unavailable');
    }
    if (revoked) {
      throw new UnauthorizedException('Refresh token revoked');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        accountStatus: true,
        tokenVersion: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (
      !user ||
      user.accountStatus !== AccountStatus.ACTIVE ||
      user.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    await this.revokeJti(payload.jti, payload.exp, REFRESH_TOKEN_TTL_SECONDS);

    const persistent = payload.persistent ?? true;
    const tokens = await this.issueTokenPair(
      user.id,
      user.email,
      user.role as unknown as UserRole,
      user.tokenVersion,
      persistent,
    );

    await this.auditService.log({
      actorUserId: user.id,
      action: AuditAction.AUTH_LOGIN_SUCCESS,
      entityType: 'Session',
      entityId: user.id,
      outcome: 'SUCCESS',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { grant: 'refresh_token' },
    });

    return {
      ...tokens,
      persistent,
      user: this.toAuthUser(user),
    };
  }

  async logout(
    actor: AuthenticatedUser,
    refreshToken: string | undefined,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.revokeJti(actor.jti, undefined, ACCESS_TOKEN_TTL_SECONDS);

    if (refreshToken) {
      try {
        const payload = await this.jwtService.verifyAsync<JwtTokenPayload>(refreshToken, {
          secret: this.configService.getOrThrow<string>('jwtRefreshSecret'),
          algorithms: ['HS256'],
        });
        if (payload.jti) {
          await this.revokeJti(payload.jti, payload.exp, REFRESH_TOKEN_TTL_SECONDS);
        }
      } catch {
        // Ignore expired/invalid refresh cookie during logout; tokenVersion increment still revokes it.
      }
    }

    await this.prisma.user.update({
      where: { id: actor.id },
      data: { tokenVersion: { increment: 1 } },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: AuditAction.AUTH_LOGOUT,
      entityType: 'User',
      entityId: actor.id,
      outcome: 'SUCCESS',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async changePassword(
    actor: AuthenticatedUser,
    dto: ChangePasswordDto,
    meta: RequestMetadata,
  ): Promise<SessionTokensResult> {
    if (dto.newPassword.trim().length < 12) {
      throw new BadRequestException('New password must be at least 12 non-whitespace characters');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must differ from current password');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        role: true,
        accountStatus: true,
        tokenVersion: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user || !(await argon2.verify(user.passwordHash, dto.currentPassword))) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const updated = await this.prisma.user.update({
      where: { id: actor.id },
      data: {
        passwordHash: newHash,
        passwordChangedAt: new Date(),
        tokenVersion: { increment: 1 },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        accountStatus: true,
        tokenVersion: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await this.revokeJti(actor.jti, undefined, ACCESS_TOKEN_TTL_SECONDS);

    await this.auditService.log({
      actorUserId: actor.id,
      action: AuditAction.AUTH_PASSWORD_CHANGED,
      entityType: 'User',
      entityId: actor.id,
      outcome: 'SUCCESS',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const tokens = await this.issueTokenPair(
      updated.id,
      updated.email,
      updated.role as unknown as UserRole,
      updated.tokenVersion,
    );

    return {
      ...tokens,
      persistent: true,
      user: this.toAuthUser(updated),
    };
  }

  async me(userId: string): Promise<AuthUser> {
    return this.usersService.getPublicProfile(userId);
  }

  private toAuthUser(user: {
    id: string;
    email: string;
    fullName?: string | null;
    role: PrismaUserRole | UserRole;
    accountStatus: AccountStatus | AuthUser['accountStatus'];
    timezone: string;
    createdAt: Date;
    updatedAt: Date;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName ?? null,
      role: user.role as unknown as UserRole,
      accountStatus: user.accountStatus as unknown as AuthUser['accountStatus'],
      timezone: user.timezone,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private async issueTokenPair(
    userId: string,
    email: string,
    role: UserRole,
    tokenVersion: number,
    persistent = true,
  ): Promise<{ accessToken: string; refreshToken: string; csrfToken: string }> {
    const accessPayload: JwtTokenPayload = {
      sub: userId,
      email,
      role,
      tokenVersion,
      jti: randomUUID(),
      type: 'access',
    };
    const refreshPayload: JwtTokenPayload = {
      sub: userId,
      email,
      role,
      tokenVersion,
      jti: randomUUID(),
      type: 'refresh',
      persistent,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.configService.getOrThrow<string>('jwtAccessSecret'),
        algorithm: 'HS256',
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.configService.getOrThrow<string>('jwtRefreshSecret'),
        algorithm: 'HS256',
        expiresIn: REFRESH_TOKEN_TTL_SECONDS,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      csrfToken: this.generateCsrfToken(),
    };
  }

  private async enforceRateLimit(email: string, ipAddress: string): Promise<void> {
    const [ipAttempts, emailAttempts] = await Promise.all([
      this.redis.get(`auth:rl:ip:${ipAddress}`),
      this.redis.get(`auth:rl:email:${email}`),
    ]);

    if (
      Number(ipAttempts ?? 0) >= MAX_IP_ATTEMPTS ||
      Number(emailAttempts ?? 0) >= MAX_ACCOUNT_ATTEMPTS
    ) {
      throw new HttpException(
        'Too many login attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async recordFailedAttempt(email: string, ipAddress: string): Promise<void> {
    await Promise.all([
      this.redis.incrWithTtl(`auth:rl:ip:${ipAddress}`, LOGIN_WINDOW_SECONDS),
      this.redis.incrWithTtl(`auth:rl:email:${email}`, LOGIN_WINDOW_SECONDS),
    ]);
  }

  private async clearAttemptCounters(email: string, ipAddress: string): Promise<void> {
    await Promise.all([
      this.redis.del(`auth:rl:ip:${ipAddress}`),
      this.redis.del(`auth:rl:email:${email}`),
    ]);
  }

  private async revokeJti(
    jti: string,
    exp: number | undefined,
    fallbackTtlSeconds: number,
  ): Promise<void> {
    const nowSec = Math.floor(Date.now() / 1000);
    const ttl = exp ? Math.max(exp - nowSec, 1) : fallbackTtlSeconds;
    await this.redis.set(`revoked:jti:${jti}`, '1', ttl);
  }
}
