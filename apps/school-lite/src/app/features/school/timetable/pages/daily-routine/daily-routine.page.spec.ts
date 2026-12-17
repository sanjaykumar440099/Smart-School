import { describe, it, expect } from 'vitest';
import { DailyRoutinePage } from './daily-routine.page';
import { after } from '../../models/schedule';
it('prevents wrapping into tomorrow', () => expect(after('23:45', 30)).toBe(''));
it('adds period duration', () => expect(after('08:15', 45)).toBe('09:00'));
