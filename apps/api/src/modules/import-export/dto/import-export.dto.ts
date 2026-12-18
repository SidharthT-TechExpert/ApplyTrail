import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  type ValidationArguments,
} from 'class-validator';

const ALLOWED_MAPPING_FIELDS = new Set<string>([
  'companyName',
  'jobTitle',
  'jobUrl',
  'companyWebsite',
  'companyLocation',
  'location',
  'workMode',
  'employmentType',
  'salaryMin',
  'salaryMax',
  'salaryCurrency',
  'experienceLevel',
  'jobDescription',
  'jobSourceName',
  'statusName',
  'appliedAt',
  'priority',
  'notes',
]);

function IsValidCsvMapping() {
  return ValidateBy({
    name: 'isValidCsvMapping',
    validator: {
      validate(value: unknown): boolean {
        if (typeof value !== 'object' || value === null || Array.isArray(value)) {
          return false;
        }
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
          if (!ALLOWED_MAPPING_FIELDS.has(k)) {
            return false;
          }
          if (v !== undefined && typeof v !== 'string') {
            return false;
          }
        }
        return true;
      },
      defaultMessage(args: ValidationArguments): string {
        return `${args.property} must map valid JobTrack fields to CSV string header names`;
      },
    },
  });
}

export class CsvImportDto {
  @ApiProperty({ description: 'Raw UTF-8 CSV content (<= 2 MB)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2_000_000)
  csvText!: string;

  @ApiProperty({ enum: ['preview', 'commit'], default: 'preview' })
  @IsIn(['preview', 'commit'])
  mode!: 'preview' | 'commit';

  @ApiPropertyOptional({ description: 'Map from JobTrack field key to CSV column header' })
  @IsOptional()
  @IsObject()
  @IsValidCsvMapping()
  mapping?: Record<string, string>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  skipDuplicates?: boolean;
}

export class CsvExportDto {
  @ApiPropertyOptional({ enum: ['all', 'filtered', 'selected'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'filtered', 'selected'])
  scope?: 'all' | 'filtered' | 'selected';

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  applicationIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  statusId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  jobSourceId?: string;

  @ApiPropertyOptional({ enum: ['active', 'archived', 'trashed', 'all'] })
  @IsOptional()
  @IsIn(['active', 'archived', 'trashed', 'all'])
  archiveState?: 'active' | 'archived' | 'trashed' | 'all';
}

export class CreateBackupDto {
  @ApiPropertyOptional({ enum: ['json', 'zip'], default: 'zip' })
  @IsOptional()
  @IsIn(['json', 'zip'])
  format?: 'json' | 'zip';
}

export class RestoreBackupDto {
  @ApiPropertyOptional({ enum: ['json', 'zip'], default: 'zip' })
  @IsOptional()
  @IsIn(['json', 'zip'])
  format?: 'json' | 'zip';

  @ApiProperty({ description: 'Base64 encoded backup JSON or ZIP content' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2_800_000)
  contentBase64!: string;

  @ApiProperty({ enum: ['preview', 'commit'], default: 'preview' })
  @IsIn(['preview', 'commit'])
  mode!: 'preview' | 'commit';

  @ApiPropertyOptional({ description: 'Must be true to execute transactional restore' })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;
}

export class ListImportExportJobsDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
