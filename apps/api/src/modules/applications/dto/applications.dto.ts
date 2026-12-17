import { EmploymentType, Priority, StatusCategory, WorkMode } from '@jobtrack/shared';
import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ExtractJobUrlDto {
  @ApiProperty({ example: 'https://careers.example.com/jobs/123' })
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2000)
  url!: string;
}

export class CheckDuplicatesDto {
  @ApiProperty({ example: 'Acme Corp' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  companyName!: string;

  @ApiProperty({ example: 'Backend Engineer' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  jobTitle!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  jobUrl?: string;
}

export class CreateApplicationDto {
  @ApiProperty({ example: 'Acme Corp' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  companyName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  companyWebsite?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  companyLocation?: string;

  @ApiProperty({ example: 'Senior Software Engineer' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  jobTitle!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2000)
  jobUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  location?: string;

  @ApiPropertyOptional({ enum: WorkMode })
  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @ApiPropertyOptional({ enum: EmploymentType })
  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  salaryMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  salaryMax?: number;

  @ApiPropertyOptional({ example: 'INR' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  salaryCurrency?: string;

  @ApiPropertyOptional({ example: 'Senior' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  experienceLevel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(25000)
  jobDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  jobSourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  jobSourceName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  currentStatusId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  appliedAt?: string;

  @ApiPropertyOptional({ enum: Priority })
  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(25000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  followUpAt?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  tagIds?: string[];
}

export class UpdateApplicationDto extends PartialType(
  OmitType(CreateApplicationDto, ['currentStatusId', 'followUpAt', 'jobSourceName'] as const),
) {}

export class UpdateApplicationStatusDto {
  @ApiProperty()
  @IsUUID()
  statusId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  appliedAt?: string;
}

export class ListApplicationsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsUUID()
  statusId?: string;

  @IsOptional()
  @IsEnum(StatusCategory)
  statusCategory?: StatusCategory;

  @IsOptional()
  @IsUUID()
  jobSourceId?: string;

  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsUUID()
  tagId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  salaryMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  salaryMax?: number;

  @IsOptional()
  @IsDateString()
  appliedFrom?: string;

  @IsOptional()
  @IsDateString()
  appliedTo?: string;

  @IsOptional()
  @IsDateString()
  updatedFrom?: string;

  @IsOptional()
  @IsDateString()
  updatedTo?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  followUpDue?: boolean;

  @IsOptional()
  @IsIn(['active', 'archived', 'trashed', 'all'])
  archiveState?: 'active' | 'archived' | 'trashed' | 'all';

  @IsOptional()
  @IsIn(['appliedAt', 'statusChangedAt', 'updatedAt', 'createdAt', 'jobTitle', 'priority'])
  sortBy?: 'appliedAt' | 'statusChangedAt' | 'updatedAt' | 'createdAt' | 'jobTitle' | 'priority';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SavedViewFiltersDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  statusId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  statusCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  jobSourceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  workMode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  employmentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  tagId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  archiveState?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  sortBy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  sortOrder?: string;
}

export class CreateSavedViewDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @ValidateNested()
  @Type(() => SavedViewFiltersDto)
  @IsObject()
  filters!: SavedViewFiltersDto;
}
