import { IsDateString, IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateExaminationDto {
  @IsUUID()
  academicYearId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsIn(['UNIT_TEST', 'MID_TERM', 'FINAL', 'PRACTICAL', 'OTHER'])
  type!: 'UNIT_TEST' | 'MID_TERM' | 'FINAL' | 'PRACTICAL' | 'OTHER';

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;
}
