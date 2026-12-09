import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateTransportVehicleDto {
  @IsString()
  @MinLength(4)
  @MaxLength(24)
  registrationNumber!: string;

  @IsIn(['BUS', 'VAN', 'OTHER'])
  vehicleType!: 'BUS' | 'VAN' | 'OTHER';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  make?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;

  @IsInt()
  @Min(1)
  @Max(100)
  capacity!: number;
}
