import { localDateString, shiftDate } from './analytics.js';

export type ScheduledReportFrequency = 'WEEKLY' | 'MONTHLY';

export interface ScheduledReportRule {
  frequency: ScheduledReportFrequency;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  timeOfDay: string;
  timezone: string;
}

export function nextScheduledReportAt(rule: ScheduledReportRule, after: Date): Date {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(rule.timeOfDay)) throw new Error('Invalid report schedule time.');
  if (rule.frequency === 'WEEKLY' && (rule.dayOfWeek === null || rule.dayOfWeek < 0 || rule.dayOfWeek > 6)) {
    throw new Error('A weekly report schedule requires a valid weekday.');
  }
  if (rule.frequency === 'MONTHLY' && (rule.dayOfMonth === null || rule.dayOfMonth < 1 || rule.dayOfMonth > 28)) {
    throw new Error('A monthly report schedule requires a day from 1 through 28.');
  }

  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: rule.timezone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
  } catch {
    throw new Error('Provide a valid time zone for the report schedule.');
  }

  const firstDate = localDateString(after, rule.timezone);
  for (let offset = 0; offset <= 40; offset += 1) {
    const date = shiftDate(firstDate, offset);
    const calendarDate = new Date(`${date}T00:00:00.000Z`);
    if (rule.frequency === 'WEEKLY' && calendarDate.getUTCDay() !== rule.dayOfWeek) continue;
    if (rule.frequency === 'MONTHLY' && calendarDate.getUTCDate() !== rule.dayOfMonth) continue;

    const candidate = instantAtLocalTime(date, rule.timeOfDay, formatter);
    if (candidate.getTime() > after.getTime()) return candidate;
  }
  throw new Error('Could not calculate the next report run time.');
}

function instantAtLocalTime(dateText: string, timeText: string, formatter: Intl.DateTimeFormat): Date {
  const [year, month, day] = dateText.split('-').map(Number);
  const [hour, minute] = timeText.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(({ type, value }) => [type, value]));
    const represented = Date.UTC(Number(parts['year']), Number(parts['month']) - 1, Number(parts['day']), Number(parts['hour']), Number(parts['minute']), Number(parts['second']));
    guess += target - represented;
  }
  return new Date(guess);
}
