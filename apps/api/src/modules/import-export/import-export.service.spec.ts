import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import JSZip from 'jszip';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RemindersService } from '../reminders/reminders.service';
import { ImportExportService, sanitizeCsvCell } from './import-export.service';

describe('ImportExportService', () => {
  const txMock = {
    company: { findFirst: jest.fn(), create: jest.fn() },
    jobSource: { findFirst: jest.fn(), create: jest.fn() },
    tag: { create: jest.fn() },
    userPreference: { findUnique: jest.fn(), create: jest.fn() },
    applicationStatus: { create: jest.fn() },
    application: { create: jest.fn() },
    applicationTag: { create: jest.fn() },
    applicationStatusHistory: { create: jest.fn() },
    interview: { create: jest.fn() },
    reminder: { create: jest.fn() },
  };

  const prisma = {
    $transaction: jest.fn((cb: (tx: typeof txMock) => unknown) => cb(txMock)),
    user: { findUnique: jest.fn() },
    userPreference: { findUnique: jest.fn() },
    company: { findMany: jest.fn() },
    jobSource: { findMany: jest.fn() },
    applicationStatus: { findMany: jest.fn() },
    tag: { findMany: jest.fn() },
    application: { findMany: jest.fn() },
    notification: { findMany: jest.fn() },
    importExportJob: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  } as unknown as PrismaService;

  const remindersService = {
    enqueueReminderJob: jest.fn().mockResolvedValue(undefined),
  } as unknown as RemindersService;

  let service: ImportExportService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ImportExportService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue(undefined) } },
        { provide: RemindersService, useValue: remindersService },
      ],
    }).compile();
    service = moduleRef.get(ImportExportService);
  });

  it('neutralizes CSV spreadsheet formula injection prefixes', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(sanitizeCsvCell('  =HYPERLINK()')).toBe("'  =HYPERLINK()");
    expect(sanitizeCsvCell('Acme Corp')).toBe('Acme Corp');
  });

  it('previews CSV rows cleanly, exposes invalid rows, and flags duplicates', async () => {
    (prisma.application.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'existing-1',
        jobTitle: 'Backend Engineer',
        canonicalJobUrl: 'https://acme.com/jobs/1',
        company: { name: 'Acme Corp' },
      },
    ]);

    const csvText = [
      'Company,Role,URL,Location,Work Mode',
      'Acme Corp,Backend Engineer,https://acme.com/jobs/1,Remote,REMOTE',
      'Beta Inc,,https://beta.com/2,Berlin,HYBRID',
      'Gamma Co,Staff Engineer,https://gamma.com/3,NYC,INVALID_MODE',
      'Delta Labs,Platform Engineer,https://delta.com/4,Bengaluru,ONSITE',
    ].join('\n');

    const res = await service.importCsv('user-1', { csvText, mode: 'preview' });
    expect(res.totalRows).toBe(4);
    expect(res.validCount).toBe(2);
    expect(res.invalidRows).toHaveLength(2);
    expect(res.duplicates).toHaveLength(1);
    expect(res.duplicates[0]?.existingApplicationId).toBe('existing-1');
  });

  it('exports applications scoped to userId with formula-sanitized CSV fields', async () => {
    (prisma.application.findMany as jest.Mock).mockResolvedValue([
      {
        company: { name: '=EVIL()', website: null, location: null },
        jobTitle: 'Security Engineer',
        jobUrl: null,
        location: 'Remote',
        workMode: 'REMOTE',
        employmentType: 'FULL_TIME',
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        experienceLevel: null,
        jobSource: { name: 'Referral' },
        currentStatus: { name: 'Applied' },
        appliedAt: new Date('2026-12-10T00:00:00Z'),
        priority: 'HIGH',
        notes: '+check',
        createdAt: new Date('2026-12-10T00:00:00Z'),
      },
    ]);
    (prisma.importExportJob.create as jest.Mock).mockResolvedValue({ id: 'job-exp-1' });

    const out = await service.exportCsv('user-1', { scope: 'all' });
    expect(out.rowCount).toBe(1);
    expect(out.csvContent).toContain("'=EVIL()");
    expect(out.csvContent).toContain("'+check");
  });

  it('creates JSON/ZIP backups excluding passwordHash and auth secrets', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ timezone: 'Asia/Kolkata' });
    (prisma.userPreference.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.company.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'c1',
        name: 'Acme',
        website: null,
        logoUrl: null,
        location: 'Remote',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    (prisma.jobSource.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.applicationStatus.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.tag.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.application.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.notification.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.importExportJob.create as jest.Mock).mockResolvedValue({ id: 'job-bkp-1' });

    const backup = await service.createBackup('user-1', { format: 'json' });
    const decodedText = Buffer.from(backup.contentBase64, 'base64').toString('utf8');
    expect(decodedText).not.toContain('passwordHash');
    expect(decodedText).not.toContain('authKey');
    const doc = JSON.parse(decodedText) as {
      format: string;
      version: string;
      companies: unknown[];
    };
    expect(doc.format).toBe('jobtrack-backup');
    expect(doc.version).toBe('1.0');
    expect(doc.companies).toHaveLength(1);
  });

  it('blocks ZIP path traversal and enforces confirm=true and duplicate safety on restore', async () => {
    const evilZip = new JSZip();
    evilZip.file('../escape.json', '{}');
    evilZip.file('jobtrack-backup.json', '{}');
    const evilBuf = await evilZip.generateAsync({ type: 'nodebuffer' });

    await expect(
      service.restoreBackup('user-1', {
        format: 'zip',
        contentBase64: evilBuf.toString('base64'),
        mode: 'preview',
      }),
    ).rejects.toThrow(BadRequestException);

    const validDoc = {
      format: 'jobtrack-backup',
      version: '1.0',
      exportedAt: '2026-12-18T00:00:00.000Z',
      timezone: 'Asia/Kolkata',
      userPreferences: null,
      companies: [
        {
          id: 'old-c1',
          name: 'Acme',
          website: null,
          logoUrl: null,
          location: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      jobSources: [],
      customStatuses: [],
      tags: [],
      applications: [
        {
          id: 'existing-app-id',
          companyId: 'old-c1',
          jobTitle: 'Existing Role',
          jobUrl: null,
          canonicalJobUrl: null,
          location: null,
          workMode: null,
          employmentType: null,
          salaryMin: null,
          salaryMax: null,
          salaryCurrency: null,
          experienceLevel: null,
          jobDescription: null,
          jobSourceId: null,
          currentStatusSlug: 'applied',
          appliedAt: null,
          priority: 'MEDIUM',
          notes: null,
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          statusChangedAt: '2026-12-01T00:00:00.000Z',
          archivedAt: null,
          deletedAt: null,
          tagIds: [],
          statusHistory: [],
          interviews: [],
          reminders: [],
        },
      ],
      notifications: [],
    };
    const jsonB64 = Buffer.from(JSON.stringify(validDoc), 'utf8').toString('base64');

    await expect(
      service.restoreBackup('user-1', {
        format: 'json',
        contentBase64: jsonB64,
        mode: 'commit',
        confirm: false,
      }),
    ).rejects.toThrow(BadRequestException);

    (prisma.company.findMany as jest.Mock).mockResolvedValue([{ id: 'c1', name: 'Acme' }]);
    (prisma.tag.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.application.findMany as jest.Mock).mockResolvedValue([
      {
        id: 'existing-app-id',
        jobTitle: 'Existing Role',
        canonicalJobUrl: null,
        company: { name: 'Acme' },
      },
    ]);
    (prisma.applicationStatus.findMany as jest.Mock).mockResolvedValue([
      { id: 'st-applied', slug: 'applied' },
    ]);

    await expect(
      service.restoreBackup('user-1', {
        format: 'json',
        contentBase64: Buffer.from(
          JSON.stringify({
            format: 'jobtrack-backup',
            version: '1.0',
            companies: 'bad',
            applications: [],
          }),
          'utf8',
        ).toString('base64'),
        mode: 'preview',
      }),
    ).rejects.toThrow(BadRequestException);

    const preview = await service.restoreBackup('user-1', {
      format: 'json',
      contentBase64: jsonB64,
      mode: 'preview',
    });
    expect(preview.summary.createdApplications).toBe(0);
    expect(preview.summary.skippedDuplicateApplications).toBe(1);
  });
});
