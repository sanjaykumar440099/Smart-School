import { PickType } from '@nestjs/swagger';
import { UpdateBrandingDto } from './update-branding.dto.js';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterSchoolDto extends PickType(UpdateBrandingDto, [
  'primaryColor', 'secondaryColor', 'accentColor', 'backgroundColor', 'headerColor', 'sidebarColor',
] as const) {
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

  @IsOptional()
  @IsIn(['PRIMARY', 'MIDDLE', 'HIGH', 'HIGHER_SECONDARY'])
  schoolType?: 'PRIMARY' | 'MIDDLE' | 'HIGH' | 'HIGHER_SECONDARY';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  district?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4,10}$/)
  pinCode?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  academicSession?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[+0-9()\- ]{7,20}$/)
  adminMobile?: string;
}
