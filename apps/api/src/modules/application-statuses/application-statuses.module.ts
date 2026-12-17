import { Module } from '@nestjs/common';
import { ApplicationStatusesController } from './application-statuses.controller';
import { ApplicationStatusesService } from './application-statuses.service';

@Module({
  controllers: [ApplicationStatusesController],
  providers: [ApplicationStatusesService],
  exports: [ApplicationStatusesService],
})
export class ApplicationStatusesModule {}
