export interface Slot {
  entryId?: string;
  periodId?: string;
  academicYearId?: string;
  sectionId?: string;
  subjectId?: string;
  className?: string;
  section?: string;
  subject?: string;
  room?: string;
  startTime: string;
  endTime: string;
  status: string;
  type: string;
  substitution?: boolean;
  remarks?: string;
  exam?: string;
  reason?: string;
}
export interface Day {
  date: string;
  timezone: string;
  holiday: boolean;
  periods: Slot[];
  current: Slot | null;
  next: Slot | null;
  completed: Slot[];
  upcoming: Slot[];
  substitutions: Slot[];
  free: Slot[];
  breaks: Slot[];
  teachingPeriods: number;
  teachingMinutes: number;
}
export interface Week {
  days: Day[];
  workload: { weeklyMinutes: number; weeklyPeriods: number };
}
export function shift(key: string, n: number) {
  return new Date(Date.parse(key) + 86400000 * n).toISOString().slice(0, 10);
}
