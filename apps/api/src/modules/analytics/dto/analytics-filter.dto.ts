import { type DashboardDatePreset, WorkMode } from '@jobtrack/shared';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

const DATE_PRESETS: DashboardDatePreset[] = [
  'today',
  '7d',
  '30d',
  '90d',
  'this_month',
  'previous_month',
  'custom',
  'all',
];

export class AnalyticsFilterDto {
  @ApiPropertyOptional({ enum: DATE_PRESETS, default: 'all' })
  @IsOptional()
  @IsIn(DATE_PRESETS)
  preset?: DashboardDatePreset;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  statusId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  jobSourceId?: string;

  @ApiPropertyOptional({ enum: WorkMode })
  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(120)
  location?: string;
}
