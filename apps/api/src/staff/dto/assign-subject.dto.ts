import { IsUUID } from 'class-validator';

export class AssignSubjectDto {
  @IsUUID()
  subjectId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsUUID()
  sectionId!: string;
}
