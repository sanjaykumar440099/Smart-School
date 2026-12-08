import { IsDateString, IsUUID } from 'class-validator';

export class StudentAttendanceRosterQueryDto {
  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  sectionId!: string;

  @IsDateString()
  date!: string;
}

export class StaffAttendanceRosterQueryDto {
  @IsDateString()
  date!: string;
}
