import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';

import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { Article, Bulletin } from '../teacher.models';
@Component({
  selector: 'teacher-notifications',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  templateUrl: './notifications.page.html',
  styleUrl: './notifications.page.scss',
})
export class NotificationsPage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  readonly tabs = ['notifications', 'announcements', 'events', 'materials'] as const;
  readonly tab = signal<(typeof this.tabs)[number]>('notifications');
  readonly bulletin = signal<Bulletin | null>(null);
  readonly materials = signal<Article[]>([]);
  readonly items = computed(() => {
    const key = this.tab();
    return key === 'materials' ? this.materials() : (this.bulletin()?.[key] ?? []);
  });
  ngOnInit() {
    this.store.refreshPage = () => this.load();
    void this.load();
  }
  async load() {
    await this.store.run(async () => {
      if (this.tab() === 'materials') this.materials.set(await this.api.materials());
      else this.bulletin.set(await this.api.bulletin());
    });
  }
  choose(key: (typeof this.tabs)[number]) {
    this.tab.set(key);
    if (key === 'materials' || !this.bulletin()) void this.load();
  }
}
