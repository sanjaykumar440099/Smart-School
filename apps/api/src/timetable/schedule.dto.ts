import { applyDecorators } from '@nestjs/common';
import { ApiProperty as P, ApiPropertyOptional as O } from '@nestjs/swagger';
import {
  IsUUID,
  IsArray,
  IsInt,
  ArrayUnique,
  ArrayMinSize,
  ArrayMaxSize,
  Min,
  Max,
  Matches,
  IsString,
  IsEnum,
  IsDateString,
  MaxLength,
  ValidateNested,
  ValidateIf,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PeriodKind, ScheduleChange } from '@smart-school/database-clients/school';
const optional = () => ValidateIf((_, v) => v !== undefined);
const uuid = () => applyDecorators(P({ example: 'fdf08178-4845-47f4-a061-0bc92a7174e3' }), IsUUID());
const day = () => applyDecorators(IsDateString({ strict: true }), Matches(/^\d{4}-\d\d-\d\d$/));
const time = () => Matches(/^([01]\d|2[0-3]):[0-5]\d$/);
const label = (max = 100) => applyDecorators(IsString(), Matches(/\S/), MaxLength(max));
export class Span {
  @P({ example: '2026-04-01' }) @day() effectiveFrom: string;
  @P({ example: '2027-03-31' }) @day() effectiveTo: string;
  @P({ example: 'Morning' }) @label() name: string;
}
class Hours {
  @P({ example: '08:00' }) @time() startTime: string;
  @P({ example: '15:00' }) @time() endTime: string;
}
export class Routine extends Span {
  @uuid() academicYearId: string;
  @P({ example: '08:00' }) @time() startTime: string;
  @P({ example: '15:00' }) @time() endTime: string;
  @P({ example: [1, 2, 3, 4, 5, 6], description: 'ISO weekdays, Monday = 1' })
  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  workingDays: number[];
  @P({ example: 'Asia/Kolkata' }) @label() timezone: string;
  @O() @optional() @IsBoolean() isActive?: boolean;
}
export class Period extends Hours {
  @O({ example: 6, description: 'A day-specific set replaces the default day' })
  @optional()
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek?: number;
  @P({ example: 1 }) @IsInt() @Min(1) @Max(100) displayOrder: number;
  @P({ example: 'Period 1' }) @label() name: string;
  @P({ enum: PeriodKind }) @IsEnum(PeriodKind) type: PeriodKind;
}
export class RoutineBundle extends Routine {
  @O() @optional() @uuid() id?: string;
  @P({ type: [Period] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Period)
  periods: Period[];
}
export class Plan extends Span {
  @uuid() routineId: string;
  @uuid() sectionId: string;
}
export class Entry {
  @P({ example: 1 }) @IsInt() @Min(1) @Max(7) dayOfWeek: number;
  @uuid() periodId: string;
  @uuid() assignmentId: string;
  @O({ example: 'Room 8-A' }) @optional() @label(60) room?: string;
  @O() @optional() @label(300) remarks?: string;
}
export class Batch {
  @P({ type: [Entry] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Entry)
  entries: Entry[];
}
class Change {
  @uuid() entryId: string;
  @P({ example: '2026-12-18' }) @day() date: string;
  @P({ example: 'School event' }) @label(300) reason: string;
}
export class Cover extends Change {
  @uuid() substituteTeacherId: string;
}
export class Exception extends Change {
  @P({ enum: ScheduleChange }) @IsEnum(ScheduleChange) type: ScheduleChange;
  @O({ example: '10:00' }) @optional() @time() startTime?: string;
  @O({ example: '10:45' }) @optional() @time() endTime?: string;
}
export class DateQuery {
  @O({ example: '2026-12-18' }) @optional() @day() date?: string;
}
export class Availability extends Hours {
  @P({ example: '2026-12-18' }) @day() date: string;
  @uuid() sectionId: string;
  @uuid() subjectId: string;
}
export class SlotResponse extends Hours {
  @P({ example: 'TEACHING' }) type: string;
  @P({ example: 'Class 8' }) className: string;
  @P({ example: 'A' }) section: string;
  @P({ example: 'Mathematics' }) subject: string;
  @P({ example: 'UPCOMING' }) status: string;
  @O() room?: string;
}
export class DayResponse {
  @P({ example: '2026-12-18' }) date: string;
  @P({ type: [SlotResponse] }) periods: SlotResponse[];
  @P({ type: SlotResponse, nullable: true }) current: SlotResponse | null;
  @P({ type: SlotResponse, nullable: true }) next: SlotResponse | null;
  @P({ example: 'Asia/Kolkata' }) timezone: string;
  @P({ example: false }) holiday: boolean;
  @P({ type: [SlotResponse] }) completed: SlotResponse[];
  @P({ type: [SlotResponse] }) upcoming: SlotResponse[];
  @P({ type: [SlotResponse] }) free: SlotResponse[];
  @P({ type: [SlotResponse] }) breaks: SlotResponse[];
  @P({ type: [SlotResponse] }) substitutions: SlotResponse[];
  @P({ example: 5 }) teachingPeriods: number;
  @P({ example: 225 }) teachingMinutes: number;
}
export class RecordResponse {
  @uuid() id: string;
}

export class RoutineResult extends Routine {
  @uuid() id: string;
  @O({ type: [Period] }) periods?: Period[];
}
export class PeriodResult extends Period {
  @uuid() id: string;
  @uuid() routineId: string;
}
export class EntryResult extends Entry {
  @uuid() id: string;
  @uuid() timetableId: string;
}
export class PlanResult extends Plan {
  @uuid() id: string;
  @P({ example: 1 }) version: number;
  @P({ example: 'PUBLISHED' }) status: string;
  @O({ type: [EntryResult] }) entries?: EntryResult[];
}
export class CoverResult extends Cover {
  @uuid() id: string;
  @O({ nullable: true }) cancelledAt?: Date;
}
export class ExceptionResult extends Exception {
  @uuid() id: string;
}
export class ValidationResult extends RecordResponse {
  @P({ example: true }) valid: boolean;
}
export class StaffResult extends RecordResponse {
  @P({ example: 'Rahul' }) firstName: string;
  @P({ example: 'Sharma' }) lastName: string;
}
class DailyLoad {
  @P({ example: '2026-12-18' }) date: string;
  @P({ example: 5 }) teachingPeriods: number;
  @P({ example: 225 }) teachingMinutes: number;
}
export class LoadResult {
  @P({ type: [DailyLoad] }) daily: DailyLoad[];
  @P({ example: 1260 }) weeklyMinutes: number;
  @P({ example: 28 }) weeklyPeriods: number;
}
export class WeekResult {
  @P({ type: [DayResponse] }) days: DayResponse[];
  @P({ type: LoadResult }) workload: LoadResult;
}
export class NextResult {
  @P({ type: SlotResponse, nullable: true }) next: SlotResponse | null;
}
