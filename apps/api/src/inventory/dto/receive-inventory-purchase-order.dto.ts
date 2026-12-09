import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class ReceiveInventoryPurchaseOrderLineDto {
  @IsUUID()
  itemId!: string;

  @IsInt()
  @Min(1)
  @Max(100000)
  quantity!: number;
}

export class ReceiveInventoryPurchaseOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReceiveInventoryPurchaseOrderLineDto)
  lines!: ReceiveInventoryPurchaseOrderLineDto[];
}
