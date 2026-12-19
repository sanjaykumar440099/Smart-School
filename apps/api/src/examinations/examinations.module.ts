import { ResultsController } from '../results/results.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { ExaminationsController } from './examinations.controller.js';
import { ExaminationsService } from './examinations.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ExaminationsController,ResultsController],
  providers: [ExaminationsService, SchoolPermissionsGuard],
  exports: [ExaminationsService],
})
export class ExaminationsModule {}
