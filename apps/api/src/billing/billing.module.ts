import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { BillingService } from './billing.service.js';
import { PlatformBillingController } from './platform-billing.controller.js';
import { SchoolBillingController } from './school-billing.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [PlatformBillingController, SchoolBillingController],
  providers: [BillingService, SchoolPermissionsGuard],
})
export class BillingModule {}
