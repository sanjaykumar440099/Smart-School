import { describe, it, expect } from 'vitest';
import { checkInWindow, defaultPolicy, schoolDay, workingDay, onCampus } from './teacher-window.js';

describe('School check-in in India', () => {
  const policy = { ...defaultPolicy, enabled: true };
  const at = (clock: string) => new Date('2026-12-30T' + clock + '+05:30');
  it('is disabled until configured', () =>
    expect(checkInWindow(at('08:05'), defaultPolicy).open).toBe(false));
  it('uses an inclusive start and exclusive end', () => {
    expect(checkInWindow(at('07:59'), policy).open).toBe(false);
    expect(checkInWindow(at('08:00'), policy).open).toBe(true);
    expect(checkInWindow(at('08:29:59'), policy).open).toBe(true);
    expect(checkInWindow(at('08:30'), policy).open).toBe(false);
  });
  it('limits an exception to its exact expiry', () => {
    const until = at('09:00');
    expect(checkInWindow(at('08:45'), defaultPolicy, until).open).toBe(true);
    expect(checkInWindow(until, policy, until).open).toBe(false);
  });
  it('changes day at IST midnight and rejects overnight settings', () => {
    expect(schoolDay(new Date('2026-12-29T18:30:00Z'))).toBe('2026-12-30');
    expect(() => checkInWindow(at('23:50'), { ...policy, startTime: '23:45' })).toThrow();
  });
});

it('uses active routines, weekday defaults and school closures', () => {
  const sat = new Date('2026-12-26');
  expect(workingDay(sat, [], false)).toBe(false);
  expect(workingDay(sat, [{ workingDays: [6] }], false)).toBe(true);
  expect(workingDay(sat, [{ workingDays: [6] }], true)).toBe(false);
  expect(workingDay(new Date('2026-12-28'), [], false)).toBe(true);
});
it('includes GPS uncertainty and rejects missing campus, stale and distant positions', () => {
  const now = new Date();
  const school = { campusLat: 26, campusLng: 80 };
  const fix = { lat: 26.001, lng: 80, accuracy: 10, timestamp: +now };
  expect(onCampus(now, school, fix)).toBe(true);
  expect(onCampus(now, school, { ...fix, accuracy: 50 })).toBe(false);
  expect(onCampus(now, null, fix)).toBe(false);
  expect(onCampus(now, school, { ...fix, timestamp: +now - 61000 })).toBe(false);
});
