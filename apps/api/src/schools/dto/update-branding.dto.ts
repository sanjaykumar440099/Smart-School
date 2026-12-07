import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export class UpdateBrandingDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  browserTitle?: string;

  @IsOptional()
  @Matches(HEX_COLOR)
  primaryColor?: string;

  @IsOptional()
  @Matches(HEX_COLOR)
  secondaryColor?: string;

  @IsOptional()
  @Matches(HEX_COLOR)
  accentColor?: string;

  @IsOptional()
  @Matches(HEX_COLOR)
  backgroundColor?: string;

  @IsOptional()
  @Matches(HEX_COLOR)
  headerColor?: string;

  @IsOptional()
  @Matches(HEX_COLOR)
  sidebarColor?: string;

  @IsOptional()
  @IsIn(['LIGHT', 'DARK'])
  themeMode?: 'LIGHT' | 'DARK';

  @IsOptional()
  @IsIn(['EN', 'HI'])
  defaultLanguage?: 'EN' | 'HI';

  @IsOptional()
  @IsIn(['system', 'inter', 'roboto', 'noto-sans'])
  approvedFont?: string;

  @IsOptional()
  @IsIn(['standard', 'centered', 'split'])
  loginPageVariant?: string;
}
