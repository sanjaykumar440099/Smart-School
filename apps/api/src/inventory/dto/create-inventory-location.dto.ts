import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateInventoryLocationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;
}
