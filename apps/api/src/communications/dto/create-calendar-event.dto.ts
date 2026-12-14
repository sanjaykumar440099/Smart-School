import { IsBoolean, IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateCalendarEventDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  titleHi?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionHi?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsIn(['HOLIDAY', 'SCHOOL_EVENT', 'EXAM', 'MEETING', 'OTHER'])
  eventType!: 'HOLIDAY' | 'SCHOOL_EVENT' | 'EXAM' | 'MEETING' | 'OTHER';

  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime?: string;

  @IsOptional()
  @IsBoolean()
  isAllDay?: boolean;
}
