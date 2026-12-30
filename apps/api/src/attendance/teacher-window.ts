import { BadRequestException } from '@nestjs/common';
import { IsNumber, IsBoolean, IsInt, IsUUID, Matches, Max, Min } from 'class-validator';

export class CheckInPolicyDto {
  @IsBoolean() enabled!: boolean;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime!: string;
  @IsInt() @Min(1) @Max(240) minutes!: number;
}
export class CheckInExtensionDto {
  @IsUUID() staffMemberId!: string;
  @IsInt() @Min(0) @Max(120) minutes!: number;
}
export const defaultPolicy = { enabled: false, startTime: '08:00', minutes: 30 };

export function schoolDay(now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export function checkInWindow(now: Date, policy: CheckInPolicyDto, extension?: Date) {
  const date = schoolDay(now);
  const midnight = Date.parse(date + 'T00:00:00+05:30');
  const start = Date.parse(date + 'T' + policy.startTime + ':00+05:30');
  const end = start + policy.minutes * 60000;
  if (end > midnight + 86400000) throw new BadRequestException('Check-in must end by midnight.');
  const extended = !!extension && now < extension && +extension <= midnight + 86400000;
  const regular = policy.enabled && +now >= start && +now < end;
  return {
    date,
    open: regular || extended,
    startsAt: policy.enabled ? new Date(start) : null,
    closesAt:
      extended || policy.enabled
        ? new Date(Math.max(extended ? +extension : 0, policy.enabled && (!extended || regular) ? end : 0))
        : null,
    extended,
  };
}

export class CampusFixDto {
  @IsNumber() @Min(-90) @Max(90) lat!: number;
  @IsNumber() @Min(-180) @Max(180) lng!: number;
  @IsNumber() @Min(0.01) @Max(50) accuracy!: number;
  @IsInt() timestamp!: number;
}

export function onCampus(
  now: Date,
  campus: { campusLat: number | null; campusLng: number | null } | null,
  fix?: CampusFixDto,
) {
  if (
    !fix ||
    campus?.campusLat == null ||
    campus.campusLng == null ||
    !Number.isSafeInteger(fix.timestamp) ||
    +now - fix.timestamp > 60000 ||
    fix.timestamp > +now + 5000 ||
    !(fix.accuracy > 0 && fix.accuracy <= 50) ||
    Math.abs(fix.lat) > 90 ||
    Math.abs(fix.lng) > 180
  )
    return false;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((fix.lat - campus.campusLat) * rad) / 2) ** 2 +
    Math.cos(fix.lat * rad) *
      Math.cos(campus.campusLat * rad) *
      Math.sin(((fix.lng - campus.campusLng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h)) + fix.accuracy <= 150;
}

export function workingDay(day: Date, routines: { workingDays: number[] }[], holiday: boolean) {
  const weekday = day.getUTCDay() || 7;
  return !holiday && (routines.length ? routines.some((r) => r.workingDays.includes(weekday)) : weekday <= 5);
}
