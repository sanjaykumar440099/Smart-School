import { IsIn } from 'class-validator';

export class UpdateTransportVehicleStatusDto {
  @IsIn(['ACTIVE', 'MAINTENANCE', 'RETIRED'])
  status!: 'ACTIVE' | 'MAINTENANCE' | 'RETIRED';
}

export class UpdateTransportDriverStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE'])
  status!: 'ACTIVE' | 'INACTIVE';
}

export class UpdateTransportRouteStatusDto {
  @IsIn(['ACTIVE', 'INACTIVE'])
  status!: 'ACTIVE' | 'INACTIVE';
}
