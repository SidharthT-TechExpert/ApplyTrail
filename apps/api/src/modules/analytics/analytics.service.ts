import { Injectable } from '@nestjs/common';
import { AnalyticsAggregationService } from './analytics-aggregation.service';
import type { AnalyticsFilterDto } from './dto/analytics-filter.dto';

@Injectable()
export class AnalyticsService {
  constructor(private readonly aggregationService: AnalyticsAggregationService) {}

  getOverview(userId: string, query: AnalyticsFilterDto) {
    return this.aggregationService.getAnalyticsOverview(userId, query);
  }

  getSources(userId: string, query: AnalyticsFilterDto) {
    return this.aggregationService.getSourcePerformance(userId, query);
  }

  getStatusDuration(userId: string, query: AnalyticsFilterDto) {
    return this.aggregationService.getStatusDuration(userId, query);
  }
}
