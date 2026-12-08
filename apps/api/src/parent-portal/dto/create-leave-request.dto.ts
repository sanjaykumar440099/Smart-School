import { IsDateString, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateLeaveRequestDto {
  @IsUUID()
  studentId!: string;

  @IsDateString()
  fromDate!: string;

  @IsDateString()
  toDate!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  reason!: string;
}
