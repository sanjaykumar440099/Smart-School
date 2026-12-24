import { Type } from 'class-transformer';
import {

  IsInt,
  Max,
  Min,
  IsUUID,
  IsIn,
  IsArray,
  IsOptional,
  ArrayMaxSize,
  ArrayMinSize,
  Matches,
  ValidateNested,
  MaxLength,
  IsBoolean,
  ArrayUnique,
  IsDateString,
} from 'class-validator';
import { ApiProperty as P, ApiPropertyOptional as O } from '@nestjs/swagger';
const period = /^\d{4}-(0[1-9]|1[0-2])$/;
class Year {
  @P() @IsUUID() year!: string;
}
class Person extends Year {
  @P() @IsUUID() student!: string;
}
class Range extends Person {
  @P() @IsIn(['ACADEMIC', 'TRANSPORT', 'ALL']) scope!: string;
  @P({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(36)
  @Matches(period, { each: true })
  months!: string[];
}
export class Tender extends Range {
  @P() @IsInt() @Min(1) @Max(2000000000) amount!: number;
  @P() @IsUUID() key!: string;
  @P()
  @IsIn(['CASH', 'BANK_TRANSFER', 'CHEQUE', 'UPI', 'ONLINE'])
  method!: string;
  @O() @IsOptional() @MaxLength(100) reference?: string;
  @O() @IsOptional() @MaxLength(250) note?: string;
  @P() @IsDateString({ strict: true }) @MaxLength(10) date!: string;
}
export class Discount extends Range {
  @P() @IsIn(['FIXED', 'PERCENT', 'WAIVE', 'REMOVE']) kind!: string;
  @P() @IsInt() @Min(0) @Max(2000000000) value!: number;
  @P() @Matches(/\S/) @MaxLength(300) reason!: string;
  @P({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @MaxLength(100, { each: true })
  components!: string[];
}
class Head {
  @P() @Matches(/\S/) @MaxLength(90) name!: string;
  @P() @IsInt() @Min(1) @Max(100000000) amount!: number;
  @P() @IsIn(['MONTHLY', 'ONCE', 'YEARLY', 'SELECTED']) frequency!: string;
  @P() @IsIn(['ALL', 'NEW', 'EXISTING']) audience!: string;
  @P({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @Matches(period, { each: true })
  months!: string[];
}
export class Plan extends Year {
  @P() @IsUUID() classId!: string;
  @O() @IsOptional() @IsUUID() sectionId?: string;
  @P() @Matches(period) effective!: string;
  @P({ type: [Head] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => Head)
  heads!: Head[];
}
export class Reminder extends Year {
  @P({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  students!: string[];
}
export class Preferences {
  @P() @IsBoolean() enabled!: boolean;
  @P() @IsInt() @Min(1) @Max(28) dueDay!: number;
  @P() @IsInt() @Min(0) @Max(28) before!: number;
  @P() @IsInt() @Min(0) @Max(28) after!: number;
}
