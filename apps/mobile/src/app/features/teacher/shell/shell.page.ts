import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Location } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { ActivatedRoute, NavigationEnd, NavigationStart, Router, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonSkeletonText } from '@ionic/angular';
import {
  arrowBackOutline,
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
  readonly backIcon = arrowBackOutline;
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly showBack = computed(() => {
    const path = this.router.lastSuccessfulNavigation()?.finalUrl?.root.children['primary']?.segments;
    return path?.[0]?.path === 'teacher' && path.length > 1;
  });

  // Keep browser Back inside this teacher session, including after a history traversal.
  private readonly historyIds: number[] = [];
  constructor() {
    let restoredId: number | undefined;
    this.router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationStart) restoredId = event.restoredState?.navigationId;
      if (!(event instanceof NavigationEnd)) return;
      const extras = this.router.lastSuccessfulNavigation()?.extras;
      if (restoredId !== undefined) {
        const index = this.historyIds.indexOf(restoredId);
        this.historyIds.splice(Math.max(index, 0));
      } else if (extras?.replaceUrl || extras?.skipLocationChange) {
        this.historyIds.pop();
      }
      this.historyIds.push(event.id);
    });
  }

  goBack() {
    if (this.historyIds.length > 1) this.location.back();
    else void this.router.navigateByUrl('/teacher', { replaceUrl: true });
  }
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
