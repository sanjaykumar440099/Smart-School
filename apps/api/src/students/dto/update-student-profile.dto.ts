import { PickType } from '@nestjs/swagger';
import { IsDateString, Matches } from 'class-validator';
import { CreateStudentDto } from './create-student.dto.js';

export class UpdateStudentProfileDto extends PickType(CreateStudentDto, [
  'firstName', 'middleName', 'lastName', 'gender',
] as const) {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateOfBirth!: string;

  @IsDateString()
  expectedUpdatedAt!: string;
}
