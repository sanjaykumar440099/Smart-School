import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateAnnouncementDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  titleHi?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  bodyHi?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(10_000)
  body!: string;

  @IsIn(['SCHOOL', 'SECTION'])
  audience!: 'SCHOOL' | 'SECTION';

  @IsOptional()
  @IsUUID()
  sectionId?: string;
}
