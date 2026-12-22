import {
  IsString,
  IsIn,
  Matches,
  MaxLength,
  IsEmail,
  IsOptional,
  IsDateString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class WalkInDto {
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(160) name!: string;
  @ApiProperty()
  @Matches(/^\+?[0-9 -]{7,18}$/)
  @Matches(/(?:\d\D*){7}/)
  phone!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  email?: string;
  @ApiProperty() @IsString() @MaxLength(2000) message!: string;
}
export const outcomes = [
  'CONTACTED',
  'FOLLOW_UP',
  'REVIEW',
  'WAITLIST',
  'APPROVED',
  'REJECTED',
  'CLOSED',
];
export class AdmissionUpdateDto {
  @ApiProperty({ enum: outcomes }) @IsIn(outcomes) status!: string;
  @ApiProperty() @IsString() @MaxLength(2000) remarks!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  followUp?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() updatedAt?: string;
}
