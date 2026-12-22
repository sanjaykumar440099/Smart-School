import {
  IsString,
  IsIn,
  IsInt,
  IsNumber,
  Min,
  Max,
  IsUUID,
  Matches,
  IsOptional,
  MaxLength,
  IsDateString,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
export class TripInput {
  @ApiProperty() @IsUUID() routeId!: string;
  @ApiProperty({ example: '2026-12-22' })
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d\d-\d\d$/)
  day!: string;
  @ApiProperty()
  @IsIn(['PICKUP', 'DROP', 'SPECIAL', 'EXAM', 'EDUCATIONAL'])
  direction!: string;
  @ApiProperty({ example: '07:00' }) @Matches(time) start!: string;
  @ApiProperty({ example: '08:00' }) @Matches(time) end!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vehicleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() driverId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() conductorId?: string;
}
export class Decision {
  @ApiProperty() @IsString() @MaxLength(24) status!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(450)
  note?: string;
}
export class Assignment {
  @ApiProperty() @IsUUID() staffId!: string;
  @ApiProperty() @IsUUID() routeId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() stopId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() yearId?: string;
}
export class DriverInput {
  @ApiProperty() @IsUUID() staffId!: string;
  @ApiProperty() @Matches(/^[A-Za-z0-9 -]{5,64}$/) licenseNumber!: string;
  @ApiProperty() @IsDateString({ strict: true }) licenseExpiresOn!: string;
}
export class FleetInput {
  @ApiProperty() @IsUUID() vehicleId!: string;
  @ApiProperty()
  @IsIn(['FUEL', 'MAINTENANCE', 'EXPENSE', 'DOCUMENT'])
  kind!: string;
  @ApiProperty() @IsDateString({ strict: true }) day!: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(140) label!: string;
  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99999999)
  amount!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10000)
  quantity?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999999)
  odometer?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  expiry?: string;
}
export class StopInput {
  @ApiProperty() @Matches(time) pickup!: string;
  @ApiProperty() @Matches(time) drop!: string;
  @ApiProperty() @IsInt() @Min(0) @Max(100000) fee!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;
}
export class RequestInput {
  @ApiProperty() @IsUUID() studentId!: string;
  @ApiProperty()
  @IsIn([
    'NEW',
    'CHANGE_ROUTE',
    'CHANGE_PICKUP',
    'CHANGE_DROP',
    'SUSPEND',
    'CANCEL',
    'COMPLAINT',
  ])
  kind!: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(450) message!: string;
}
export class VehicleInput {
  @ApiProperty() @IsString() @MaxLength(80) name!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(100) capacity!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  insuranceExpiry?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  permitExpiry?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  fitnessExpiry?: string;
}
export class PlanInput {
  @ApiProperty() @IsNumber() @Min(0) @Max(1000) distanceKm!: number;
  @ApiProperty() @IsInt() @Min(1) @Max(1440) minutes!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(100000) monthlyFee!: number;
}

export class PositionInput {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) lat!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) lng!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) accuracy!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(140) speed!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(360)
  heading?: number;
  @ApiProperty() @IsDateString() measuredAt!: string;
}
