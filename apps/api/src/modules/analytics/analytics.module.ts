import { Module } from '@nestjs/common';
import { AnalyticsAggregationService } from './analytics-aggregation.service';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsAggregationService, AnalyticsService],
  exports: [AnalyticsAggregationService, AnalyticsService],
})
export class AnalyticsModule {}
