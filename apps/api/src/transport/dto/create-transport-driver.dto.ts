import { IsDateString, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateTransportDriverDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  employeeNumber!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;

  @IsString()
  @MinLength(7)
  @MaxLength(24)
  phone!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(64)
  licenseNumber!: string;

  @IsDateString()
  licenseExpiresOn!: string;
}
