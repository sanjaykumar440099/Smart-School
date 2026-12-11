import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(320)
  @ApiProperty({ format: 'email', example: 'admin@example.com' })
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(256)
  @ApiProperty({ format: 'password', writeOnly: true, description: 'Your account password' })
  password!: string;
}
