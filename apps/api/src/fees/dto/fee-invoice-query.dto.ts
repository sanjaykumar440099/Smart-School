import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class FeeInvoiceQueryDto {
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @IsOptional()
  @IsIn(['ISSUED', 'PARTIALLY_PAID', 'PAID', 'PENDING', 'OVERDUE', 'CANCELLED'])
  status?: 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'PENDING' | 'OVERDUE' | 'CANCELLED';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25;
}
