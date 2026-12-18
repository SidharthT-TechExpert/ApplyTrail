import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import {
  CreateBackupDto,
  CsvExportDto,
  CsvImportDto,
  ListImportExportJobsDto,
  RestoreBackupDto,
} from './dto/import-export.dto';
import { ImportExportService } from './import-export.service';

@ApiTags('Import / Export & Backup')
@Controller('import-export')
export class ImportExportController {
  constructor(private readonly importExportService: ImportExportService) {}

  @Post('csv/import')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview or commit CSV job applications import' })
  importCsv(@CurrentUser() user: AuthenticatedUser, @Body() dto: CsvImportDto) {
    return this.importExportService.importCsv(user.id, dto);
  }

  @Post('csv/export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Export tracked applications as CSV (formula-injection safe)' })
  exportCsv(@CurrentUser() user: AuthenticatedUser, @Body() dto: CsvExportDto) {
    return this.importExportService.exportCsv(user.id, dto);
  }

  @Post('backup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create full versioned JSON/ZIP backup excluding secrets' })
  createBackup(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBackupDto) {
    return this.importExportService.createBackup(user.id, dto);
  }

  @Post('restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview or execute confirmed transactional backup restore' })
  restoreBackup(@CurrentUser() user: AuthenticatedUser, @Body() dto: RestoreBackupDto) {
    return this.importExportService.restoreBackup(user.id, dto);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List user import/export/backup job history' })
  listJobs(@CurrentUser() user: AuthenticatedUser, @Query() query: ListImportExportJobsDto) {
    return this.importExportService.listJobs(user.id, query);
  }
}
