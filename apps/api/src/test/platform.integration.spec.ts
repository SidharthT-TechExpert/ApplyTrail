import { AccountStatus, Priority, StatusCategory, UserRole } from '@jobtrack/shared';
import { ValidationPipe } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { CsrfGuard } from '../common/guards/csrf.guard';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../database/prisma.service';
import { AdminController } from '../modules/admin/admin.controller';
import { AdminService } from '../modules/admin/admin.service';
import { ApplicationsController } from '../modules/applications/applications.controller';
import { ApplicationsService } from '../modules/applications/applications.service';
import { AuditService } from '../modules/audit/audit.service';

describe('JobTrack Platform HTTP & Guard Integration', () => {
  const prisma = {
    user: {
      count: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    interview: { count: jest.fn() },
    notification: { count: jest.fn() },
    auditLog: { findMany: jest.fn() },
  } as unknown as PrismaService;

  const auditService = { log: jest.fn().mockResolvedValue(undefined) };

  const appsService = {
    list: jest.fn(),
    getById: jest.fn(),
    create: jest.fn(),
    updateStatus: jest.fn(),
  } as unknown as ApplicationsService;

  let currentActor = {
    id: 'user-regular',
    email: 'user@jobtrack.local',
    role: UserRole.USER,
    accountStatus: AccountStatus.ACTIVE,
    timezone: 'Asia/Kolkata',
    jti: 'jti-1',
    tokenVersion: 1,
  };

  it('enforces ValidationPipe, @Roles(ADMIN) access denial with AuditLog, and ownership scoping', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ApplicationsController, AdminController],
      providers: [
        Reflector,
        { provide: ApplicationsService, useValue: appsService },
        {
          provide: AdminService,
          useValue: { getOverview: jest.fn().mockResolvedValue({ users: { total: 1 } }) },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: {
              switchToHttp: () => { getRequest: () => Record<string, unknown> };
            }) => {
              const req = ctx.switchToHttp().getRequest();
              req.user = currentActor;
              return true;
            },
          },
        },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: APP_GUARD, useClass: CsrfGuard },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser('test-cookie-secret-12345678901234567890'));
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    await app.listen(0, '127.0.0.1');
    const baseUrl = await app.getUrl();

    try {
      // 1. Standard USER rejected on /api/v1/admin/overview with 403 and AUTH_ACCESS_DENIED audit
      const deniedRes = await fetch(`${baseUrl}/api/v1/admin/overview`);
      expect(deniedRes.status).toBe(403);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'user-regular',
          action: 'AUTH_ACCESS_DENIED',
          outcome: 'DENIED',
        }),
      );

      // 2. ADMIN allowed on /api/v1/admin/overview
      currentActor = { ...currentActor, id: 'user-admin', role: UserRole.ADMIN };
      const adminRes = await fetch(`${baseUrl}/api/v1/admin/overview`);
      expect(adminRes.status).toBe(200);
      const adminBody = (await adminRes.json()) as { users: { total: number } };
      expect(adminBody.users.total).toBe(1);

      // 3. CSRF guard rejects mutating POST without matching cookie & X-CSRF-Token
      const csrfFailRes = await fetch(`${baseUrl}/api/v1/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName: 'Acme', jobTitle: 'Engineer' }),
      });
      expect(csrfFailRes.status).toBe(403);

      // 4. Global ValidationPipe rejects client-supplied userId (forbidNonWhitelisted)
      const token = 'e2e-csrf-token-123456';
      const whitelistFailRes = await fetch(`${baseUrl}/api/v1/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `csrf_token=${token}`,
          'X-CSRF-Token': token,
        },
        body: JSON.stringify({
          userId: 'attacker-spoofed-id',
          companyName: 'Acme',
          jobTitle: 'Engineer',
        }),
      });
      expect(whitelistFailRes.status).toBe(400);

      // 5. Valid CSRF + DTO resolves userId strictly from authenticated actor
      (appsService.create as jest.Mock).mockResolvedValueOnce({
        id: '11111111-1111-4111-8111-111111111111',
        priority: Priority.MEDIUM,
        currentStatus: { category: StatusCategory.IN_PROGRESS },
      });
      const okRes = await fetch(`${baseUrl}/api/v1/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `csrf_token=${token}`,
          'X-CSRF-Token': token,
        },
        body: JSON.stringify({
          companyName: 'Acme Corp',
          jobTitle: 'Backend Engineer',
        }),
      });
      expect(okRes.status).toBe(201);
      expect(appsService.create).toHaveBeenCalledWith(
        'user-admin',
        expect.objectContaining({
          companyName: 'Acme Corp',
          jobTitle: 'Backend Engineer',
        }),
      );
    } finally {
      await app.close();
    }
  });
});
