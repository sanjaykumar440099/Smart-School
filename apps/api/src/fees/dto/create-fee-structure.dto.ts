import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsDateString, IsInt, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from 'class-validator';

export class FeeInstallmentInputDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  installmentNumber!: number;

  @IsString()
  @MaxLength(80)
  label!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsDateString()
  dueDate!: string;
}

export class CreateFeeStructureDto {
  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  categoryId!: string;

  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @IsString()
  @MaxLength(120)
  name!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  totalAmount!: number;

  @ArrayMinSize(1)
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => FeeInstallmentInputDto)
  installments!: FeeInstallmentInputDto[];
}
