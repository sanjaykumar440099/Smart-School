import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty as P, ApiPropertyOptional as O } from '@nestjs/swagger';
class Identity {
  @O() @IsOptional() @IsUUID() id?: string;
  @P() @IsBoolean() active!: boolean;
}
class Photograph extends Identity {
  @O()
  @IsOptional()
  @IsString()
  @MaxLength(360000)
  @Matches(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)
  photo?: string;
}
export class BusInput extends Photograph {
  @P() @Matches(/\S/) @MaxLength(32) busNumber!: string;
  @P() @Matches(/^[\w -]{4,24}$/) registrationNumber!: string;
  @P() @IsIn(['BUS', 'MINI_BUS', 'VAN', 'OTHER', 'CAR']) vehicleType!:
    'BUS' | 'MINI_BUS' | 'VAN' | 'OTHER' | 'CAR';
  @P() @IsInt() @Min(1) @Max(500) capacity!: number;
  @O() @IsOptional() @IsUUID() driverId?: string;
  @O() @IsOptional() @IsUUID() routeId?: string;
  @O() @IsOptional() @IsString() @MaxLength(500) remarks?: string;
}
export class EmployeeDriver extends Photograph {
  @O() @IsOptional() @IsUUID() staffId?: string;
  @O() @IsOptional() @IsUUID() busId?: string;
  @P() @Matches(/\S/) @MaxLength(80) name!: string;
  @P() @Matches(/^\d{10}$/) phone!: string;
  @P() @Matches(/\S/) @MaxLength(64) licenseNumber!: string;
  @P() @IsDateString() licenseExpiresOn!: string;
  @O() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @O() @IsOptional() @Matches(/^\d{10}$/) emergency?: string;
}
export class MapCoordinates {
  @P() @IsNumber() @Min(-90) @Max(90) lat!: number;
  @P() @IsNumber() @Min(-180) @Max(180) lng!: number;
  @O() @IsOptional() @IsIn(['en','hi']) language?: string;
}
export class Campus {
  @O() @IsOptional() @IsString() @MaxLength(512) placeId?: string;
  @O() @IsOptional() @IsString() @MaxLength(500) address?: string;
  @P() @IsNumber() @Min(-90) @Max(90) lat!: number;
  @P() @IsNumber() @Min(-180) @Max(180) lng!: number;
}
class Point extends Campus {
@O() @IsOptional() @IsInt() @Min(0) @Max(1000000) monthlyFee?: number
  @O() @IsOptional() @IsUUID() id?: string;
  @P() @Matches(/\S/) @MaxLength(120) name!: string;
  @P() @Matches(/^((?:[01]\d|2[0-3]):[0-5]\d)?$/) scheduledTime!: string;
  @O()
  @IsOptional()
  @Matches(/^((?:[01]\d|2[0-3]):[0-5]\d)?$/)
  dropTime?: string;
}
export class LoopInput extends Identity {
@O() @IsOptional() @IsInt() @Min(0) @Max(1000000) monthlyFee?: number
@O() @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) effective?:string
  @P() @Matches(/\S/) @MaxLength(120) name!: string;
  @P() @IsUUID() busId!: string;
  @P({ type: [Point] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @ValidateNested({ each: true })
  @Type(() => Point)
  stops!: Point[];
}
export class EndRide{
 @P() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) effective!:string
 @P() @IsIn(['STOP','SUSPEND']) action!:string
}
class Selection {
 @O() @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) start?:string
 @O() @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) end?:string
 @O() @IsOptional() @IsIn(['DEFAULT','CUSTOM','DISCOUNT','FREE']) mode?:string
 @O() @IsOptional() @IsInt() @Min(0) @Max(100000000) amount?:number
  @P() @IsUUID() studentId!: string;
  @P() @IsUUID() pickupStopId!: string;
  @O() @IsOptional() @IsUUID() allocationId?: string;
}
export class AllocationBatch {
  @P() @IsUUID() academicYearId!: string;
  @P() @IsUUID() routeId!: string;
  @P() @IsUUID() busId!: string;
  @P({ type: [Selection] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => Selection)
  items!: Selection[];
}
