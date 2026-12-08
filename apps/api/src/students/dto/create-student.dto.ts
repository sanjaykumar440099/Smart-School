import { IsDateString, IsEmail, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateStudentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  admissionNumber!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleName?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;

  @IsDateString()
  dateOfBirth!: string;

  @IsIn(['FEMALE', 'MALE', 'OTHER', 'PREFER_NOT_TO_SAY'])
  gender!: 'FEMALE' | 'MALE' | 'OTHER' | 'PREFER_NOT_TO_SAY';

  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  sectionId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  guardianFirstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  guardianLastName!: string;

  @Matches(/^\+?[0-9()\s.-]{7,24}$/)
  guardianPhone!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  guardianEmail?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(24)
  guardianRelationship!: string;
}
