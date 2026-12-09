import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CreateInventoryMovementDto {
  @IsUUID()
  itemId!: string;

  @IsUUID()
  locationId!: string;

  @IsIn(['RECEIPT', 'ISSUE', 'ADJUSTMENT'])
  movementType!: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT';

  @IsInt()
  @Min(-1000000)
  @Max(1000000)
  quantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
