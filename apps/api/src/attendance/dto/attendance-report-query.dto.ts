import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';

export class AttendanceReportQueryDto {
  @IsIn(['STUDENT', 'STAFF'])
  kind!: 'STUDENT' | 'STAFF';

  @IsDateString()
  from!: string;

  @IsDateString()
  to!: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  sectionId?: string;
}
