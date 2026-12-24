import {LedgerController,CallbackController} from './ledger.controller.js'
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { FeesController } from './fees.controller.js';
import { FeesService } from './fees.service.js';

@Module({
  imports: [AuthModule],
  controllers: [FeesController,LedgerController,CallbackController],
  providers: [FeesService, SchoolPermissionsGuard],
})
export class FeesModule {}
