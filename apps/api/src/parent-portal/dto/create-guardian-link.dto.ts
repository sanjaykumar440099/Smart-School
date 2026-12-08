import { IsUUID } from 'class-validator';

export class CreateGuardianLinkDto {
  @IsUUID()
  guardianId!: string;

  @IsUUID()
  parentUserId!: string;
}
