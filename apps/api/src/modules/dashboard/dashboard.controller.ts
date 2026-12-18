import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/interfaces/auth-context.interface';
import { AnalyticsFilterDto } from '../analytics/dto/analytics-filter.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get 12 summary cards, metrics, and follow-up attention list' })
  getOverview(@CurrentUser() user: AuthenticatedUser, @Query() query: AnalyticsFilterDto) {
    return this.dashboardService.getOverview(user.id, query);
  }

  @Get('trends')
  @ApiOperation({ summary: 'Get weekly and monthly application trends' })
  getTrends(@CurrentUser() user: AuthenticatedUser, @Query() query: AnalyticsFilterDto) {
    return this.dashboardService.getTrends(user.id, query);
  }

  @Get('funnel')
  @ApiOperation({ summary: 'Get submitted application conversion funnel' })
  getFunnel(@CurrentUser() user: AuthenticatedUser, @Query() query: AnalyticsFilterDto) {
    return this.dashboardService.getFunnel(user.id, query);
  }
}
