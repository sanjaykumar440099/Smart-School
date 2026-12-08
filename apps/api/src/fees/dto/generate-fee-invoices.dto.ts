import { Type } from 'class-transformer';
import { IsInt, IsUUID, Min } from 'class-validator';

export class GenerateFeeInvoicesDto {
  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  sectionId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  installmentNumber!: number;
}
