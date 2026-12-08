import { IsIn } from 'class-validator';

export class UpdateThreadStatusDto {
  @IsIn(['OPEN', 'CLOSED'])
  status!: 'OPEN' | 'CLOSED';
}
