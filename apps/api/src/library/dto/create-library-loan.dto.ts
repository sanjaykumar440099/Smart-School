import { IsDateString, IsUUID } from 'class-validator';

export class CreateLibraryLoanDto {
  @IsUUID()
  studentId!: string;

  @IsUUID()
  copyId!: string;

  @IsDateString()
  dueDate!: string;
}
