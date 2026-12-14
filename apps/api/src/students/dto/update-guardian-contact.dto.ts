import { PickType } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';
import { CreateStudentDto } from './create-student.dto.js';

export class UpdateGuardianContactDto extends PickType(CreateStudentDto, [
  'guardianFirstName', 'guardianLastName', 'guardianPhone', 'guardianEmail',
] as const) {
  @IsDateString()
  expectedUpdatedAt!: string;
}
