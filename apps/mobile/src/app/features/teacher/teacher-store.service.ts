import { computed, inject, Injectable, signal, DestroyRef } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { LocaleService } from '../../core/services/locale.service';
import { SessionService } from '../../../../../web/src/app/core/auth/session.service';
import { TenantBrandingService } from '../../../../../web/src/app/core/tenant/tenant-branding.service';
import { TeacherApi } from './teacher-api.service';
import { assignmentName, Overview, Task, Article } from './teacher.models';
import { ToastController, AlertController } from '@ionic/angular';
@Injectable()
export class TeacherStore {
  readonly api = inject(TeacherApi);
  readonly locale = inject(LocaleService);
  readonly school = inject(TenantBrandingService);
  private sessions = inject(SessionService);
  private router = inject(Router);
  private alerts = inject(AlertController);
  private toasts = inject(ToastController);
  readonly overview = signal<Overview | null>(null);
  readonly assignments = computed(() => this.overview()?.assignments ?? []);
  readonly selected = signal('');
  readonly active = computed(
    () => this.assignments().find((a) => a.id === this.selected()) ?? this.assignments()[0],
  );
  readonly sections = computed(() => new Set(this.assignments().map((a) => a.sectionId)).size);
  readonly subjects = computed(() => new Set(this.assignments().map((a) => a.subjectId)).size);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly offline = signal(!navigator.onLine);
  readonly label = assignmentName;
  private retryWork?: () => Promise<void>;
  private revision = 0;
  refreshPage?: () => Promise<void>;
  constructor() {
    const sync = () => this.offline.set(!navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
      this.revision++;
    });
  }
  title(item: Task | Article) {
    return (this.locale.language() === 'hi' && (item.titleHi || item.translations?.[0]?.title)) || item.title;
  }
  text(item: Article) {
    const hi = item.translations?.[0];
    return (
      (this.locale.language() === 'hi' && (item.bodyHi || hi?.body || hi?.description)) ||
      item.body ||
      item.description
    );
  }
  async init() {
    await this.run(async () => {
      const revision = this.revision;
      const result = await this.api.overview();
      if (revision === this.revision) this.overview.set(result);
    });
  }
  async refresh() {
    if (!this.busy()) {
      await this.init();
      if (!this.error()) await this.refreshPage?.();
    }
  }
  async retry() {
    await this.retryWork?.();
  }
  cancel() {
    this.revision++;
    this.error.set('');
    this.busy.set(false);
    this.retryWork = undefined;
    this.refreshPage = undefined;
  }
  async run(work: () => Promise<void>, save = false) {
    if (this.busy()) return;
    const rev = ++this.revision;
    this.error.set('');
    this.busy.set(true);
    this.retryWork = save ? undefined : () => this.run(work);
    try {
      await work();
      if (save && rev === this.revision) {
        const toast = await this.toasts.create({
          message: this.locale.translate.instant('saved'),
          duration: 1600,
          position: 'top',
        });
        await toast.present();
      }
    } catch (e) {
      if (rev !== this.revision) return;
      const code = e instanceof HttpErrorResponse ? e.status : -1;
      if (code === 401) {
        this.sessions.clear();
        await this.router.navigateByUrl('/login', { replaceUrl: true });
        return;
      }
      this.error.set(
        e instanceof HttpErrorResponse && e.error?.code === 'PASSWORD_CHANGE_INVALID'
          ? 'passwordInvalid'
          : code === 403
            ? 'denied'
            : code === 404
              ? 'missing'
              : code === 409
                ? 'conflict'
                : [400, 422].includes(code)
                  ? 'invalid'
                  : code === 0
                    ? 'network'
                    : 'failure',
      );
    } finally {
      if (rev === this.revision) this.busy.set(false);
    }
  }
  get retryable() {
    return !!this.retryWork;
  }
  async confirm(key: string) {
    const t = this.locale.translate;
    const alert = await this.alerts.create({
      header: t.instant(key),
      buttons: [
        { text: t.instant('cancel'), role: 'cancel' },
        { text: t.instant('confirm'), role: 'confirm' },
      ],
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }
  async logout(ask = true) {
    if (!ask || (await this.confirm('logoutQ'))) {
      this.cancel();
      this.overview.set(null);
      await this.sessions.logout();
      await this.router.navigateByUrl('/login', { replaceUrl: true });
    }
  }
}
