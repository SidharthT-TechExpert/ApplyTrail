import type { JobSourceSummary } from '@jobtrack/shared';
import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { CreateJobSourceDto } from './dto/job-sources.dto';
import { JobSourcesService } from './job-sources.service';

@ApiTags('job-sources')
@Controller('job-sources')
export class JobSourcesController {
  constructor(private readonly jobSourcesService: JobSourcesService) {}

  @Get()
  @ApiOperation({ summary: 'List job sources for current user' })
  list(@CurrentUser() user: AuthenticatedUser): Promise<JobSourceSummary[]> {
    return this.jobSourcesService.list(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a custom job source' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateJobSourceDto,
  ): Promise<JobSourceSummary> {
    return this.jobSourcesService.create(user.id, dto);
  }
}
