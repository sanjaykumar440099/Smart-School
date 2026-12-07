import { IsString, MaxLength, MinLength } from 'class-validator';

export class RefreshDto {
  @IsString()
  @MinLength(48)
  @MaxLength(256)
  refreshToken!: string;
}
