import { IsIn } from 'class-validator';

export class UpdateLibraryCopyStatusDto {
  @IsIn(['AVAILABLE', 'LOST', 'REPAIR'])
  status!: 'AVAILABLE' | 'LOST' | 'REPAIR';
}
