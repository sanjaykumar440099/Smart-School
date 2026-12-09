import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { TransportController } from './transport.controller.js';
import { TransportService } from './transport.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TransportController],
  providers: [TransportService, SchoolPermissionsGuard],
})
export class TransportModule {}
