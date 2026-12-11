import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class LedgerReportQuery {
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  @IsOptional() @IsUUID() schoolId?: string;
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsIn(['Collection', 'Refund']) kind?: string;
  @IsOptional() @IsIn(['RECORDED', 'PARTIALLY_REFUNDED', 'REFUNDED']) status?: string;
  @IsOptional() @Matches(/^\d{20}:[a-f0-9-]{36}:[a-f0-9-]{36}:[CR]$/) before?: string;
}
