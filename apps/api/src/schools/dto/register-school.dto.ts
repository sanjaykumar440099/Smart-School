import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterSchoolDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @Matches(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/)
  slug!: string;

  @IsString()
  @MaxLength(253)
  hostname!: string;

  @IsEmail()
  @MaxLength(320)
  adminEmail!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  adminFirstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  adminLastName!: string;

  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  adminInitialPassword?: string;
}
