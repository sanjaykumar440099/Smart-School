import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class CreateFeeAdjustmentDto {
  @IsIn(['CHARGE', 'CREDIT'])
  direction!: 'CHARGE' | 'CREDIT';

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}
