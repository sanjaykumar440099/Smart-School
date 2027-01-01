import { IsUUID, IsBoolean, IsDateString, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateAcademicYearDto {
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  name!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsBoolean()
  isCurrent = false;
  @IsOptional() @IsUUID() sourceYearId?:string;
  @IsOptional() @IsBoolean() copyCapacity?:boolean;
}
