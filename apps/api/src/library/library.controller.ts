import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateLibraryBookDto } from './dto/create-library-book.dto.js';
import { CreateLibraryCopyDto } from './dto/create-library-copy.dto.js';
import { CreateLibraryLoanDto } from './dto/create-library-loan.dto.js';
import { UpdateLibraryCopyStatusDto } from './dto/update-library-copy-status.dto.js';
import { LibraryService } from './library.service.js';

@ApiTags('School library')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('library')
@Controller('school/library')
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @Get('portal')
  @RequirePermissions('school:library:read')
  @ApiOperation({ summary: 'List active library loans for linked children' })
  parentPortal(@Req() request: AuthenticatedSchoolRequest) {
    this.assertParent(request);
    return this.library.parentLoans(request.schoolUser.schoolId, request.schoolUser.id);
  }

  @Get('admin')
  @RequirePermissions('school:library:manage')
  @ApiOperation({ summary: 'Get the library catalog, students, and active loans' })
  adminOverview(@Req() request: AuthenticatedSchoolRequest) {
    return this.library.adminOverview(request.schoolUser.schoolId);
  }

  @Post('admin/books')
  @RequirePermissions('school:library:manage')
  createBook(@Body() input: CreateLibraryBookDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.library.createBook(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/copies')
  @RequirePermissions('school:library:manage')
  createCopy(@Body() input: CreateLibraryCopyDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.library.createCopy(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Patch('admin/copies/:copyId/status')
  @RequirePermissions('school:library:manage')
  setCopyStatus(@Param('copyId', new ParseUUIDPipe()) copyId: string, @Body() input: UpdateLibraryCopyStatusDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.library.setCopyStatus(request.schoolUser.schoolId, request.schoolUser.id, copyId, input);
  }

  @Post('admin/loans')
  @RequirePermissions('school:library:manage')
  checkout(@Body() input: CreateLibraryLoanDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.library.checkout(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/loans/:loanId/return')
  @RequirePermissions('school:library:manage')
  returnCopy(@Param('loanId', new ParseUUIDPipe()) loanId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.library.returnCopy(request.schoolUser.schoolId, request.schoolUser.id, loanId);
  }

  private assertParent(request: AuthenticatedSchoolRequest): void {
    if (request.schoolUser.role !== 'PARENT') throw new ForbiddenException({ code: 'PARENT_ROLE_REQUIRED', message: 'This library route is available to Parent school accounts.' });
  }
}
