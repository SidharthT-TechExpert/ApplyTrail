import type { ApplicationStatusSummary } from '@jobtrack/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { ApplicationStatusesService } from './application-statuses.service';
import {
  CreateApplicationStatusDto,
  UpdateApplicationStatusDto,
} from './dto/application-statuses.dto';

@ApiTags('application-statuses')
@Controller('application-statuses')
export class ApplicationStatusesController {
  constructor(private readonly statusesService: ApplicationStatusesService) {}

  @Get()
  @ApiOperation({ summary: 'List system default and user custom application statuses' })
  list(@CurrentUser() user: AuthenticatedUser): Promise<ApplicationStatusSummary[]> {
    return this.statusesService.list(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a custom application status' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateApplicationStatusDto,
  ): Promise<ApplicationStatusSummary> {
    return this.statusesService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a custom application status owned by current user' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationStatusDto,
  ): Promise<ApplicationStatusSummary> {
    return this.statusesService.update(user.id, id, dto);
  }
}
