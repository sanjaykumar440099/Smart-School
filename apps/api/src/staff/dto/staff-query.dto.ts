import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class StaffQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(['TEACHING', 'NON_TEACHING'])
  type?: 'TEACHING' | 'NON_TEACHING';

  @IsOptional()
  @IsIn(['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'RESIGNED'])
  status?: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE' | 'RESIGNED';
}
