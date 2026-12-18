import { Injectable } from '@nestjs/common';
import { AnalyticsAggregationService } from '../analytics/analytics-aggregation.service';
import type { AnalyticsFilterDto } from '../analytics/dto/analytics-filter.dto';

@Injectable()
export class DashboardService {
  constructor(private readonly aggregationService: AnalyticsAggregationService) {}

  getOverview(userId: string, query: AnalyticsFilterDto) {
    return this.aggregationService.getDashboardOverview(userId, query);
  }

  getTrends(userId: string, query: AnalyticsFilterDto) {
    return this.aggregationService.getTrends(userId, query);
  }

  getFunnel(userId: string, query: AnalyticsFilterDto) {
    return this.aggregationService.getFunnel(userId, query);
  }
}
