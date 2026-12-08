import { IsBoolean } from 'class-validator';

export class UpdateSchoolModuleDto {
  @IsBoolean()
  enabled!: boolean;
}
