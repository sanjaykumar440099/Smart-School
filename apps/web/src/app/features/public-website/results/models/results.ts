export interface Section {
  id: string;
  name: string;
  schoolClass: { id: string; name: string; sortOrder: number };
}
export interface Exam {
  id: string;
  name: string;
  nameHi: string;
  year: { id: string; name: string };
  sections: Section[];
}
export interface Options {
  exams: Exam[];
  heading: string;
  headingHi: string;
  menu: boolean;
  alert: string;
  alertHi: string;
}
export interface Child {
  id: string;
  firstName: string;
  lastName: string;
}
export interface Lookup {
  yearId: string;
  examId: string;
  classId: string;
  sectionId: string;
  identifier: string;
  studentId: string;
  language: 'hi' | 'en';
}
export type Marksheet =
  | { withheld: true }
  | { withheld?: false; html: string; download: boolean; print: boolean; filename: string };
export interface Verification {
  school: string;
  year: string;
  exam: string;
  reference: string;
  issued: string;
  authentic: boolean;
}
