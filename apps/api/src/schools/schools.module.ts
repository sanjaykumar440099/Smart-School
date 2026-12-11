import { SubscriptionInvoicesController } from './subscription-invoices.controller.js';
import { PlatformLedgerController } from './platform-ledger.controller.js';
import { PlatformOperationsController, DeviceFixController } from './platform-operations.controller.js';
import { PlatformInsightsController } from './platform-insights.controller.js';
import { PlatformConsoleController } from './platform-console.controller.js';
import { PlatformConsoleService } from './platform-console.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolsController } from './schools.controller.js';
import { SchoolRegistrationService } from './school-registration.service.js';
import { SchoolAdminController } from './school-admin.controller.js';
import { SchoolBrandingService } from './school-branding.service.js';
import { SchoolAccessTokenGuard } from '../auth/school-access-token.guard.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { PlatformDashboardController } from './platform-dashboard.controller.js';

@Module({
  controllers: [SubscriptionInvoicesController, PlatformLedgerController, PlatformOperationsController, DeviceFixController, PlatformInsightsController, PlatformConsoleController, SchoolsController, SchoolAdminController, PlatformDashboardController],
  imports: [AuthModule],
  providers: [PlatformConsoleService, SchoolRegistrationService, SchoolBrandingService, SchoolAccessTokenGuard, SchoolPermissionsGuard],
})
export class SchoolsModule {}
