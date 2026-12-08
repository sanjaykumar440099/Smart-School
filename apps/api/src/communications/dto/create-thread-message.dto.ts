import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateThreadMessageDto {
  @IsString()
  @MinLength(2)
  @MaxLength(4000)
  body!: string;
}
