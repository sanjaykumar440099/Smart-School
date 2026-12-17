import { ScheduleService } from '../timetable/schedule.service.js';
import { ScheduleController, TeacherScheduleController } from '../timetable/schedule.controller.js';
import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { ExaminationsModule } from '../examinations/examinations.module.js';
import { LearningModule } from '../learning/learning.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { TeacherPortalController } from './teacher-portal.controller.js';
import { TeacherPortalService } from './teacher-portal.service.js';

@Module({
  imports: [AuthModule, AttendanceModule, LearningModule, ExaminationsModule],
  controllers: [ScheduleController, TeacherScheduleController, TeacherPortalController],
  providers: [ScheduleService, TeacherPortalService, SchoolPermissionsGuard],
})
export class TeacherPortalModule {}
