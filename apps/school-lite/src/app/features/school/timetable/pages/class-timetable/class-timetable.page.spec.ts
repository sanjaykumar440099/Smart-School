import { describe, it, expect } from 'vitest';
import { ClassTimetablePage } from './class-timetable.page';
import { overlap, Period } from '../../models/schedule';
it('allows adjacent slots but rejects partial overlap', () => {
  const a = { startTime: '09:00', endTime: '10:00' } as Period;
  expect(overlap(a, { ...a, startTime: '10:00', endTime: '11:00' })).toBe(false);
  expect(overlap(a, { ...a, startTime: '09:59' })).toBe(true);
});
