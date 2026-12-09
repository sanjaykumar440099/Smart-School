import { IsBoolean } from 'class-validator';

export class UpdateScheduledReportDto {
  @IsBoolean()
  isActive!: boolean;
}
