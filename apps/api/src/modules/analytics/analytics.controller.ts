import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { AnalyticsService } from './analytics.service';
import { AnalyticsFilterDto } from './dto/analytics-filter.dto';

@ApiTags('Analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get analytics overview with documented conversion rates' })
  getOverview(@CurrentUser() user: AuthenticatedUser, @Query() query: AnalyticsFilterDto) {
    return this.analyticsService.getOverview(user.id, query);
  }

  @Get('sources')
  @ApiOperation({ summary: 'Get job source performance breakdown' })
  getSources(@CurrentUser() user: AuthenticatedUser, @Query() query: AnalyticsFilterDto) {
    return this.analyticsService.getSources(user.id, query);
  }

  @Get('status-duration')
  @ApiOperation({ summary: 'Get average days spent in each application status' })
  getStatusDuration(@CurrentUser() user: AuthenticatedUser, @Query() query: AnalyticsFilterDto) {
    return this.analyticsService.getStatusDuration(user.id, query);
  }
}
