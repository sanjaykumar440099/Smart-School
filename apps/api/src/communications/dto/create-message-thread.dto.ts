import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateMessageThreadDto {
  @IsUUID()
  guardianId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  subject!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(4000)
  message!: string;
}
