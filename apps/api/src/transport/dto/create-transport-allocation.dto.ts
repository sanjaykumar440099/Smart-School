import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class CreateTransportAllocationDto {
  @IsUUID()
  studentId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  routeId!: string;

  @IsUUID()
  pickupStopId!: string;

  @IsUUID()
  dropoffStopId!: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;
}
