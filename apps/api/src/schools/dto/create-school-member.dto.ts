import { Transform } from 'class-transformer';
import { IsUUID, IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateSchoolMemberDto {
  @IsOptional()
  @IsUUID()
  teacherStaffId?: string;

  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;

  @IsString()
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' && value.trim() === '' ? undefined : value)
  @MinLength(16)
  @MaxLength(128)
  initialPassword?: string;

  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,63}$/)
  roleCode!: string;
}
