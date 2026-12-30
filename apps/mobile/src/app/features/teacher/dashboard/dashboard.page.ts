import type { CheckInState } from '../teacher-api.service';
import { ScheduleSummaryComponent } from '../timetable/components/schedule-summary/schedule-summary.component';
import { ChangeDetectionStrategy, Component, inject, signal, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { IonIcon } from '@ionic/angular';
import { calendarOutline, bookOutline, ribbonOutline, megaphoneOutline } from 'ionicons/icons';
import { TimetableService } from '../timetable/services/timetable.service';
@Component({
  providers: [TimetableService],
  selector: 'teacher-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScheduleSummaryComponent, TranslatePipe, RouterLink, IonIcon],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  readonly check = signal<CheckInState | null>(null);
  readonly checking = signal(false);
  readonly failed = signal(false);
  text(en: string, hi: string) {
    return this.locale.language() === 'hi' ? hi : en;
  }
  clock(date: string) {
    return new Intl.DateTimeFormat(this.locale.language() === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(date));
  }
  constructor() {
    const refresh = () => {
      if (!document.hidden) void this.refreshCheck();
    };
    const timer = setInterval(() => {
      if (this.failed()) return;
      if (
        !this.check()?.record ||
        this.check()?.date !==
          new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
      )
        refresh();
    }, 60000);
    document.addEventListener('visibilitychange', refresh);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    });
    refresh();
  }
  async refreshCheck(mark = false) {
    if (this.checking() || (mark && (!this.check()?.open || this.check()?.record))) return;
    this.checking.set(true);
    try {
      this.check.set(await this.api.checkIn(mark));
      this.failed.set(false);
    } catch {
      this.failed.set(true);
      this.check.set(null);
    } finally {
      this.checking.set(false);
    }
  }
  readonly now = new Date();
  readonly links = [
    { key: 'attendance', icon: calendarOutline },
    { key: 'homework', icon: bookOutline },
    { key: 'examinations', icon: ribbonOutline },
    { key: 'notifications', icon: megaphoneOutline },
  ];
}
