export interface Named {
  id: string;
  name: string;
}
export interface Year extends Named {
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}
export interface Section extends Named {
  schoolClass: Named;
}
export interface Staff {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
}
export interface Mapping {
  id: string;
  sectionId: string;
  subject: Named;
  subjectId: string;
  staffMemberId: string;
  academicYearId: string;
}
export interface Period extends Named {
  dayOfWeek?: number;
  displayOrder: number;
  type: string;
  startTime: string;
  endTime: string;
}
export interface Routine extends Named {
  academicYearId: string;
  timezone: string;
  startTime: string;
  endTime: string;
  workingDays: number[];
  effectiveFrom: string;
  effectiveTo: string;
  periods: Period[];
}
export interface Entry {
  id: string;
  dayOfWeek: number;
  periodId: string;
  assignmentId: string;
  room?: string;
  remarks?: string;
}
export interface Plan extends Named {
  sectionId: string;
  routineId: string;
  version: number;
  status: string;
  effectiveFrom: string;
  effectiveTo: string;
  entries: Entry[];
}
export interface Cover {
  id: string;
  entryId: string;
  date: string;
  reason: string;
  substituteTeacherId: string;
}
export interface Catalog {
  years: Year[];
  sections: Section[];
  assignments: Mapping[];
  staff: Staff[];
  routines: Routine[];
  plans: Plan[];
  substitutions: Cover[];
  absences: { attendanceDate: string; staffMemberId: string }[];
  holidays: { startDate: string; endDate: string; sectionId: string | null }[];
}
export interface Day {
  date: string;
  teachingMinutes: number;
  teachingPeriods: number;
  periods: {
    subject: string;
    section: string;
    className: string;
    room: string;
    type: string;
    startTime: string;
    endTime: string;
    status: string;
    substitution: boolean;
  }[];
}
export interface Week {
  days: Day[];
  workload: { weeklyMinutes: number; weeklyPeriods: number };
}
export const weekdays = [1, 2, 3, 4, 5, 6, 7];
export const kinds = [
  'ASSEMBLY',
  'TEACHING',
  'SHORT_BREAK',
  'LUNCH_BREAK',
  'SPORTS',
  'ACTIVITY',
  'FREE_PERIOD',
  'OTHER',
];
export function daySlots(r: Routine, d: number) {
  const own = r.periods.filter((p) => p.dayOfWeek === d);
  return (own.length ? own : r.periods.filter((p) => !p.dayOfWeek)).sort(
    (a, b) => a.displayOrder - b.displayOrder,
  );
}
export const lesson = (p: Period) => ['TEACHING', 'SPORTS', 'ACTIVITY', 'OTHER'].includes(p.type);
export const overlap = (a: Period, b: Period) => a.startTime < b.endTime && b.startTime < a.endTime;
export function after(t: string, n: number) {
  const m = Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + Number(n);
  return m >= 1440 || m < 0 || !Number.isFinite(m)
    ? ''
    : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
export function localDate(tz = 'Asia/Kolkata') {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(new Date());
}
export const short = (key: string) => key.slice(0, 10);
