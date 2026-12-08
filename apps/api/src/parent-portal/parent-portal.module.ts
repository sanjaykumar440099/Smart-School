import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { ParentPortalController } from './parent-portal.controller.js';
import { ParentPortalService } from './parent-portal.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ParentPortalController],
  providers: [ParentPortalService, SchoolPermissionsGuard],
})
export class ParentPortalModule {}
