import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  Min,
  Max,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class TransportStopInputDto {
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) dropTime?: string;
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  scheduledTime!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}

export class PreviewRouteDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(27)
  @ValidateNested({ each: true })
  @Type(() => TransportStopInputDto)
  stops!: TransportStopInputDto[];
  @IsOptional() @IsBoolean() optimize?: boolean;
}
export class CreateTransportRouteDto {
  @IsOptional() @IsBoolean() approveRoad?: boolean;
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsUUID()
  vehicleId!: string;

  @IsUUID()
  driverId!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TransportStopInputDto)
  stops!: TransportStopInputDto[];
}
