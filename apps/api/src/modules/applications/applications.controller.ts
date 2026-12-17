import type {
  ApplicationDetail,
  ApplicationDuplicateMatch,
  ApplicationListItem,
  ExtractJobUrlResponse,
  PaginatedResponse,
  SavedApplicationView,
} from '@jobtrack/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { ApplicationsService } from './applications.service';
import {
  CheckDuplicatesDto,
  CreateApplicationDto,
  CreateSavedViewDto,
  ExtractJobUrlDto,
  ListApplicationsQueryDto,
  UpdateApplicationDto,
  UpdateApplicationStatusDto,
} from './dto/applications.dto';

@ApiTags('applications')
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Get()
  @ApiOperation({ summary: 'List applications with search, filters, sorting, and pagination' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListApplicationsQueryDto,
  ): Promise<PaginatedResponse<ApplicationListItem>> {
    return this.applicationsService.list(user.id, query);
  }

  @Get('saved-views')
  @ApiOperation({ summary: 'List reusable saved filter views' })
  listSavedViews(@CurrentUser() user: AuthenticatedUser): Promise<SavedApplicationView[]> {
    return this.applicationsService.listSavedViews(user.id);
  }

  @Post('saved-views')
  @ApiOperation({ summary: 'Save a filter view preset' })
  saveView(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSavedViewDto,
  ): Promise<SavedApplicationView[]> {
    return this.applicationsService.saveView(user.id, dto);
  }

  @Delete('saved-views/:viewId')
  @ApiOperation({ summary: 'Delete a saved filter view preset' })
  deleteSavedView(
    @CurrentUser() user: AuthenticatedUser,
    @Param('viewId', ParseUUIDPipe) viewId: string,
  ): Promise<SavedApplicationView[]> {
    return this.applicationsService.deleteSavedView(user.id, viewId);
  }

  @Post('extract')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Extract public job URL metadata into an editable draft' })
  extract(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ExtractJobUrlDto,
  ): Promise<ExtractJobUrlResponse> {
    return this.applicationsService.extractUrl(user.id, dto.url);
  }

  @Post('duplicates')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check potential duplicate applications before saving' })
  checkDuplicates(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CheckDuplicatesDto,
  ): Promise<ApplicationDuplicateMatch[]> {
    return this.applicationsService.checkDuplicates(user.id, dto);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new job application and initial status history event' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateApplicationDto,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.create(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get application detail with status timeline' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.getById(user.id, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update application fields without modifying statusChangedAt' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationDto,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.update(user.id, id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Transition application status atomically and append permanent history',
  })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationStatusDto,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.updateStatus(user.id, id, dto);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive an application' })
  archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.archive(user.id, id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restore an archived or trashed application' })
  restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.restore(user.id, id);
  }

  @Post(':id/trash')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Move an application to trash (soft delete)' })
  trash(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApplicationDetail> {
    return this.applicationsService.trash(user.id, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Permanently delete an application' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ success: boolean }> {
    return this.applicationsService.remove(user.id, id);
  }
}
