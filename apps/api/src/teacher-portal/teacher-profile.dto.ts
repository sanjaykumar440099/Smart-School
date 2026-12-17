import { IsString, MaxLength, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
export class TeacherProfileDto {
  @ApiProperty({ maxLength: 160 })
  @IsString()
  @Matches(/\S/)
  @MaxLength(160)
  displayName!: string;
}
