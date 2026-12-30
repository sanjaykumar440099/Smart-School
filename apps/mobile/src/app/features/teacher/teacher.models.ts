export interface Scope {
  academicYearId: string;
  sectionId: string;
  subjectId: string;
}
export interface Assignment extends Scope {
  id: string;
  academicYear: { name: string; isCurrent: boolean };
  section: { name: string; schoolClass: { name: string } };
  subject: { name: string; code: string };
}
export interface Overview {
  teacher: { displayName?: string; firstName: string; lastName: string; email: string };
  assignments: Assignment[];
  academicYear: { id: string; name: string } | null;
}
export type Attendance = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
export type Review = 'PENDING' | 'SUBMITTED' | 'LATE' | 'MISSING' | 'EXCUSED';
export type Result = 'SCORED' | 'ABSENT' | 'EXCUSED';
export interface Student {
  id: string;
  firstName: string;
  lastName: string;
  admissionNumber: string;
  note?: string;
}
export interface RegisterRow extends Student {
  markedAt?: string | null;
  status: Attendance | null;
}
export interface Submission extends Student {
  status: Review;
  score: number | null;
  feedback: string;
  answerText: string | null;
}
export interface Mark extends Student {
  status: Result | null;
  marks: number | null;
}
export interface Translation {
  title?: string;
  body?: string;
  instructions?: string;
  description?: string;
}
export interface Draft extends Scope {
  title: string;
  instructions: string;
  type: string;
  dueDate: string;
  maximumScore: number | null;
  titleHi?: string;
  instructionsHi?: string;
}
export interface Task extends Draft {
  id: string;
  canEdit: boolean;
  status: 'DRAFT' | 'PUBLISHED' | 'CLOSED';
  translations?: Translation[];
}
export interface Exam {
  id: string;
  sectionId: string;
  subjectId: string;
  examDate: string;
  startTime: string;
  maximumMarks: number;
  examination: { name: string; academicYearId: string };
}
export interface Article {
  id: string;
  title: string;
  titleHi?: string;
  body?: string;
  bodyHi?: string;
  startDate?: string;
  createdAt?: string;
  publishedAt?: string;
  description?: string;
  resourceUrl?: string;
  translations?: Translation[];
}
export interface Bulletin {
  notifications: Article[];
  announcements: Article[];
  events: Article[];
}
export function localDay(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function assignmentName(a: Assignment) {
  return [a.section.schoolClass.name, a.section.name, '·', a.subject.name, '·', a.academicYear.name].join(
    ' ',
  );
}
