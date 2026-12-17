import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  UseGuards,
  Param,
  ParseUUIDPipe,
  Req,
  Body,
  Query,
  applyDecorators,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
} from '@nestjs/swagger';
import {
  SchoolAccessTokenGuard,
  type AuthenticatedSchoolRequest as Request,
} from '../auth/school-access-token.guard.js';
import {
  RequireModule,
  RequirePermissions,
  SchoolPermissionsGuard,
} from '../auth/school-permissions.guard.js';
import { ScheduleService } from './schedule.service.js';
import { include, check } from './schedule.engine.js';
import { available, readSchedule } from './schedule.read.js';
import {
  Routine,
  RoutineBundle,
  Period,
  Plan,
  Batch,
  Entry,
  Cover,
  Exception,
  DateQuery,
  Availability,
  RecordResponse,
  DayResponse,
  RoutineResult,
  PeriodResult,
  PlanResult,
  EntryResult,
  CoverResult,
  ExceptionResult,
  StaffResult,
  ValidationResult,
  WeekResult,
  LoadResult,
  NextResult,
  SlotResponse,
} from './schedule.dto.js';
function Access(teacher = false) {
  const permission = teacher ? 'school:teacher:portal:read' : 'school:staff:manage';
  return applyDecorators(
    ApiTags(teacher ? 'Teacher timetable' : 'School timetable administration'),
    ApiBearerAuth(),
    UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard),
    RequireModule('staff'),
    RequirePermissions(permission),
    ApiBadRequestResponse({ description: 'Invalid weekday, teaching assignment, date range or period' }),
    ApiConflictResponse({ description: 'Overlapping teacher, section, room or published version' }),
    ApiForbiddenResponse({ description: 'Requires staff module and ' + permission }),
    ApiUnauthorizedResponse({ description: 'School bearer token required' }),
    ApiNotFoundResponse({ description: 'Resource missing from this school' }),
  );
}
@Access()
@Controller('school/schedule')
export class ScheduleController {
  constructor(private readonly service: ScheduleService) {}
  @Get('catalog')
  @ApiOperation({ summary: 'School admin scheduling options, eligible staff mappings and occupied slots' })
  @ApiResponse({
    status: 200,
    description:
      'School years, sections, staff, subject allocations, routines, versions and published bookings',
  })
  catalog(@Req() req: Request) {
    return this.service.run(req.schoolUser, false, async (tx) => ({
      years: await tx.academicYear.findMany({ orderBy: { startDate: 'desc' } }),
      sections: await tx.section.findMany({
        include: { schoolClass: true },
        orderBy: [{ schoolClass: { sortOrder: 'asc' } }, { name: 'asc' }],
      }),
      staff: await tx.staffMember.findMany({
        where: { type: 'TEACHING' },
        select: { id: true, firstName: true, lastName: true, status: true },
        orderBy: { firstName: 'asc' },
      }),
      assignments: await tx.staffSubjectAssignment.findMany({ include: { subject: true } }),
      routines: await tx.schoolRoutine.findMany({
        include: { periods: { orderBy: { displayOrder: 'asc' } } },
        orderBy: { createdAt: 'desc' },
      }),
      plans: await tx.schoolTimetable.findMany({
        include: { entries: true },
        orderBy: { createdAt: 'desc' },
      }),
      absences: await tx.staffAttendance.findMany({
        where: { status: { in: ['ABSENT', 'EXCUSED'] } },
        select: { attendanceDate: true, staffMemberId: true },
      }),
      substitutions: await tx.schoolTimetableSubstitution.findMany({ where: { cancelledAt: null } }),
      holidays: await tx.schoolCalendarEvent.findMany({
        where: { status: 'SCHEDULED', eventType: 'HOLIDAY' },
        select: { sectionId: true, startDate: true, endDate: true },
      }),
    }));
  }
  @Post('routine-bundle')
  @ApiOperation({ summary: 'Create or replace an unused routine and all its periods atomically' })
  @ApiResponse({ status: 201, type: RoutineResult })
  saveRoutine(@Req() req: Request, @Body() body: RoutineBundle) {
    const { id, periods, ...routine } = body;
    return this.service.run(req.schoolUser, true, async (tx) => {
      if (id) {
        await this.service.editable(tx, id);
        await tx.schoolPeriod.deleteMany({ where: { routineId: id } });
      }
      const saved = await this.service.routine(tx, req.schoolUser, routine, id);
      for (const period of periods) await this.service.period(tx, saved.id, period, true);
      return tx.schoolRoutine.findUniqueOrThrow({ where: { id: saved.id }, include: { periods: true } });
    });
  }
  @Get('routines')
  @ApiOperation({ summary: 'Get routines', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: [RoutineResult] })
  routineList(@Req() req: Request) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => tx.schoolRoutine.findMany({ orderBy: { createdAt: 'desc' } }));
  }
  @Get('routines/:id')
  @ApiOperation({ summary: 'Get routines/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RoutineResult })
  routineDetail(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) =>
      tx.schoolRoutine.findUniqueOrThrow({ where: { id }, include: { periods: true } }),
    );
  }
  @Post('routines')
  @ApiOperation({ summary: 'Post routines', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: RoutineResult })
  routineCreate(@Req() req: Request, @Body() b: Routine) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.routine(tx, u, b));
  }
  @Put('routines/:id')
  @ApiOperation({ summary: 'Put routines/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RoutineResult })
  routineUpdate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Routine) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.routine(tx, u, b, id));
  }
  @Delete('routines/:id')
  @ApiOperation({ summary: 'Delete routines/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RecordResponse })
  routineDelete(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => {
      await s.editable(tx, id);
      return tx.schoolRoutine.delete({ where: { id } });
    });
  }
  @Get('timetables')
  @ApiOperation({ summary: 'Get timetables', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: [PlanResult] })
  planList(@Req() req: Request) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => tx.schoolTimetable.findMany({ orderBy: { createdAt: 'desc' } }));
  }
  @Get('timetables/:id')
  @ApiOperation({ summary: 'Get timetables/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: PlanResult })
  planDetail(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) =>
      tx.schoolTimetable.findUniqueOrThrow({ where: { id }, include: include }),
    );
  }
  @Post('timetables')
  @ApiOperation({ summary: 'Post timetables', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: PlanResult })
  planCreate(@Req() req: Request, @Body() b: Plan) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.plan(tx, u, b));
  }
  @Put('timetables/:id')
  @ApiOperation({ summary: 'Put timetables/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: PlanResult })
  planUpdate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Plan) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.plan(tx, u, b, id));
  }
  @Delete('timetables/:id')
  @ApiOperation({ summary: 'Delete timetables/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RecordResponse })
  planDelete(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => {
      await s.draft(tx, id);
      return tx.schoolTimetable.delete({ where: { id } });
    });
  }
  @Get('routines/:id/periods')
  @ApiOperation({ summary: 'Get routines/:id/periods', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: [PeriodResult] })
  periodsList(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => tx.schoolPeriod.findMany({ where: { routineId: id } }));
  }
  @Post('routines/:id/periods')
  @ApiOperation({ summary: 'Post routines/:id/periods', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: PeriodResult })
  periodsCreate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Period) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.period(tx, id, b, true));
  }
  @Put('periods/:id')
  @ApiOperation({ summary: 'Put periods/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: PeriodResult })
  periodsUpdate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Period) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.period(tx, id, b));
  }
  @Delete('periods/:id')
  @ApiOperation({ summary: 'Delete periods/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RecordResponse })
  periodsDelete(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.period(tx, id));
  }
  @Get('timetables/:id/entries')
  @ApiOperation({ summary: 'Get timetables/:id/entries', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: [EntryResult] })
  entriesList(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => tx.schoolTimetableEntry.findMany({ where: { timetableId: id } }));
  }
  @Post('timetables/:id/entries')
  @ApiOperation({ summary: 'Post timetables/:id/entries', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: EntryResult })
  entriesCreate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Entry) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.entries(tx, id, [b]));
  }
  @Put('entries/:id')
  @ApiOperation({ summary: 'Put entries/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: EntryResult })
  entriesUpdate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Entry) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.entries(tx, id, [b], true));
  }
  @Delete('entries/:id')
  @ApiOperation({ summary: 'Delete entries/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RecordResponse })
  entriesDelete(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.entries(tx, id, [], true));
  }
  @Post('timetables/:id/validate')
  @ApiOperation({
    summary: 'Post timetables/:id/validate',
    description: 'School Admin · school:staff:manage',
  })
  @ApiResponse({ status: 201, type: ValidationResult })
  validate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.transition(tx, u, id, 'validate'));
  }
  @Post('timetables/:id/archive')
  @ApiOperation({ summary: 'Post timetables/:id/archive', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: PlanResult })
  archive(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.transition(tx, u, id, 'archive'));
  }
  @Post('timetables/:id/publish')
  @ApiOperation({ summary: 'Post timetables/:id/publish', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: PlanResult })
  publish(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.transition(tx, u, id, 'publish'));
  }
  @Post('timetables/:id/duplicate')
  @ApiOperation({
    summary: 'Post timetables/:id/duplicate',
    description: 'School Admin · school:staff:manage',
  })
  @ApiResponse({ status: 201, type: PlanResult })
  duplicate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.copy(tx, u, id));
  }
  @Post('timetables/:id/bulk-assign')
  @ApiOperation({
    summary: 'Post timetables/:id/bulk-assign',
    description: 'School Admin · school:staff:manage',
  })
  @ApiResponse({ status: 201, type: [EntryResult] })
  bulkassign(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Batch) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.entries(tx, id, b.entries, false, true));
  }
  @Get('substitutions')
  @ApiOperation({ summary: 'Get substitutions', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: [CoverResult] })
  substitutionsList(@Req() req: Request) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => tx.schoolTimetableSubstitution.findMany());
  }
  @Post('substitutions')
  @ApiOperation({ summary: 'Post substitutions', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: CoverResult })
  substitutionsCreate(@Req() req: Request, @Body() b: Cover) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.change(tx, u, b));
  }
  @Put('substitutions/:id')
  @ApiOperation({ summary: 'Put substitutions/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: CoverResult })
  substitutionsUpdate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Cover) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.change(tx, u, b, id));
  }
  @Delete('substitutions/:id')
  @ApiOperation({ summary: 'Delete substitutions/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RecordResponse })
  substitutionsDelete(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.removeChange(tx, id, true));
  }
  @Get('exceptions')
  @ApiOperation({ summary: 'Get exceptions', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: [ExceptionResult] })
  exceptionsList(@Req() req: Request) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => tx.schoolTimetableException.findMany());
  }
  @Post('exceptions')
  @ApiOperation({ summary: 'Post exceptions', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 201, type: ExceptionResult })
  exceptionsCreate(@Req() req: Request, @Body() b: Exception) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.change(tx, u, b));
  }
  @Put('exceptions/:id')
  @ApiOperation({ summary: 'Put exceptions/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: ExceptionResult })
  exceptionsUpdate(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() b: Exception) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.change(tx, u, b, id));
  }
  @Delete('exceptions/:id')
  @ApiOperation({ summary: 'Delete exceptions/:id', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: RecordResponse })
  exceptionsDelete(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, true, async (tx) => s.removeChange(tx, id, false));
  }
  @Get('teachers/available')
  @ApiOperation({ summary: 'Get teachers/available', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: [StaffResult] })
  availability(@Req() req: Request, @Query() b: Availability) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => {
      check(b.startTime < b.endTime, 'Invalid hours');
      return available(tx, b);
    });
  }
  @Get('teachers/:id/timetable')
  @ApiOperation({ summary: 'Get teachers/:id/timetable', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: WeekResult })
  teachertimetable(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Query() b: DateQuery) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => {
      await tx.staffMember.findUniqueOrThrow({ where: { id } });
      return readSchedule(tx, 'weekly', id, b.date);
    });
  }
  @Get('teachers/:id/workload')
  @ApiOperation({ summary: 'Get teachers/:id/workload', description: 'School Admin · school:staff:manage' })
  @ApiResponse({ status: 200, type: LoadResult })
  teacherworkload(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Query() b: DateQuery) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => {
      await tx.staffMember.findUniqueOrThrow({ where: { id } });
      return readSchedule(tx, 'workload', id, b.date);
    });
  }
  @Get('classes/:classId/sections/:id/timetable')
  @ApiOperation({
    summary: 'Get classes/:classId/sections/:id/timetable',
    description: 'School Admin · school:staff:manage',
  })
  @ApiResponse({ status: 200, type: WeekResult })
  sectionWeek(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('classId', ParseUUIDPipe) classId: string,
    @Query() b: DateQuery,
  ) {
    const s = this.service,
      u = req.schoolUser;
    return s.run(u, false, async (tx) => {
      await tx.section.findFirstOrThrow({ where: { id, schoolClassId: classId } });
      return readSchedule(tx, 'weekly', undefined, b.date, id);
    });
  }
}
@Access(true)
@Controller('school/teacher/timetable')
export class TeacherScheduleController {
  constructor(private readonly service: ScheduleService) {}
  @Get('')
  @ApiOperation({
    summary: 'Teacher daily timetable',
    description: 'Teacher · school:teacher:portal:read. ISO week containing date.',
  })
  @ApiResponse({ status: 200, type: DayResponse })
  daily(@Req() req: Request, @Query() q: DateQuery) {
    return this.service.teacher(req.schoolUser, '', q.date);
  }
  @Get('today')
  @ApiOperation({
    summary: 'Teacher today timetable',
    description: 'Teacher · school:teacher:portal:read. ISO week containing date.',
  })
  @ApiResponse({ status: 200, type: DayResponse })
  today(@Req() req: Request) {
    return this.service.teacher(req.schoolUser, 'today', undefined);
  }
  @Get('weekly')
  @ApiOperation({
    summary: 'Teacher weekly timetable',
    description: 'Teacher · school:teacher:portal:read. ISO week containing date.',
  })
  @ApiResponse({ status: 200, type: WeekResult })
  weekly(@Req() req: Request, @Query() q: DateQuery) {
    return this.service.teacher(req.schoolUser, 'weekly', q.date);
  }
  @Get('next-period')
  @ApiOperation({
    summary: 'Teacher next-period timetable',
    description: 'Teacher · school:teacher:portal:read. ISO week containing date.',
  })
  @ApiResponse({ status: 200, type: NextResult })
  nextperiod(@Req() req: Request, @Query() q: DateQuery) {
    return this.service.teacher(req.schoolUser, 'next-period', q.date);
  }
  @Get('substitutions')
  @ApiOperation({
    summary: 'Teacher substitutions timetable',
    description: 'Teacher · school:teacher:portal:read. ISO week containing date.',
  })
  @ApiResponse({ status: 200, type: [SlotResponse] })
  substitutions(@Req() req: Request, @Query() q: DateQuery) {
    return this.service.teacher(req.schoolUser, 'substitutions', q.date);
  }
  @Get('workload')
  @ApiOperation({
    summary: 'Teacher workload timetable',
    description: 'Teacher · school:teacher:portal:read. ISO week containing date.',
  })
  @ApiResponse({ status: 200, type: LoadResult })
  workload(@Req() req: Request, @Query() q: DateQuery) {
    return this.service.teacher(req.schoolUser, 'workload', q.date);
  }
}
