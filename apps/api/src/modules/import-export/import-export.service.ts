import {
  AuditAction,
  type BackupCreateResponse,
  type CsvColumnMapping,
  type CsvExportResponse,
  type CsvImportDuplicateMatch,
  type CsvImportField,
  type CsvImportPreviewRow,
  type CsvImportResponse,
  type CsvImportRowIssue,
  DEFAULT_TIMEZONE,
  EmploymentType,
  ImportExportStatus,
  ImportExportType,
  InterviewOutcome,
  InterviewType,
  type JobTrackBackupDocument,
  Priority,
  ReminderStatus,
  ReminderType,
  type RestoreBackupResponse,
  StatusCategory,
  WorkMode,
} from '@jobtrack/shared';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { parse as parseCsv } from 'csv-parse/sync';
import { stringify as stringifyCsv } from 'csv-stringify/sync';
import JSZip from 'jszip';
import { PrismaService } from '../../database/prisma.service';
import { canonicalizeJobUrl } from '../applications/applications.service';
import { AuditService } from '../audit/audit.service';
import { RemindersService } from '../reminders/reminders.service';
import type {
  CreateBackupDto,
  CsvExportDto,
  CsvImportDto,
  ListImportExportJobsDto,
  RestoreBackupDto,
} from './dto/import-export.dto';

const MAX_CSV_ROWS = 2000;
const MAX_BACKUP_COMPRESSED_BYTES = 2 * 1024 * 1024;
const MAX_BACKUP_JSON_BYTES = 10 * 1024 * 1024;

const HEADER_SYNONYMS: Record<CsvImportField, string[]> = {
  companyName: ['company', 'companyname', 'company_name', 'organization', 'employer'],
  jobTitle: ['jobtitle', 'job_title', 'title', 'role', 'position'],
  jobUrl: ['joburl', 'job_url', 'url', 'link', 'postingurl', 'applicationurl'],
  companyWebsite: ['companywebsite', 'company_website', 'website'],
  companyLocation: ['companylocation', 'company_location', 'hq'],
  location: ['location', 'joblocation', 'job_location', 'city'],
  workMode: ['workmode', 'work_mode', 'mode', 'remote'],
  employmentType: ['employmenttype', 'employment_type', 'type', 'jobtype'],
  salaryMin: ['salarymin', 'salary_min', 'minsalary'],
  salaryMax: ['salarymax', 'salary_max', 'maxsalary'],
  salaryCurrency: ['salarycurrency', 'salary_currency', 'currency'],
  experienceLevel: ['experiencelevel', 'experience_level', 'seniority', 'level'],
  jobDescription: ['jobdescription', 'job_description', 'description'],
  jobSourceName: ['jobsource', 'job_source', 'source', 'platform'],
  statusName: ['status', 'statusname', 'currentstatus', 'stage'],
  appliedAt: ['appliedat', 'applied_at', 'applieddate', 'applied_date', 'dateapplied'],
  priority: ['priority'],
  notes: ['notes', 'personalnotes', 'comments'],
};

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (str.length === 0) {
    return '';
  }
  if (FORMULA_PREFIX_RE.test(str) || FORMULA_PREFIX_RE.test(str.trimStart())) {
    return `'${str}`;
  }
  return str;
}

function normalizeText(value?: string | null): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseOptionalEnum<T extends Record<string, string>>(
  raw: string,
  enumObj: T,
): T[keyof T] | null | 'INVALID' {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase().replace(/[\s-]+/g, '_');
  const values = Object.values(enumObj) as string[];
  if (values.includes(upper)) {
    return upper as T[keyof T];
  }
  if (values.includes(WorkMode.ONSITE) && upper === 'ON_SITE') {
    return WorkMode.ONSITE as unknown as T[keyof T];
  }
  return 'INVALID';
}

function sanitizeHttpUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function readZipEntryBounded(entry: JSZip.JSZipObject, maxBytes: number): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;
    const stream = entry.nodeStream('nodebuffer');

    stream.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        settled = true;
        const destroyable = stream as unknown as {
          pause?: () => void;
          destroy?: () => void;
        };
        destroyable.pause?.();
        destroyable.destroy?.();
        reject(new BadRequestException('Decompressed backup exceeds maximum allowed size'));
        return;
      }
      chunks.push(chunk);
    });

    stream.on('error', () => {
      if (settled) return;
      settled = true;
      reject(new BadRequestException('Failed to read backup ZIP archive'));
    });

    stream.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
  });
}

function suggestColumnMapping(headers: string[]): CsvColumnMapping {
  const mapping: CsvColumnMapping = {};
  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: h
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, ''),
  }));

  for (const [field, aliases] of Object.entries(HEADER_SYNONYMS) as [CsvImportField, string[]][]) {
    const match = normalizedHeaders.find(
      (h) => aliases.includes(h.norm) || aliases.includes(h.norm.replace(/_/g, '')),
    );
    if (match) {
      mapping[field] = match.raw;
    }
  }
  return mapping;
}

interface ParsedCandidateRow {
  rowNumber: number;
  companyName: string;
  jobTitle: string;
  jobUrl: string | null;
  canonicalJobUrl: string | null;
  companyWebsite: string | null;
  companyLocation: string | null;
  location: string | null;
  workMode: WorkMode | null;
  employmentType: EmploymentType | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  experienceLevel: string | null;
  jobDescription: string | null;
  jobSourceName: string | null;
  statusName: string | null;
  appliedAt: Date | null;
  priority: Priority;
  notes: string | null;
  isDuplicate: boolean;
}

@Injectable()
export class ImportExportService {
  private readonly logger = new Logger(ImportExportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly remindersService: RemindersService,
  ) {}

  async importCsv(userId: string, dto: CsvImportDto): Promise<CsvImportResponse> {
    let rawRecords: Record<string, string>[];
    let headers: string[] = [];

    try {
      const matrix = parseCsv(dto.csvText, {
        bom: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
      }) as string[][];

      if (matrix.length === 0) {
        throw new BadRequestException('CSV file is empty');
      }
      const rawHeaderRow = (matrix[0] ?? []).map((h) => String(h).trim());
      headers = rawHeaderRow.filter(Boolean);
      if (headers.length === 0) {
        throw new BadRequestException('CSV header row is missing valid column names');
      }
      if (matrix.length - 1 > MAX_CSV_ROWS) {
        throw new BadRequestException(`CSV exceeds maximum row limit of ${MAX_CSV_ROWS}`);
      }

      rawRecords = matrix.slice(1).map((cols) => {
        const record: Record<string, string> = {};
        rawHeaderRow.forEach((h, idx) => {
          if (h) {
            record[h] = cols[idx] !== undefined ? String(cols[idx]).trim() : '';
          }
        });
        return record;
      });
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Unable to parse CSV file. Verify delimiters and encoding.');
    }

    const suggestedMapping = suggestColumnMapping(headers);
    const activeMapping: CsvColumnMapping = dto.mapping
      ? (dto.mapping as CsvColumnMapping)
      : suggestedMapping;

    const existingApps = await this.prisma.application.findMany({
      where: { userId, deletedAt: null },
      select: {
        id: true,
        jobTitle: true,
        canonicalJobUrl: true,
        company: { select: { name: true } },
      },
    });

    const urlToId = new Map<string, string>();
    const titleCompanyToId = new Map<string, string>();
    for (const app of existingApps) {
      if (app.canonicalJobUrl) urlToId.set(app.canonicalJobUrl, app.id);
      titleCompanyToId.set(
        `${normalizeText(app.company.name)}::${normalizeText(app.jobTitle)}`,
        app.id,
      );
    }

    const seenBatchUrls = new Set<string>();
    const seenBatchPairs = new Set<string>();
    const invalidRows: CsvImportRowIssue[] = [];
    const duplicates: CsvImportDuplicateMatch[] = [];
    const previewRows: CsvImportPreviewRow[] = [];
    const validCandidates: ParsedCandidateRow[] = [];

    const pick = (row: Record<string, string>, field: CsvImportField): string => {
      const colName = activeMapping[field];
      if (!colName || !Object.hasOwn(row, colName)) {
        return '';
      }
      return (row[colName] ?? '').trim();
    };

    rawRecords.forEach((raw, idx) => {
      const rowNumber = idx + 2;
      const companyName = pick(raw, 'companyName');
      const jobTitle = pick(raw, 'jobTitle');

      if (!companyName || !jobTitle) {
        invalidRows.push({
          rowNumber,
          reason: 'Missing required companyName or jobTitle column value',
          raw,
        });
        return;
      }

      const jobUrlRaw = pick(raw, 'jobUrl');
      if (jobUrlRaw) {
        try {
          const parsedUrl = new URL(jobUrlRaw);
          if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
            throw new Error('bad protocol');
          }
        } catch {
          invalidRows.push({ rowNumber, reason: `Invalid job URL: ${jobUrlRaw}`, raw });
          return;
        }
      }

      const workModeParsed = parseOptionalEnum(pick(raw, 'workMode'), WorkMode);
      if (workModeParsed === 'INVALID') {
        invalidRows.push({
          rowNumber,
          reason: `Invalid workMode "${pick(raw, 'workMode')}"`,
          raw,
        });
        return;
      }

      const empTypeParsed = parseOptionalEnum(pick(raw, 'employmentType'), EmploymentType);
      if (empTypeParsed === 'INVALID') {
        invalidRows.push({
          rowNumber,
          reason: `Invalid employmentType "${pick(raw, 'employmentType')}"`,
          raw,
        });
        return;
      }

      const priorityParsed = parseOptionalEnum(pick(raw, 'priority'), Priority);
      if (priorityParsed === 'INVALID') {
        invalidRows.push({
          rowNumber,
          reason: `Invalid priority "${pick(raw, 'priority')}"`,
          raw,
        });
        return;
      }

      const salMinRaw = pick(raw, 'salaryMin');
      const salMaxRaw = pick(raw, 'salaryMax');
      const salaryMin = salMinRaw ? Number(salMinRaw) : null;
      const salaryMax = salMaxRaw ? Number(salMaxRaw) : null;
      if (
        (salaryMin !== null && (!Number.isInteger(salaryMin) || salaryMin < 0)) ||
        (salaryMax !== null && (!Number.isInteger(salaryMax) || salaryMax < 0)) ||
        (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax)
      ) {
        invalidRows.push({ rowNumber, reason: 'Invalid salary range values', raw });
        return;
      }

      const appliedRaw = pick(raw, 'appliedAt');
      let appliedAt: Date | null = null;
      if (appliedRaw) {
        const parsedDate = new Date(appliedRaw);
        if (Number.isNaN(parsedDate.getTime())) {
          invalidRows.push({ rowNumber, reason: `Invalid appliedAt date: ${appliedRaw}`, raw });
          return;
        }
        appliedAt = parsedDate;
      }

      const canonical = canonicalizeJobUrl(jobUrlRaw || null);
      const pairKey = `${normalizeText(companyName)}::${normalizeText(jobTitle)}`;
      const matchedExistingId =
        (canonical ? urlToId.get(canonical) : undefined) ?? titleCompanyToId.get(pairKey) ?? null;
      const isBatchDup =
        (canonical !== null && seenBatchUrls.has(canonical)) || seenBatchPairs.has(pairKey);

      const isDuplicate = matchedExistingId !== null || isBatchDup;
      if (canonical) seenBatchUrls.add(canonical);
      seenBatchPairs.add(pairKey);

      if (isDuplicate) {
        duplicates.push({
          rowNumber,
          companyName,
          jobTitle,
          existingApplicationId: matchedExistingId,
          reason: matchedExistingId
            ? 'Matches existing tracked application'
            : 'Duplicate entry within the uploaded CSV file',
        });
      }

      const statusName = pick(raw, 'statusName') || null;
      const priority = priorityParsed ?? Priority.MEDIUM;
      const companyWebsiteRaw = pick(raw, 'companyWebsite');
      const companyWebsite = companyWebsiteRaw ? sanitizeHttpUrl(companyWebsiteRaw) : null;
      if (companyWebsiteRaw && !companyWebsite) {
        invalidRows.push({
          rowNumber,
          reason: `Invalid companyWebsite URL: ${companyWebsiteRaw}`,
          raw,
        });
        return;
      }

      const candidate: ParsedCandidateRow = {
        rowNumber,
        companyName,
        jobTitle,
        jobUrl: jobUrlRaw || null,
        canonicalJobUrl: canonical,
        companyWebsite,
        companyLocation: pick(raw, 'companyLocation') || null,
        location: pick(raw, 'location') || null,
        workMode: workModeParsed,
        employmentType: empTypeParsed,
        salaryMin,
        salaryMax,
        salaryCurrency: pick(raw, 'salaryCurrency').toUpperCase() || null,
        experienceLevel: pick(raw, 'experienceLevel') || null,
        jobDescription: pick(raw, 'jobDescription') || null,
        jobSourceName: pick(raw, 'jobSourceName') || null,
        statusName,
        appliedAt,
        priority,
        notes: pick(raw, 'notes') || null,
        isDuplicate,
      };

      validCandidates.push(candidate);
      previewRows.push({
        rowNumber,
        companyName,
        jobTitle,
        location: candidate.location,
        workMode: candidate.workMode,
        employmentType: candidate.employmentType,
        priority: candidate.priority,
        statusName,
        appliedAt: appliedAt ? appliedAt.toISOString() : null,
        isDuplicate,
      });
    });

    if (dto.mode === 'preview') {
      return {
        mode: 'preview',
        jobId: null,
        headers,
        suggestedMapping,
        totalRows: rawRecords.length,
        validCount: validCandidates.length,
        invalidRows,
        duplicates,
        previewRows: previewRows.slice(0, 50),
        importedCount: 0,
        skippedDuplicateCount: 0,
      };
    }

    const skipDuplicates = dto.skipDuplicates ?? true;
    const toImport = validCandidates.filter((row) => !(skipDuplicates && row.isDuplicate));
    const skippedDuplicateCount = validCandidates.length - toImport.length;

    const statuses = await this.prisma.applicationStatus.findMany({
      where: { OR: [{ userId: null, isSystem: true }, { userId }], isActive: true },
      orderBy: [{ sortOrder: 'asc' }],
    });
    const appliedDefaultStatus = statuses.find((s) => s.slug === 'applied') ?? statuses[0];
    const savedDefaultStatus =
      statuses.find((s) => s.slug === 'interested-saved') ?? appliedDefaultStatus;

    if (!appliedDefaultStatus || !savedDefaultStatus) {
      throw new BadRequestException('No active application statuses available for import');
    }

    await this.prisma.$transaction(
      async (tx) => {
        const companyCache = new Map<string, string>();
        const sourceCache = new Map<string, string>();

        for (const item of toImport) {
          const compKey = normalizeText(item.companyName);
          let companyId = companyCache.get(compKey);
          if (!companyId) {
            const existingCo = await tx.company.findFirst({
              where: { userId, name: { equals: item.companyName, mode: 'insensitive' } },
              select: { id: true },
            });
            if (existingCo) {
              companyId = existingCo.id;
            } else {
              const createdCo = await tx.company.create({
                data: {
                  userId,
                  name: item.companyName,
                  website: item.companyWebsite,
                  location: item.companyLocation ?? item.location,
                },
                select: { id: true },
              });
              companyId = createdCo.id;
            }
            companyCache.set(compKey, companyId);
          }

          let jobSourceId: string | null = null;
          if (item.jobSourceName) {
            const srcKey = normalizeText(item.jobSourceName);
            jobSourceId = sourceCache.get(srcKey) ?? null;
            if (!jobSourceId) {
              const existingSrc = await tx.jobSource.findFirst({
                where: { userId, name: { equals: item.jobSourceName, mode: 'insensitive' } },
                select: { id: true },
              });
              if (existingSrc) {
                jobSourceId = existingSrc.id;
              } else {
                const createdSrc = await tx.jobSource.create({
                  data: { userId, name: item.jobSourceName, isDefault: false },
                  select: { id: true },
                });
                jobSourceId = createdSrc.id;
              }
              sourceCache.set(srcKey, jobSourceId);
            }
          }

          const matchedStatus = item.statusName
            ? statuses.find(
                (s) =>
                  normalizeText(s.name) === normalizeText(item.statusName) ||
                  normalizeText(s.slug) === normalizeText(item.statusName),
              )
            : undefined;
          const targetStatus =
            matchedStatus ?? (item.appliedAt ? appliedDefaultStatus : savedDefaultStatus);
          const now = new Date();
          const resolvedAppliedAt =
            item.appliedAt ?? (targetStatus.slug !== 'interested-saved' ? now : null);

          const createdApp = await tx.application.create({
            data: {
              userId,
              companyId,
              jobTitle: item.jobTitle,
              jobUrl: item.jobUrl,
              canonicalJobUrl: item.canonicalJobUrl,
              location: item.location,
              workMode: item.workMode,
              employmentType: item.employmentType,
              salaryMin: item.salaryMin,
              salaryMax: item.salaryMax,
              salaryCurrency: item.salaryCurrency,
              experienceLevel: item.experienceLevel,
              jobDescription: item.jobDescription,
              jobSourceId,
              currentStatusId: targetStatus.id,
              appliedAt: resolvedAppliedAt,
              priority: item.priority,
              notes: item.notes,
              statusChangedAt: now,
            },
            select: { id: true },
          });

          await tx.applicationStatusHistory.create({
            data: {
              applicationId: createdApp.id,
              previousStatusId: null,
              newStatusId: targetStatus.id,
              changedByUserId: userId,
              notes: 'Imported via CSV',
              changedAt: now,
            },
          });
        }
      },
      { timeout: 30_000 },
    );

    const job = await this.prisma.importExportJob.create({
      data: {
        userId,
        type: ImportExportType.CSV_IMPORT,
        status: ImportExportStatus.COMPLETED,
        resultSummary: {
          totalRows: rawRecords.length,
          importedCount: toImport.length,
          skippedDuplicateCount,
          invalidCount: invalidRows.length,
        },
        errorSummary:
          invalidRows.length > 0
            ? {
                invalidRows: invalidRows
                  .slice(0, 50)
                  .map((r) => ({ rowNumber: r.rowNumber, reason: r.reason })),
              }
            : undefined,
        completedAt: new Date(),
      },
      select: { id: true },
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.CSV_IMPORTED,
      entityType: 'ImportExportJob',
      entityId: job.id,
      metadata: {
        importedCount: toImport.length,
        skippedDuplicateCount,
        invalidCount: invalidRows.length,
      },
    });

    return {
      mode: 'commit',
      jobId: job.id,
      headers,
      suggestedMapping,
      totalRows: rawRecords.length,
      validCount: validCandidates.length,
      invalidRows,
      duplicates,
      previewRows: previewRows.slice(0, 50),
      importedCount: toImport.length,
      skippedDuplicateCount,
    };
  }

  async exportCsv(userId: string, dto: CsvExportDto = {}): Promise<CsvExportResponse> {
    const scope = dto.scope ?? 'all';
    const where: Prisma.ApplicationWhereInput = { userId };

    if (scope === 'selected') {
      if (!dto.applicationIds || dto.applicationIds.length === 0) {
        throw new BadRequestException('Select at least one application for selected CSV export');
      }
      where.id = { in: dto.applicationIds };
    } else if (scope === 'filtered') {
      if (dto.archiveState === 'archived') {
        where.deletedAt = null;
        where.archivedAt = { not: null };
      } else if (dto.archiveState === 'trashed') {
        where.deletedAt = { not: null };
      } else if (dto.archiveState !== 'all') {
        where.deletedAt = null;
        where.archivedAt = null;
      }
      if (dto.statusId) where.currentStatusId = dto.statusId;
      if (dto.jobSourceId) where.jobSourceId = dto.jobSourceId;
      if (dto.q?.trim()) {
        const term = dto.q.trim();
        where.OR = [
          { jobTitle: { contains: term, mode: 'insensitive' } },
          { company: { name: { contains: term, mode: 'insensitive' } } },
          { location: { contains: term, mode: 'insensitive' } },
        ];
      }
    } else {
      where.deletedAt = null;
    }

    const rows = await this.prisma.application.findMany({
      where,
      include: {
        company: { select: { name: true, website: true, location: true } },
        jobSource: { select: { name: true } },
        currentStatus: { select: { name: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    const csvRecords = rows.map((row) => ({
      companyName: sanitizeCsvCell(row.company.name),
      jobTitle: sanitizeCsvCell(row.jobTitle),
      jobUrl: sanitizeCsvCell(row.jobUrl),
      location: sanitizeCsvCell(row.location),
      workMode: sanitizeCsvCell(row.workMode),
      employmentType: sanitizeCsvCell(row.employmentType),
      salaryMin: sanitizeCsvCell(row.salaryMin),
      salaryMax: sanitizeCsvCell(row.salaryMax),
      salaryCurrency: sanitizeCsvCell(row.salaryCurrency),
      experienceLevel: sanitizeCsvCell(row.experienceLevel),
      jobSourceName: sanitizeCsvCell(row.jobSource?.name),
      statusName: sanitizeCsvCell(row.currentStatus.name),
      appliedAt: sanitizeCsvCell(row.appliedAt ? row.appliedAt.toISOString() : ''),
      priority: sanitizeCsvCell(row.priority),
      notes: sanitizeCsvCell(row.notes),
      createdAt: sanitizeCsvCell(row.createdAt.toISOString()),
    }));

    const csvContent = stringifyCsv(csvRecords, { header: true });

    const job = await this.prisma.importExportJob.create({
      data: {
        userId,
        type: ImportExportType.CSV_EXPORT,
        status: ImportExportStatus.COMPLETED,
        resultSummary: { scope, rowCount: rows.length },
        completedAt: new Date(),
      },
      select: { id: true },
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.CSV_EXPORTED,
      entityType: 'ImportExportJob',
      entityId: job.id,
      metadata: { scope, rowCount: rows.length },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return {
      jobId: job.id,
      filename: `jobtrack-applications-${stamp}.csv`,
      rowCount: rows.length,
      csvContent,
    };
  }

  async createBackup(userId: string, dto: CreateBackupDto = {}): Promise<BackupCreateResponse> {
    const format = dto.format ?? 'zip';

    const [
      user,
      preference,
      companies,
      jobSources,
      customStatuses,
      tags,
      applications,
      notifications,
    ] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } }),
      this.prisma.userPreference.findUnique({
        where: { userId },
        select: {
          defaultReminderDays: true,
          notificationPreferences: true,
          dashboardPreferences: true,
          timezone: true,
        },
      }),
      this.prisma.company.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.jobSource.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.applicationStatus.findMany({
        where: { userId, isSystem: false },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.tag.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.application.findMany({
        where: { userId },
        include: {
          currentStatus: { select: { slug: true } },
          tags: { select: { tagId: true } },
          statusHistory: {
            orderBy: { changedAt: 'asc' },
            include: {
              previousStatus: { select: { slug: true } },
              newStatus: { select: { slug: true } },
            },
          },
          interviews: { orderBy: { scheduledAt: 'asc' } },
          reminders: { orderBy: { dueAt: 'asc' } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
        take: 500,
      }),
    ]);

    const doc: JobTrackBackupDocument = {
      format: 'jobtrack-backup',
      version: '1.0',
      exportedAt: new Date().toISOString(),
      timezone: preference?.timezone ?? user?.timezone ?? DEFAULT_TIMEZONE,
      userPreferences: preference
        ? {
            defaultReminderDays: preference.defaultReminderDays,
            notificationPreferences: (preference.notificationPreferences ?? {}) as Record<
              string,
              unknown
            >,
            dashboardPreferences: (preference.dashboardPreferences ?? {}) as Record<
              string,
              unknown
            >,
            timezone: preference.timezone,
          }
        : null,
      companies: companies.map((c) => ({
        id: c.id,
        name: c.name,
        website: c.website,
        logoUrl: c.logoUrl,
        location: c.location,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      jobSources: jobSources.map((s) => ({
        id: s.id,
        name: s.name,
        isDefault: s.isDefault,
        createdAt: s.createdAt.toISOString(),
      })),
      customStatuses: customStatuses.map((st) => ({
        id: st.id,
        name: st.name,
        slug: st.slug,
        category: st.category,
        color: st.color,
        sortOrder: st.sortOrder,
        isTerminal: st.isTerminal,
        isActive: st.isActive,
      })),
      tags: tags.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        createdAt: t.createdAt.toISOString(),
      })),
      applications: applications.map((app) => ({
        id: app.id,
        companyId: app.companyId,
        jobTitle: app.jobTitle,
        jobUrl: app.jobUrl,
        canonicalJobUrl: app.canonicalJobUrl,
        location: app.location,
        workMode: app.workMode,
        employmentType: app.employmentType,
        salaryMin: app.salaryMin,
        salaryMax: app.salaryMax,
        salaryCurrency: app.salaryCurrency,
        experienceLevel: app.experienceLevel,
        jobDescription: app.jobDescription,
        jobSourceId: app.jobSourceId,
        currentStatusSlug: app.currentStatus.slug,
        appliedAt: app.appliedAt ? app.appliedAt.toISOString() : null,
        priority: app.priority,
        notes: app.notes,
        createdAt: app.createdAt.toISOString(),
        updatedAt: app.updatedAt.toISOString(),
        statusChangedAt: app.statusChangedAt.toISOString(),
        archivedAt: app.archivedAt ? app.archivedAt.toISOString() : null,
        deletedAt: app.deletedAt ? app.deletedAt.toISOString() : null,
        tagIds: app.tags.map((t) => t.tagId),
        statusHistory: app.statusHistory.map((h) => ({
          id: h.id,
          previousStatusSlug: h.previousStatus?.slug ?? null,
          newStatusSlug: h.newStatus.slug,
          notes: h.notes,
          changedAt: h.changedAt.toISOString(),
          createdAt: h.createdAt.toISOString(),
        })),
        interviews: app.interviews.map((iv) => ({
          id: iv.id,
          roundName: iv.roundName,
          interviewType: iv.interviewType,
          scheduledAt: iv.scheduledAt.toISOString(),
          durationMinutes: iv.durationMinutes,
          timezone: iv.timezone,
          meetingUrl: iv.meetingUrl,
          interviewerName: iv.interviewerName,
          interviewerDetails: iv.interviewerDetails,
          preparationNotes: iv.preparationNotes,
          questionsToPrepare: iv.questionsToPrepare,
          outcome: iv.outcome,
          feedback: iv.feedback,
          followUpNotes: iv.followUpNotes,
          createdAt: iv.createdAt.toISOString(),
          updatedAt: iv.updatedAt.toISOString(),
        })),
        reminders: app.reminders.map((rem) => ({
          id: rem.id,
          interviewId: rem.interviewId,
          type: rem.type,
          title: rem.title,
          message: rem.message,
          dueAt: rem.dueAt.toISOString(),
          status: rem.status,
          completedAt: rem.completedAt ? rem.completedAt.toISOString() : null,
          createdAt: rem.createdAt.toISOString(),
          updatedAt: rem.updatedAt.toISOString(),
        })),
      })),
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        channel: n.channel,
        status: n.status,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
    };

    const jsonString = JSON.stringify(doc, null, 2);
    let buffer: Buffer;
    let mimeType: string;
    const stamp = new Date().toISOString().slice(0, 10);
    let filename: string;

    if (format === 'zip') {
      const zip = new JSZip();
      zip.file('jobtrack-backup.json', jsonString);
      buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      mimeType = 'application/zip';
      filename = `jobtrack-backup-${stamp}.zip`;
    } else {
      buffer = Buffer.from(jsonString, 'utf8');
      mimeType = 'application/json';
      filename = `jobtrack-backup-${stamp}.json`;
    }

    const totalInterviews = doc.applications.reduce((sum, a) => sum + a.interviews.length, 0);
    const totalReminders = doc.applications.reduce((sum, a) => sum + a.reminders.length, 0);

    const job = await this.prisma.importExportJob.create({
      data: {
        userId,
        type: ImportExportType.FULL_BACKUP,
        status: ImportExportStatus.COMPLETED,
        resultSummary: {
          format,
          version: doc.version,
          applications: doc.applications.length,
          companies: doc.companies.length,
          interviews: totalInterviews,
          reminders: totalReminders,
        },
        completedAt: new Date(),
      },
      select: { id: true },
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.BACKUP_CREATED,
      entityType: 'ImportExportJob',
      entityId: job.id,
      metadata: { format, applications: doc.applications.length },
    });

    return {
      jobId: job.id,
      format,
      filename,
      mimeType,
      contentBase64: buffer.toString('base64'),
      counts: {
        companies: doc.companies.length,
        applications: doc.applications.length,
        interviews: totalInterviews,
        reminders: totalReminders,
        tags: doc.tags.length,
        notifications: doc.notifications.length,
      },
    };
  }

  private async decodeAndValidateBackup(dto: RestoreBackupDto): Promise<JobTrackBackupDocument> {
    const rawBuffer = Buffer.from(dto.contentBase64, 'base64');
    if (rawBuffer.length === 0 || rawBuffer.length > MAX_BACKUP_COMPRESSED_BYTES) {
      throw new BadRequestException('Invalid or oversized backup payload');
    }

    const looksLikeZip = dto.format === 'zip' || (rawBuffer[0] === 0x50 && rawBuffer[1] === 0x4b);
    let jsonText: string;

    if (looksLikeZip) {
      let zip: JSZip;
      try {
        zip = await JSZip.loadAsync(rawBuffer);
      } catch {
        throw new BadRequestException('Corrupt ZIP backup archive');
      }

      const entryNames = Object.keys(zip.files);
      if (entryNames.length > 20) {
        throw new BadRequestException('Backup ZIP archive contains too many entries');
      }
      for (const name of entryNames) {
        if (
          name.includes('..') ||
          name.startsWith('/') ||
          name.includes('\\') ||
          /^[a-zA-Z]:/.test(name) ||
          name.includes('\0')
        ) {
          throw new BadRequestException('Unsafe path detected inside backup ZIP archive');
        }
      }

      const backupEntry = zip.file('jobtrack-backup.json');
      if (!backupEntry) {
        throw new BadRequestException('Missing jobtrack-backup.json inside ZIP archive');
      }

      jsonText = await readZipEntryBounded(backupEntry, MAX_BACKUP_JSON_BYTES);
    } else {
      jsonText = rawBuffer.toString('utf8');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      throw new BadRequestException('Backup JSON could not be parsed');
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new BadRequestException('Unsupported or invalid JobTrack backup schema/version');
    }
    const obj = parsed as Record<string, unknown>;
    if (
      obj.format !== 'jobtrack-backup' ||
      obj.version !== '1.0' ||
      !Array.isArray(obj.companies) ||
      !Array.isArray(obj.applications) ||
      (obj.tags !== undefined && !Array.isArray(obj.tags)) ||
      (obj.jobSources !== undefined && !Array.isArray(obj.jobSources)) ||
      (obj.customStatuses !== undefined && !Array.isArray(obj.customStatuses))
    ) {
      throw new BadRequestException('Unsupported or invalid JobTrack backup schema/version');
    }
    if (obj.applications.length > 10_000 || obj.companies.length > 10_000) {
      throw new BadRequestException('Backup exceeds maximum supported record count (10,000)');
    }

    for (const c of obj.companies) {
      if (
        typeof c !== 'object' ||
        c === null ||
        typeof (c as Record<string, unknown>).id !== 'string' ||
        typeof (c as Record<string, unknown>).name !== 'string'
      ) {
        throw new BadRequestException('Malformed company entry in backup');
      }
    }

    const workModes = new Set<string>(Object.values(WorkMode));
    const empTypes = new Set<string>(Object.values(EmploymentType));
    const priorities = new Set<string>(Object.values(Priority));
    const ivTypes = new Set<string>(Object.values(InterviewType));
    const ivOutcomes = new Set<string>(Object.values(InterviewOutcome));
    const remTypes = new Set<string>(Object.values(ReminderType));
    const remStatuses = new Set<string>(Object.values(ReminderStatus));

    for (const app of obj.applications) {
      if (typeof app !== 'object' || app === null) {
        throw new BadRequestException('Malformed application entry in backup');
      }
      const a = app as Record<string, unknown>;
      if (
        typeof a.id !== 'string' ||
        typeof a.companyId !== 'string' ||
        typeof a.jobTitle !== 'string' ||
        !a.jobTitle.trim() ||
        typeof a.statusChangedAt !== 'string' ||
        Number.isNaN(new Date(a.statusChangedAt).getTime())
      ) {
        throw new BadRequestException('Backup application entry is missing required fields');
      }
      if (a.workMode != null && !workModes.has(String(a.workMode))) {
        throw new BadRequestException('Invalid workMode value in backup');
      }
      if (a.employmentType != null && !empTypes.has(String(a.employmentType))) {
        throw new BadRequestException('Invalid employmentType value in backup');
      }
      if (a.priority != null && !priorities.has(String(a.priority))) {
        throw new BadRequestException('Invalid priority value in backup');
      }
      if (a.interviews !== undefined && !Array.isArray(a.interviews)) {
        throw new BadRequestException('Malformed interviews array in backup');
      }
      for (const iv of (a.interviews as unknown[]) ?? []) {
        if (typeof iv !== 'object' || iv === null) {
          throw new BadRequestException('Malformed interview item in backup');
        }
        const i = iv as Record<string, unknown>;
        if (
          typeof i.roundName !== 'string' ||
          typeof i.scheduledAt !== 'string' ||
          Number.isNaN(new Date(i.scheduledAt).getTime()) ||
          !ivTypes.has(String(i.interviewType)) ||
          !ivOutcomes.has(String(i.outcome))
        ) {
          throw new BadRequestException('Invalid interview entry in backup');
        }
      }
      if (a.reminders !== undefined && !Array.isArray(a.reminders)) {
        throw new BadRequestException('Malformed reminders array in backup');
      }
      for (const rem of (a.reminders as unknown[]) ?? []) {
        if (typeof rem !== 'object' || rem === null) {
          throw new BadRequestException('Malformed reminder item in backup');
        }
        const r = rem as Record<string, unknown>;
        if (
          typeof r.title !== 'string' ||
          typeof r.dueAt !== 'string' ||
          Number.isNaN(new Date(r.dueAt).getTime()) ||
          !remTypes.has(String(r.type)) ||
          !remStatuses.has(String(r.status))
        ) {
          throw new BadRequestException('Invalid reminder entry in backup');
        }
      }
    }

    return parsed as JobTrackBackupDocument;
  }

  async restoreBackup(userId: string, dto: RestoreBackupDto): Promise<RestoreBackupResponse> {
    if (dto.mode === 'commit' && dto.confirm !== true) {
      throw new BadRequestException('Explicit confirm=true is required to execute backup restore');
    }

    const doc = await this.decodeAndValidateBackup(dto);

    const [existingCompanies, existingTags, existingApps, statuses] = await Promise.all([
      this.prisma.company.findMany({ where: { userId }, select: { id: true, name: true } }),
      this.prisma.tag.findMany({ where: { userId }, select: { id: true, name: true } }),
      this.prisma.application.findMany({
        where: { userId },
        select: {
          id: true,
          jobTitle: true,
          canonicalJobUrl: true,
          company: { select: { name: true } },
        },
      }),
      this.prisma.applicationStatus.findMany({
        where: { OR: [{ userId: null, isSystem: true }, { userId }] },
      }),
    ]);

    const existingCompanyMap = new Map(existingCompanies.map((c) => [normalizeText(c.name), c.id]));
    const existingTagMap = new Map(existingTags.map((t) => [normalizeText(t.name), t.id]));
    const existingAppIds = new Set(existingApps.map((a) => a.id));
    const existingUrls = new Set(existingApps.map((a) => a.canonicalJobUrl).filter(Boolean));
    const existingPairs = new Set(
      existingApps.map((a) => `${normalizeText(a.company.name)}::${normalizeText(a.jobTitle)}`),
    );

    const backupCompanyById = new Map(doc.companies.map((c) => [c.id, c]));
    let createdCompanies = 0;
    let createdTags = 0;
    let createdApplications = 0;
    let skippedDuplicateApplications = 0;
    let createdInterviews = 0;
    let createdReminders = 0;

    const plannedCompanyKeys = new Set(existingCompanyMap.keys());
    for (const c of doc.companies) {
      const key = normalizeText(c.name);
      if (key && !plannedCompanyKeys.has(key)) {
        plannedCompanyKeys.add(key);
        createdCompanies += 1;
      }
    }

    const plannedTagKeys = new Set(existingTagMap.keys());
    for (const t of doc.tags ?? []) {
      const key = normalizeText(t.name);
      if (key && !plannedTagKeys.has(key)) {
        plannedTagKeys.add(key);
        createdTags += 1;
      }
    }

    const nonDuplicateApps = doc.applications.filter((app) => {
      const co = backupCompanyById.get(app.companyId);
      const coKey = co ? normalizeText(co.name) : '';
      const pair = `${coKey}::${normalizeText(app.jobTitle)}`;
      const canonical = canonicalizeJobUrl(app.canonicalJobUrl ?? app.jobUrl);
      const isDup =
        existingAppIds.has(app.id) ||
        (canonical !== null && existingUrls.has(canonical)) ||
        (coKey.length > 0 && existingPairs.has(pair));
      if (isDup) {
        skippedDuplicateApplications += 1;
        return false;
      }
      createdApplications += 1;
      createdInterviews += app.interviews?.length ?? 0;
      createdReminders += app.reminders?.length ?? 0;
      return true;
    });

    const totalInterviewsInBackup = doc.applications.reduce(
      (sum, a) => sum + (a.interviews?.length ?? 0),
      0,
    );
    const totalRemindersInBackup = doc.applications.reduce(
      (sum, a) => sum + (a.reminders?.length ?? 0),
      0,
    );

    if (dto.mode === 'preview') {
      return {
        mode: 'preview',
        jobId: null,
        version: doc.version,
        exportedAt: doc.exportedAt,
        summary: {
          companiesInBackup: doc.companies.length,
          applicationsInBackup: doc.applications.length,
          interviewsInBackup: totalInterviewsInBackup,
          remindersInBackup: totalRemindersInBackup,
          tagsInBackup: doc.tags?.length ?? 0,
          createdCompanies,
          createdApplications,
          skippedDuplicateApplications,
          createdInterviews,
          createdReminders,
          createdTags,
        },
      };
    }

    const fallbackStatus = statuses.find((s) => s.slug === 'applied') ?? statuses[0];
    if (!fallbackStatus) {
      throw new BadRequestException('No active statuses available for restore');
    }

    const pendingRestoredReminders: Array<{ id: string; dueAt: Date }> = [];

    await this.prisma.$transaction(
      async (tx) => {
        const statusBySlug = new Map(statuses.map((s) => [s.slug, s.id]));
        for (const cs of doc.customStatuses ?? []) {
          if (!statusBySlug.has(cs.slug)) {
            const createdStatus = await tx.applicationStatus.create({
              data: {
                userId,
                name: cs.name,
                slug: cs.slug,
                category: (cs.category as StatusCategory) ?? StatusCategory.IN_PROGRESS,
                color: cs.color || '#64748b',
                sortOrder: cs.sortOrder ?? 99,
                isSystem: false,
                isTerminal: Boolean(cs.isTerminal),
                isActive: cs.isActive ?? true,
              },
              select: { id: true, slug: true },
            });
            statusBySlug.set(createdStatus.slug, createdStatus.id);
          }
        }

        const companyIdMap = new Map<string, string>();
        for (const c of doc.companies) {
          const key = normalizeText(c.name);
          const existingId = existingCompanyMap.get(key);
          if (existingId) {
            companyIdMap.set(c.id, existingId);
          } else if (key) {
            const createdCo = await tx.company.create({
              data: {
                userId,
                name: c.name,
                website: sanitizeHttpUrl(c.website),
                logoUrl: sanitizeHttpUrl(c.logoUrl),
                location: c.location,
              },
              select: { id: true },
            });
            existingCompanyMap.set(key, createdCo.id);
            companyIdMap.set(c.id, createdCo.id);
          }
        }

        const sourceIdMap = new Map<string, string>();
        for (const src of doc.jobSources ?? []) {
          const existingSrc = await tx.jobSource.findFirst({
            where: { userId, name: { equals: src.name, mode: 'insensitive' } },
            select: { id: true },
          });
          if (existingSrc) {
            sourceIdMap.set(src.id, existingSrc.id);
          } else {
            const createdSrc = await tx.jobSource.create({
              data: { userId, name: src.name, isDefault: false },
              select: { id: true },
            });
            sourceIdMap.set(src.id, createdSrc.id);
          }
        }

        const tagIdMap = new Map<string, string>();
        for (const t of doc.tags ?? []) {
          const key = normalizeText(t.name);
          const existingTagId = existingTagMap.get(key);
          if (existingTagId) {
            tagIdMap.set(t.id, existingTagId);
          } else if (key) {
            const createdTag = await tx.tag.create({
              data: { userId, name: t.name, color: t.color || '#64748b' },
              select: { id: true },
            });
            existingTagMap.set(key, createdTag.id);
            tagIdMap.set(t.id, createdTag.id);
          }
        }

        if (doc.userPreferences) {
          const existingPref = await tx.userPreference.findUnique({ where: { userId } });
          if (!existingPref) {
            await tx.userPreference.create({
              data: {
                userId,
                defaultReminderDays: doc.userPreferences.defaultReminderDays,
                notificationPreferences: doc.userPreferences
                  .notificationPreferences as Prisma.InputJsonValue,
                dashboardPreferences: doc.userPreferences
                  .dashboardPreferences as Prisma.InputJsonValue,
                timezone: doc.userPreferences.timezone || DEFAULT_TIMEZONE,
              },
            });
          }
        }

        for (const app of nonDuplicateApps) {
          const mappedCompanyId = companyIdMap.get(app.companyId);
          if (!mappedCompanyId) continue;

          const currentStatusId = statusBySlug.get(app.currentStatusSlug) ?? fallbackStatus.id;
          const safeJobUrl = sanitizeHttpUrl(app.jobUrl);
          const createdApp = await tx.application.create({
            data: {
              userId,
              companyId: mappedCompanyId,
              jobTitle: app.jobTitle,
              jobUrl: safeJobUrl,
              canonicalJobUrl: canonicalizeJobUrl(
                safeJobUrl ?? sanitizeHttpUrl(app.canonicalJobUrl),
              ),
              location: app.location,
              workMode: (app.workMode as WorkMode | null) ?? null,
              employmentType: (app.employmentType as EmploymentType | null) ?? null,
              salaryMin: app.salaryMin,
              salaryMax: app.salaryMax,
              salaryCurrency: app.salaryCurrency,
              experienceLevel: app.experienceLevel,
              jobDescription: app.jobDescription,
              jobSourceId: app.jobSourceId ? (sourceIdMap.get(app.jobSourceId) ?? null) : null,
              currentStatusId,
              appliedAt: app.appliedAt ? new Date(app.appliedAt) : null,
              priority: (app.priority as Priority) ?? Priority.MEDIUM,
              notes: app.notes,
              statusChangedAt: new Date(app.statusChangedAt),
              archivedAt: app.archivedAt ? new Date(app.archivedAt) : null,
              deletedAt: app.deletedAt ? new Date(app.deletedAt) : null,
            },
            select: { id: true },
          });

          for (const tagId of app.tagIds ?? []) {
            const mappedTagId = tagIdMap.get(tagId);
            if (mappedTagId) {
              await tx.applicationTag.create({
                data: { applicationId: createdApp.id, tagId: mappedTagId },
              });
            }
          }

          if ((app.statusHistory ?? []).length > 0) {
            for (const hist of app.statusHistory) {
              await tx.applicationStatusHistory.create({
                data: {
                  applicationId: createdApp.id,
                  previousStatusId: hist.previousStatusSlug
                    ? (statusBySlug.get(hist.previousStatusSlug) ?? null)
                    : null,
                  newStatusId: statusBySlug.get(hist.newStatusSlug) ?? currentStatusId,
                  changedByUserId: userId,
                  notes: hist.notes,
                  changedAt: new Date(hist.changedAt),
                },
              });
            }
          } else {
            await tx.applicationStatusHistory.create({
              data: {
                applicationId: createdApp.id,
                previousStatusId: null,
                newStatusId: currentStatusId,
                changedByUserId: userId,
                notes: 'Restored from backup',
              },
            });
          }

          const interviewIdMap = new Map<string, string>();
          for (const iv of app.interviews ?? []) {
            const createdIv = await tx.interview.create({
              data: {
                applicationId: createdApp.id,
                roundName: iv.roundName,
                interviewType: iv.interviewType as InterviewType,
                scheduledAt: new Date(iv.scheduledAt),
                durationMinutes: iv.durationMinutes,
                timezone: iv.timezone || DEFAULT_TIMEZONE,
                meetingUrl: sanitizeHttpUrl(iv.meetingUrl),
                interviewerName: iv.interviewerName,
                interviewerDetails: iv.interviewerDetails,
                preparationNotes: iv.preparationNotes,
                questionsToPrepare: iv.questionsToPrepare,
                outcome: iv.outcome as InterviewOutcome,
                feedback: iv.feedback,
                followUpNotes: iv.followUpNotes,
              },
              select: { id: true },
            });
            interviewIdMap.set(iv.id, createdIv.id);
          }

          for (const rem of app.reminders ?? []) {
            const remStatus = rem.status as ReminderStatus;
            const dueAt = new Date(rem.dueAt);
            const createdRem = await tx.reminder.create({
              data: {
                userId,
                applicationId: createdApp.id,
                interviewId: rem.interviewId ? (interviewIdMap.get(rem.interviewId) ?? null) : null,
                type: rem.type as ReminderType,
                title: rem.title,
                message: rem.message,
                dueAt,
                status: remStatus,
                notifiedAt:
                  remStatus === ReminderStatus.PENDING || remStatus === ReminderStatus.SNOOZED
                    ? null
                    : new Date(),
                completedAt: rem.completedAt ? new Date(rem.completedAt) : null,
              },
              select: { id: true, dueAt: true, status: true },
            });

            if (
              createdRem.status === ReminderStatus.PENDING ||
              createdRem.status === ReminderStatus.SNOOZED
            ) {
              pendingRestoredReminders.push({ id: createdRem.id, dueAt: createdRem.dueAt });
            }
          }
        }
      },
      { timeout: 30_000 },
    );

    for (const rem of pendingRestoredReminders) {
      await this.remindersService.enqueueReminderJob(rem.id, rem.dueAt).catch((err: unknown) => {
        this.logger.warn(`Unable to schedule restored reminder ${rem.id}: ${String(err)}`);
      });
    }

    const job = await this.prisma.importExportJob.create({
      data: {
        userId,
        type: ImportExportType.FULL_RESTORE,
        status: ImportExportStatus.COMPLETED,
        resultSummary: {
          createdCompanies,
          createdApplications,
          skippedDuplicateApplications,
          createdInterviews,
          createdReminders,
          createdTags,
        },
        completedAt: new Date(),
      },
      select: { id: true },
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.BACKUP_RESTORED,
      entityType: 'ImportExportJob',
      entityId: job.id,
      metadata: {
        createdApplications,
        skippedDuplicateApplications,
      },
    });

    return {
      mode: 'commit',
      jobId: job.id,
      version: doc.version,
      exportedAt: doc.exportedAt,
      summary: {
        companiesInBackup: doc.companies.length,
        applicationsInBackup: doc.applications.length,
        interviewsInBackup: totalInterviewsInBackup,
        remindersInBackup: totalRemindersInBackup,
        tagsInBackup: doc.tags?.length ?? 0,
        createdCompanies,
        createdApplications,
        skippedDuplicateApplications,
        createdInterviews,
        createdReminders,
        createdTags,
      },
    };
  }

  async listJobs(userId: string, query: ListImportExportJobsDto = {}) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const [items, total] = await Promise.all([
      this.prisma.importExportJob.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.importExportJob.count({ where: { userId } }),
    ]);

    return {
      items: items.map((j) => ({
        id: j.id,
        type: j.type as unknown as ImportExportType,
        status: j.status as unknown as ImportExportStatus,
        resultSummary: (j.resultSummary as Record<string, unknown> | null) ?? null,
        errorSummary: (j.errorSummary as Record<string, unknown> | null) ?? null,
        createdAt: j.createdAt.toISOString(),
        completedAt: j.completedAt ? j.completedAt.toISOString() : null,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
}
