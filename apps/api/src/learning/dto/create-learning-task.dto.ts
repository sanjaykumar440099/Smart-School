import { IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateLearningTaskDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  titleHi?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  instructionsHi?: string;

  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  sectionId!: string;

  @IsUUID()
  subjectId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  instructions!: string;

  @IsIn(['HOMEWORK', 'ASSIGNMENT', 'PROJECT', 'READING'])
  type!: 'HOMEWORK' | 'ASSIGNMENT' | 'PROJECT' | 'READING';

  @IsDateString()
  dueDate!: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10000)
  maximumScore?: number;
}
