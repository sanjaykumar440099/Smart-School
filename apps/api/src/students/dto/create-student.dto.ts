import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  ValidateBy,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export function validAadhaarEntry(available: unknown, number: unknown): boolean {
  return available === true
    ? typeof number === 'string' && /^[2-9][0-9]{11}$/.test(number)
    : available === false && number === undefined;
}

export class CreateStudentDto {
  @ApiProperty({ description: 'Whether Aadhaar is available. Both answers permit admission.' })
  @IsBoolean()
  aadhaarAvailable!: boolean;

  @ApiPropertyOptional({
    description: 'Required when available. Only the final four digits are retained.',
    writeOnly: true,
    pattern: '^[2-9][0-9]{11}$',
  })
  @ValidateBy({
    name: 'admissionAadhaar',
    validator: {
      validate: (value: unknown, args) =>
        args?.object instanceof CreateStudentDto && validAadhaarEntry(args.object.aadhaarAvailable, value),
      defaultMessage: () => 'Enter a 12-digit Aadhaar number or mark it as not provided.',
    },
  })
  aadhaarNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  admissionCaseId?: string;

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
