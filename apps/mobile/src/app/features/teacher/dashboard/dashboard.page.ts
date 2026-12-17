import { ChangeDetectionStrategy, Component, inject, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { IonIcon } from '@ionic/angular';
import { calendarOutline, bookOutline, ribbonOutline, megaphoneOutline } from 'ionicons/icons';
@Component({
  selector: 'teacher-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, IonIcon],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  readonly now = new Date();
  readonly links = [
    { key: 'attendance', icon: calendarOutline },
    { key: 'homework', icon: bookOutline },
    { key: 'examinations', icon: ribbonOutline },
    { key: 'notifications', icon: megaphoneOutline },
  ];
}
