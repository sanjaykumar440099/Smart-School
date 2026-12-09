import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

export class CreateScheduledReportDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsIn(['WEEKLY', 'MONTHLY'])
  frequency!: 'WEEKLY' | 'MONTHLY';

  @IsIn([7, 30, 90])
  reportPeriodDays!: number;

  @ValidateIf((input: CreateScheduledReportDto) => input.frequency === 'WEEKLY')
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @ValidateIf((input: CreateScheduledReportDto) => input.frequency === 'MONTHLY')
  @IsInt()
  @Min(1)
  @Max(28)
  dayOfMonth?: number;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  timeOfDay!: string;

  @IsString()
  @MaxLength(64)
  timezone!: string;

  @IsOptional()
  @IsBoolean()
  emailDeliveryEnabled?: boolean;
}
