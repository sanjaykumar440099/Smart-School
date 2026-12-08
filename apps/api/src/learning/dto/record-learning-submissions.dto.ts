import { Type } from 'class-transformer';
import { IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class LearningSubmissionRecordDto {
  @IsUUID()
  studentId!: string;

  @IsIn(['PENDING', 'SUBMITTED', 'LATE', 'MISSING', 'EXCUSED'])
  status!: 'PENDING' | 'SUBMITTED' | 'LATE' | 'MISSING' | 'EXCUSED';

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  score?: number;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  feedback?: string;
}

export class RecordLearningSubmissionsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LearningSubmissionRecordDto)
  records!: LearningSubmissionRecordDto[];
}
