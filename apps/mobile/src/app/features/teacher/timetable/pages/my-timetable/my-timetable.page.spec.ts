import { describe, it, expect } from 'vitest';
import { MyTimetablePage } from './my-timetable.page';
import { shift } from '../../models/timetable';
it('navigates weeks across year boundaries', () => expect(shift('2026-12-29', 7)).toBe('2027-01-05'));
