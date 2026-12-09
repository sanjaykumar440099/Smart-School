import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateInventoryItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sku?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  unit!: string;

  @IsInt()
  @Min(0)
  @Max(1000000)
  reorderLevel!: number;
}
