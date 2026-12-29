import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateSchoolModuleDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsBoolean()
  grantAdminMenus?: boolean;
}
