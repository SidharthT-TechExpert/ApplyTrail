import { Module } from '@nestjs/common';
import { ApplicationStatusesModule } from '../application-statuses/application-statuses.module';
import { CompaniesModule } from '../companies/companies.module';
import { JobSourcesModule } from '../job-sources/job-sources.module';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';
import { UrlExtractorService } from './url-extractor.service';

@Module({
  imports: [CompaniesModule, JobSourcesModule, ApplicationStatusesModule],
  controllers: [ApplicationsController],
  providers: [ApplicationsService, UrlExtractorService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
