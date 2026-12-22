import {TrackingService} from './tracking.service.js';
import {OperationsController} from './operations.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { TransportController } from './transport.controller.js';
import { TransportService } from './transport.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TransportController, OperationsController],
  providers: [TrackingService,TransportService, SchoolPermissionsGuard],
})
export class TransportModule {}
