import {NavigationService,NavigationController,SidebarController} from './navigation/navigation.controller.js';
import {BuilderController} from './website/builder.controller.js';
import { WebsiteController,PublicWebsiteController } from './website/website.controller.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { TenantDatabaseModule } from './database/tenant-database.module.js';
import { PublicModule } from './public/public.module.js';
import { HealthController } from './health/health.controller.js';
import { SchoolsModule } from './schools/schools.module.js';
import { AssetsModule } from './assets/assets.module.js';
import { StudentsModule } from './students/students.module.js';
import { StaffModule } from './staff/staff.module.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { BillingModule } from './billing/billing.module.js';
import { FeesModule } from './fees/fees.module.js';
import { ExaminationsModule } from './examinations/examinations.module.js';
import { LearningModule } from './learning/learning.module.js';
import { ParentPortalModule } from './parent-portal/parent-portal.module.js';
import { CommunicationsModule } from './communications/communications.module.js';
import { TransportModule } from './transport/transport.module.js';
import { LibraryModule } from './library/library.module.js';
import { InventoryModule } from './inventory/inventory.module.js';
import { SchoolAnalyticsModule } from './analytics/analytics.module.js';
import { TeacherPortalModule } from './teacher-portal/teacher-portal.module.js';

@Module({
  controllers: [NavigationController,SidebarController,BuilderController,HealthController,WebsiteController,PublicWebsiteController],
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      cache: true,
      validate: (environment) => {
        const accessSecret = environment.JWT_ACCESS_SECRET;
        if (!accessSecret || Buffer.byteLength(accessSecret, 'utf8') < 32) {
          throw new Error('JWT_ACCESS_SECRET must contain at least 32 UTF-8 bytes.');
        }
        if (!environment.PLATFORM_DATABASE_URL) {
          throw new Error('PLATFORM_DATABASE_URL is required.');
        }
        return environment;
      },
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    AssetsModule,
    TenantDatabaseModule,
    AuthModule,
    PublicModule,
    SchoolsModule,
    StudentsModule,
    StaffModule,
    AttendanceModule,
    BillingModule,
    FeesModule,
    ExaminationsModule,
    LearningModule,
    ParentPortalModule,
    CommunicationsModule,
    TransportModule,
    LibraryModule,
    InventoryModule,
    SchoolAnalyticsModule,
    TeacherPortalModule,
  ],
  providers: [NavigationService,{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
