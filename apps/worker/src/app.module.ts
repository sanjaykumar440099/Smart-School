import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module.js';
import { DatabaseProvisionerService } from './provisioning/database-provisioner.service.js';
import { ProvisioningPollerService } from './provisioning/provisioning-poller.service.js';
import { ScheduledReportPollerService } from './reports/scheduled-report-poller.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    DatabaseModule,
  ],
  providers: [DatabaseProvisionerService, ProvisioningPollerService, ScheduledReportPollerService],
})
export class AppModule {}
