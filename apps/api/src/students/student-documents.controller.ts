import { Body, Controller, ForbiddenException, Get, Header, Param, ParseUUIDPipe, Post, Req, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { StudentDocumentsService, documentLimit, type DocumentUpload } from './student-documents.service.js';

@ApiTags('Student documents')
@ApiBearerAuth()
@Controller('school/students/:studentId/documents')
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('admissions')
@RequirePermissions('school:students:manage')
export class StudentDocumentsController {
  constructor(private readonly documents: StudentDocumentsService) {}

  private admin(request: AuthenticatedSchoolRequest) {
    if (request.schoolUser.role !== 'SCHOOL_ADMIN') throw new ForbiddenException();
    return request.schoolUser;
  }

  @Header('Cache-Control', 'private, no-store')
  @Get()
  list(@Req() request: AuthenticatedSchoolRequest, @Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.documents.list(this.admin(request).schoolId, studentId);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' }, filename: { type: 'string' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: documentLimit, files: 1, fields: 1, fieldSize: 1024 } }))
  upload(@Req() request: AuthenticatedSchoolRequest, @Param('studentId', ParseUUIDPipe) studentId: string,
    @UploadedFile() file: DocumentUpload | undefined, @Body('filename') filename?: string) {
    const actor = this.admin(request);
    return this.documents.upload(actor.schoolId, studentId, actor.id, file, filename);
  }

  @Header('Cache-Control', 'private, no-store')
  @Get(':id')
  async download(@Req() request: AuthenticatedSchoolRequest, @Param('studentId', ParseUUIDPipe) studentId: string,
    @Param('id', ParseUUIDPipe) id: string) {
    const doc = await this.documents.download(this.admin(request).schoolId, studentId, id);
    return new StreamableFile(Buffer.from(doc.data), { type: doc.mimeType,
      disposition: "attachment; filename*=UTF-8''" + encodeURIComponent(doc.filename), length: doc.data.length });
  }
}
