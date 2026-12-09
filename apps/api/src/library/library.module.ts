import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { LibraryController } from './library.controller.js';
import { LibraryService } from './library.service.js';

@Module({
  imports: [AuthModule],
  controllers: [LibraryController],
  providers: [LibraryService, SchoolPermissionsGuard],
})
export class LibraryModule {}
