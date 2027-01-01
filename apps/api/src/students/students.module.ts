import {AcademicCatalogService} from './academic-catalog.service.js';
import { StudentDocumentsController } from './student-documents.controller.js';
import { StudentDocumentsService } from './student-documents.service.js';
import { AdmissionsService } from './admissions.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';

@Module({
  imports: [AuthModule],
  controllers: [StudentsController, StudentDocumentsController],
  providers: [AcademicCatalogService, AdmissionsService, StudentsService, StudentDocumentsService, SchoolPermissionsGuard],
})
export class StudentsModule {}
