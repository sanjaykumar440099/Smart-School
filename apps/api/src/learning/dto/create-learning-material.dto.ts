import { IsOptional, IsString, IsUrl, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateLearningMaterialDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  titleHi?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  descriptionHi?: string;

  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  sectionId!: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsUrl({ protocols: ['https'], require_protocol: true, require_tld: true })
  @MaxLength(2048)
  resourceUrl!: string;
}
