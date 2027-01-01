import { PickType } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class TeacherEmailDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;
}

export class CreateStaffMemberDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  employeeNumber!: string;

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

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @Matches(/^\+?[0-9()\s.-]{7,24}$/)
  phone!: string;

  @IsIn(['TEACHING', 'NON_TEACHING'])
  type!: 'TEACHING' | 'NON_TEACHING';

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  designation!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsDateString()
  dateOfJoining!: string;
}

export class EditStaffProfileDto extends PickType(CreateStaffMemberDto, [
  'firstName','middleName','lastName','designation','department','phone','dateOfJoining'
] as const) {
  @IsDateString()
  expectedUpdatedAt!:string;
}
