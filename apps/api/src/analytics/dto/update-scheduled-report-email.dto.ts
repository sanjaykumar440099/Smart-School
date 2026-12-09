import { IsBoolean } from 'class-validator';

export class UpdateScheduledReportEmailDto {
  @IsBoolean()
  emailDeliveryEnabled!: boolean;
}
