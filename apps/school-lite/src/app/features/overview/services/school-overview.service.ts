import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, map, of } from 'rxjs';

interface Summary {
  students: { active: number };
  staff: { active: number };
  attendance: { rate: number | null };
  fees: { outstanding: number };
}
interface AttendanceRow { date: string; PRESENT: number; LATE: number; ABSENT: number }
interface Notice { titleHi?: string | null; id: string; title: string; createdAt: string }

function localDate(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

@Injectable({ providedIn: 'root' })
export class SchoolOverviewService {
  private readonly http = inject(HttpClient);
  load() {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 6);
    const to = localDate(now);
    const base = '/api/v1/school';
    return forkJoin({
      summary: this.http.get<Summary>(base + '/analytics', { params: {
        from: localDate(new Date(now.getFullYear(), now.getMonth(), 1)), to,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      } }).pipe(catchError(() => of(null))),
      trend: this.http.get<{ rows: AttendanceRow[] }>(base + '/attendance/reports', {
        params: { kind: 'STUDENT', from: localDate(weekStart), to },
      }).pipe(map(({ rows }) => rows.map(row => {
        const eligible = row.PRESENT + row.LATE + row.ABSENT;
        return { date: row.date, rate: eligible ? Math.round(100 * (row.PRESENT + row.LATE) / eligible) : null };
      })), catchError(() => of(null))),
      notices: this.http.get<{ items: Notice[] }>(base + '/communications/notifications')
        .pipe(map(response => response.items.slice(0, 5)), catchError(() => of(null))),
    });
  }
}

