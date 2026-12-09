import { IsDateString, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class AnalyticsQueryDto {
  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}
