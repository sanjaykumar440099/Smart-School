import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import type {
  Assignment,
  Overview,
  RegisterRow,
  Submission,
  Mark,
  Task,
  Exam,
  Draft,
  Bulletin,
  Article,
} from './teacher.models';
export interface CheckInState {
  reason: 'leave' | 'closedDay' | 'noCampus' | null;
  date: string;
  open: boolean;
  extended: boolean;
  startsAt: string | null;
  closesAt: string | null;
  record: { status: string; markedAt: string } | null;
}
@Injectable()
export class TeacherApi {
  private http = inject(HttpClient);
  private request<T>(path: string, method = 'GET', body?: unknown, params?: Record<string, string>) {
    return firstValueFrom(
      this.http.request<T>(method, '/api/v1/school/teacher/' + path, { body, params }).pipe(timeout(20000)),
    );
  }
  profile(displayName: string) {
    return this.request<{ displayName: string }>('profile', 'PUT', { displayName });
  }
  changePassword(currentPassword: string, newPassword: string) {
    return firstValueFrom(
      this.http.post('/api/v1/auth/school/change-password', { currentPassword, newPassword }),
    );
  }
  async checkIn(mark = false) {
    if (!mark) return this.request<CheckInState>('check-in', 'GET');
    const { coords, timestamp } = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        maximumAge: 0,
        enableHighAccuracy: true,
        timeout: 15000,
      }),
    );
    return this.request<CheckInState>('check-in', 'POST', {
      lat: coords.latitude,
      lng: coords.longitude,
      accuracy: coords.accuracy,
      timestamp: Math.round(timestamp),
    });
  }
  overview() {
    return this.request<Overview>('overview');
  }
  register({ academicYearId, sectionId }: Assignment, date: string) {
    return this.request<{ students: RegisterRow[]; canMark: boolean }>(
      'attendance/roster',
      'GET',
      undefined,
      {
        academicYearId,
        sectionId,
        date,
      },
    );
  }
  attend(
    { academicYearId, sectionId }: Assignment,
    date: string,
    rows: RegisterRow[],
    correctionReason: string,
  ) {
    return this.request('attendance', 'POST', {
      academicYearId,
      sectionId,
      date,
      correctionReason,
      records: rows.map(({ id, status, note, markedAt }) => ({
        studentId: id,
        status,
        note,
        expectedMarkedAt: markedAt,
      })),
    });
  }
  tasks() {
    return this.request<{ tasks: Task[] }>('homework');
  }
  saveTask(body: Draft, id?: string) {
    return this.request(id ? 'homework/' + id : 'homework', id ? 'PUT' : 'POST', body);
  }
  remove(id: string) {
    return this.request('homework/' + id, 'DELETE');
  }
  publish(id: string) {
    return this.request('homework/' + id + '/publish', 'POST', {});
  }
  submissions(id: string) {
    return this.request<{ students: Submission[] }>('homework/' + id + '/submissions');
  }
  review(id: string, rows: Submission[]) {
    return this.request('homework/' + id + '/submissions', 'PUT', {
      records: rows.map(({ id, status, score, feedback }) => ({
        studentId: id,
        status,
        ...(status === 'PENDING' ? {} : { feedback }),
        ...(['SUBMITTED', 'LATE'].includes(status) && score !== null ? { score } : {}),
      })),
    });
  }
  exams() {
    return this.request<{ schedules: Exam[] }>('exams');
  }
  marks(id: string) {
    return this.request<{ students: Mark[] }>('exams/' + id + '/marks');
  }
  grade(id: string, rows: Mark[]) {
    return this.request('exams/' + id + '/marks', 'POST', {
      records: rows.map(({ id, status, marks, note }) => ({
        studentId: id,
        status,
        note,
        ...(status === 'SCORED' ? { marks } : {}),
      })),
    });
  }
  bulletin() {
    return this.request<Bulletin>('bulletin');
  }
  materials() {
    return this.request<Article[]>('materials');
  }
}
