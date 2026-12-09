import { IsUUID, MaxLength, MinLength, IsString } from 'class-validator';

export class CreateLibraryCopyDto {
  @IsUUID()
  bookId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  accessionNumber!: string;
}
