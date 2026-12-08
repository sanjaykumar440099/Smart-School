import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateLearningMaterialDto } from './dto/create-learning-material.dto.js';
import { CreateLearningTaskDto } from './dto/create-learning-task.dto.js';
import { RecordLearningSubmissionsDto } from './dto/record-learning-submissions.dto.js';
import { LearningService } from './learning.service.js';

@ApiTags('Homework and learning')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('learning')
@Controller('school/learning')
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @Get()
  @RequirePermissions('school:learning:read')
  @ApiOperation({ summary: 'Get assignments, learning materials and school academic setup' })
  overview(@Req() request: AuthenticatedSchoolRequest) {
    return this.learning.overview(request.schoolUser.schoolId);
  }

  @Post('tasks')
  @RequirePermissions('school:learning:manage')
  @ApiOperation({ summary: 'Create a homework task or assignment draft' })
  createTask(@Body() input: CreateLearningTaskDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.learning.createTask(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('tasks/:taskId/publish')
  @RequirePermissions('school:learning:manage')
  @ApiOperation({ summary: 'Publish a learning task to its section roster' })
  publishTask(@Param('taskId', new ParseUUIDPipe()) taskId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.learning.changeTaskStatus(request.schoolUser.schoolId, request.schoolUser.id, taskId, 'PUBLISHED');
  }

  @Post('tasks/:taskId/close')
  @RequirePermissions('school:learning:manage')
  @ApiOperation({ summary: 'Close a published learning task' })
  closeTask(@Param('taskId', new ParseUUIDPipe()) taskId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.learning.changeTaskStatus(request.schoolUser.schoolId, request.schoolUser.id, taskId, 'CLOSED');
  }

  @Get('tasks/:taskId/submissions')
  @RequirePermissions('school:learning:read')
  @ApiOperation({ summary: 'Get active students and their task submission status' })
  submissions(@Param('taskId', new ParseUUIDPipe()) taskId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.learning.submissionRoster(request.schoolUser.schoolId, taskId);
  }

  @Put('tasks/:taskId/submissions')
  @RequirePermissions('school:learning:manage')
  @ApiOperation({ summary: 'Track submissions and save teacher scores or feedback' })
  recordSubmissions(@Param('taskId', new ParseUUIDPipe()) taskId: string, @Body() input: RecordLearningSubmissionsDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.learning.recordSubmissions(request.schoolUser.schoolId, request.schoolUser.id, taskId, input);
  }

  @Post('materials')
  @RequirePermissions('school:learning:manage')
  @ApiOperation({ summary: 'Add an HTTPS learning resource for a class section' })
  createMaterial(@Body() input: CreateLearningMaterialDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.learning.createMaterial(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('materials/:materialId/archive')
  @RequirePermissions('school:learning:manage')
  @ApiOperation({ summary: 'Archive a learning resource' })
  archiveMaterial(@Param('materialId', new ParseUUIDPipe()) materialId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.learning.archiveMaterial(request.schoolUser.schoolId, request.schoolUser.id, materialId);
  }
}
