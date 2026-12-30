import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsDateString, IsIn, IsOptional, IsString, Matches, IsUUID, MaxLength, ValidateNested } from 'class-validator';

export class StudentAttendanceMarkDto {
  @IsOptional() @IsDateString() expectedMarkedAt?: string;
  @IsUUID()
  studentId!: string;

  @IsIn(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'])
  status!: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class MarkStudentAttendanceDto {
  @IsOptional() @IsString() @MaxLength(300) correctionReason?: string;
  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  sectionId!: string;

  @IsDateString()
  date!: string;

  @ArrayMinSize(1)
  @ArrayMaxSize(250)
  @ValidateNested({ each: true })
  @Type(() => StudentAttendanceMarkDto)
  records!: StudentAttendanceMarkDto[];
}

export class StaffAttendanceMarkDto {
  @IsOptional()
  @IsDateString()
  expectedMarkedAt?: string;

  @IsUUID()
  staffMemberId!: string;

  @IsIn(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'])
  status!: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class MarkStaffAttendanceDto {
  @IsDateString()
  date!: string;

  @ArrayMinSize(1)
  @ArrayMaxSize(250)
  @ValidateNested({ each: true })
  @Type(() => StaffAttendanceMarkDto)
  records!: StaffAttendanceMarkDto[];
}

export class RegisterOwnerDto {
  @IsUUID() academicYearId!: string;
  @IsUUID() sectionId!: string;
  @IsUUID() staffMemberId!: string;
  @IsString() @Matches(/\S/) @MaxLength(80) room!: string;
}
