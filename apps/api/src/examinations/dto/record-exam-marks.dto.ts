import { Type } from 'class-transformer';
import { IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class ExamMarkRecordDto {
  @IsUUID()
  studentId!: string;

  @IsIn(['SCORED', 'ABSENT', 'EXCUSED'])
  status!: 'SCORED' | 'ABSENT' | 'EXCUSED';

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  marks?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class RecordExamMarksDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamMarkRecordDto)
  records!: ExamMarkRecordDto[];
}

export class ExaminationGradeBandsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExaminationGradeBandDto)
  bands!: ExaminationGradeBandDto[];
}

export class ExaminationGradeBandDto {
  @IsString()
  @MaxLength(12)
  grade!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  minimumPercent!: number;
}
