import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class RefreshDto {
  @IsString()
  @MinLength(48)
  @MaxLength(256)
  @ApiProperty({ writeOnly: true, description: 'Refresh token returned by sign-in' })
  refreshToken!: string;
}
