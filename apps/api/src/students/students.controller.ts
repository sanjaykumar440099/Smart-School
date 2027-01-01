import {AcademicCatalogService, CatalogEntry} from './academic-catalog.service.js';
import { UpdateGuardianContactDto } from './dto/update-guardian-contact.dto.js';
import { UpdateStudentProfileDto } from './dto/update-student-profile.dto.js';
import { Body, Delete, Controller, Get, Param, ParseUUIDPipe, Put, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateAcademicYearDto } from './dto/create-academic-year.dto.js';
import { CreateClassDto } from './dto/create-class.dto.js';
import { CreateSectionDto } from './dto/create-section.dto.js';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { StudentQueryDto } from './dto/student-query.dto.js';
import { AdmissionsService } from './admissions.service.js';
import { WalkInDto, AdmissionUpdateDto } from './dto/admission.dto.js';
import { StudentsService } from './students.service.js';

@ApiTags('Student management')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('admissions')
@Controller('school')
export class StudentsController {
  constructor(
    private readonly students: StudentsService,
    private readonly admissions: AdmissionsService,
    private readonly catalog: AcademicCatalogService,
  ) {}

  @Get('admissions')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Admission register including online enquiries' })
  register(@Req() r: AuthenticatedSchoolRequest) {
    return this.admissions.list(r.schoolUser.schoolId);
  }

  @Post('admissions')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Record a walk-in enquiry' })
  walkIn(@Req() r: AuthenticatedSchoolRequest, @Body() body: WalkInDto) {
    return this.admissions.create(r.schoolUser.schoolId, r.schoolUser.id, body);
  }

  @Put('admissions/:id')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Update an admission decision or schedule follow-up' })
  decision(
    @Req() r: AuthenticatedSchoolRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AdmissionUpdateDto,
  ) {
    return this.admissions.update(r.schoolUser.schoolId, r.schoolUser.id, id, body);
  }

  @Get('academic-years')
  @RequirePermissions('school:students:read')
  @ApiOperation({ summary: 'List academic years for this school' })
  listAcademicYears(@Req() request: AuthenticatedSchoolRequest) {
    return this.students.listAcademicYears(request.schoolUser.schoolId);
  }

  @Post('academic-years')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Create an academic year' })
  createAcademicYear(@Body() input: CreateAcademicYearDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.students.createAcademicYear(request.schoolUser.schoolId, request.schoolUser.id, input);
  }


  @Put('academic-years/:year')
  @RequirePermissions('school:students:manage')
  editYear(@Req() r:AuthenticatedSchoolRequest,@Param('year',ParseUUIDPipe) id:string,@Body() body:CreateAcademicYearDto){
    return this.students.createAcademicYear(r.schoolUser.schoolId,r.schoolUser.id,body,id);
  }

  @Post('academic-years/:year/classes')
  @RequirePermissions('school:students:manage')
  addGrade(@Req() r:AuthenticatedSchoolRequest,@Param('year',ParseUUIDPipe) year:string,@Body() body:CatalogEntry){
    return this.catalog.add(r.schoolUser.schoolId,r.schoolUser.id,year,null,body);
  }
  @Post('academic-years/:year/classes/:id/sections')
  @RequirePermissions('school:students:manage')
  addGroup(@Req() r:AuthenticatedSchoolRequest,@Param('year',ParseUUIDPipe) year:string,@Param('id',ParseUUIDPipe) id:string,@Body() body:CatalogEntry){
    return this.catalog.add(r.schoolUser.schoolId,r.schoolUser.id,year,id,body);
  }

  @Put('academic-years/:year/status/:action')
  @RequirePermissions('school:students:manage')
  yearStatus(@Req() r:AuthenticatedSchoolRequest,@Param('year',ParseUUIDPipe) year:string,@Param('action') action:string){
    return this.catalog.lifecycle(r.schoolUser.schoolId,r.schoolUser.id,year,action);
  }

  @Get('academic-years/:year/classes')
  @RequirePermissions('school:students:read')
  classesForYear(@Req() r: AuthenticatedSchoolRequest,@Param('year',ParseUUIDPipe) year:string){
    return this.catalog.list(r.schoolUser.schoolId,year);
  }

  @Delete('academic-years/:year/classes/:id/sections/:section')
  @RequirePermissions('school:students:manage')
  deleteSection(@Req() r: AuthenticatedSchoolRequest, @Param('year',ParseUUIDPipe) year:string,
    @Param('id',ParseUUIDPipe) id:string, @Param('section',ParseUUIDPipe) section:string){
    return this.catalog.change(r.schoolUser.schoolId,r.schoolUser.id,year,id,section);
  }

  @Put('academic-years/:year/classes/:id/sections/:section')
  @RequirePermissions('school:students:manage')
  editSection(@Req() r: AuthenticatedSchoolRequest, @Param('year',ParseUUIDPipe) year:string,
    @Param('id',ParseUUIDPipe) id:string, @Param('section',ParseUUIDPipe) section:string, @Body() input:CatalogEntry){
    return this.catalog.change(r.schoolUser.schoolId,r.schoolUser.id,year,id,section,input);
  }

  @Delete('academic-years/:year/classes/:id')
  @RequirePermissions('school:students:manage')
  deleteClass(@Req() r: AuthenticatedSchoolRequest, @Param('year',ParseUUIDPipe) year:string,
    @Param('id',ParseUUIDPipe) id:string){
    return this.catalog.change(r.schoolUser.schoolId,r.schoolUser.id,year,id,null);
  }

  @Put('academic-years/:year/classes/:id')
  @RequirePermissions('school:students:manage')
  editClass(@Req() r: AuthenticatedSchoolRequest, @Param('year',ParseUUIDPipe) year:string,
    @Param('id',ParseUUIDPipe) id:string, @Body() input:CatalogEntry){
    return this.catalog.change(r.schoolUser.schoolId,r.schoolUser.id,year,id,null,input);
  }

  @Get('classes')
  @RequirePermissions('school:students:read')
  @ApiOperation({ summary: 'List classes and sections for this school' })
  listClasses(@Req() request: AuthenticatedSchoolRequest) {
    return this.students.listClasses(request.schoolUser.schoolId);
  }

  @Post('classes')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Create a class' })
  createClass(@Body() input: CreateClassDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.students.createClass(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('classes/:classId/sections')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Create a section in a class' })
  createSection(
    @Param('classId', new ParseUUIDPipe()) classId: string,
    @Body() input: CreateSectionDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.students.createSection(request.schoolUser.schoolId, request.schoolUser.id, classId, input);
  }

  @Get('students/summary')
  @RequirePermissions('school:students:read')
  @ApiOperation({ summary: 'Get student management summary counts' })
  summary(@Req() request: AuthenticatedSchoolRequest) {
    return this.students.summary(request.schoolUser.schoolId);
  }

  @Get('students')
  @RequirePermissions('school:students:read')
  @ApiOperation({ summary: 'Search and page through this school’s students' })
  listStudents(@Query() query: StudentQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.students.listStudents(request.schoolUser.schoolId, query);
  }

  @Post('students')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Register a student and create the first enrollment' })
  createStudent(@Body() input: CreateStudentDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.students.createStudent(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Put('students/:studentId/guardians/:guardianId/contact')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Update contact details for a guardian linked to this student' })
  updateGuardianContact(
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
    @Param('guardianId', new ParseUUIDPipe()) guardianId: string,
    @Body() input: UpdateGuardianContactDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.students.updateGuardianContact(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      studentId,
      guardianId,
      input,
    );
  }

  @Put('students/:studentId/profile')
  @RequirePermissions('school:students:manage')
  @ApiOperation({ summary: 'Update a student profile using its last observed version' })
  updateProfile(
    @Param('studentId', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateStudentProfileDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.students.updateProfile(request.schoolUser.schoolId, request.schoolUser.id, id, input);
  }

  @Get('students/:studentId')
  @RequirePermissions('school:students:read')
  @ApiOperation({ summary: 'Get student, guardian, and enrollment details' })
  getStudent(@Param('studentId', new ParseUUIDPipe()) studentId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.students.getStudent(request.schoolUser.schoolId, studentId);
  }
}
