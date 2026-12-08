import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class RecordFeePaymentDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsIn(['CASH', 'CHEQUE', 'BANK_TRANSFER', 'UPI_MANUAL', 'OTHER'])
  method!: 'CASH' | 'CHEQUE' | 'BANK_TRANSFER' | 'UPI_MANUAL' | 'OTHER';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  referenceNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
