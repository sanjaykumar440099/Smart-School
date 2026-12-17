import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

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

export class SchoolLoginDto extends LoginDto {
  @ApiProperty({ required: false, writeOnly: true, minLength: 8, maxLength: 128 })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  @MinLength(8)
  @MaxLength(128)
  newPassword?: string;
}
export class ChangeSchoolPasswordDto{
  @ApiProperty({writeOnly:true})
  @IsString() @MinLength(1) @MaxLength(256) currentPassword!:string;
  @ApiProperty({writeOnly:true,minLength:8,maxLength:128})
  @IsString() @Matches(/\S/) @MinLength(8) @MaxLength(128) newPassword!:string;
}
