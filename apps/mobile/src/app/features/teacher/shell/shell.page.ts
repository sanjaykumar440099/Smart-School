import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import {ActivatedRoute, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonSkeletonText } from '@ionic/angular';
import {
  homeOutline,
  peopleOutline,
  calendarOutline,
  bookOutline,
  gridOutline,
  notificationsOutline,
} from 'ionicons/icons';
import { TeacherApi } from '../teacher-api.service';
@Component({
  selector: 'teacher-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    RouterLink,
    RouterOutlet,
    RouterLinkActive,
    IonContent,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
  ],
  templateUrl: './shell.page.html',
  styleUrl: './shell.page.scss',
  providers: [TeacherStore, TeacherApi],
})
export class ShellPage {
  readonly store = inject(TeacherStore);
  private route = inject(ActivatedRoute);
  readonly api = this.store.api;
  readonly locale = this.store.locale;

  readonly tabs = [
    { key: 'home', url: '/teacher', icon: homeOutline },
    { key: 'classes', url: '/teacher/classes', icon: peopleOutline },
    { key: 'attendance', url: '/teacher/attendance', icon: calendarOutline },
    { key: 'homework', url: '/teacher/homework', icon: bookOutline },
    { key: 'more', url: '/teacher/settings', icon: gridOutline },
  ];
  readonly bell = notificationsOutline;
  ngOnInit() {
    const assignment=this.route.snapshot.queryParamMap.get('assignment');
    if(assignment)this.store.selected.set(assignment);
    void this.store.init();
  }
  async pull(event: CustomEvent) {
    try {
      await this.store.refresh();
    } finally {
      event.detail.complete();
    }
  }
}
