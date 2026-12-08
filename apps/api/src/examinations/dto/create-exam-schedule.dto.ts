import { IsDateString, IsInt, IsNumber, IsString, IsUUID, Matches, Max, Min, MaxLength } from 'class-validator';

export class CreateExamScheduleDto {
  @IsUUID()
  sectionId!: string;

  @IsUUID()
  subjectId!: string;

  @IsDateString()
  examDate!: string;

  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  startTime!: string;

  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10000)
  maximumMarks!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  passingMarks!: number;
}

export class ReportCardQueryDto {
  @IsUUID()
  sectionId!: string;
}
