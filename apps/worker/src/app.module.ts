import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailModule } from '@nestjs/mail';
import { resolve } from 'node:path';
import { DatabaseModule } from './database/database.module.js';
import { DatabaseProvisionerService } from './provisioning/database-provisioner.service.js';
import { ProvisioningPollerService } from './provisioning/provisioning-poller.service.js';
import { ScheduledReportPollerService } from './reports/scheduled-report-poller.service.js';
import { createReportMailTransport } from './reports/mail-transport.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    DatabaseModule,
    MailModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const environment: NodeJS.ProcessEnv = {
          NODE_ENV: config.get<string>('NODE_ENV'),
          MAIL_TRANSPORT: config.get<string>('MAIL_TRANSPORT'),
          MAIL_DIRECTORY: config.get<string>('MAIL_DIRECTORY'),
          MAIL_FROM: config.get<string>('MAIL_FROM'),
          SMTP_URL: config.get<string>('SMTP_URL'),
          RESEND_API_KEY: config.get<string>('RESEND_API_KEY'),
        };
        return {
          transport: createReportMailTransport(environment, resolve(import.meta.dirname, '../../..')),
          from: environment.MAIL_FROM ?? 'Smart School Reports <reports@example.test>',
          retry: false,
        };
      },
    }),
  ],
  providers: [DatabaseProvisionerService, ProvisioningPollerService, ScheduledReportPollerService],
})
export class AppModule {}
