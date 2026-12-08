import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateSubjectDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{2,24}$/)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;
}
