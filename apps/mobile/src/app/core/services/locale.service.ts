import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Preferences } from '@capacitor/preferences';
import { firstValueFrom } from 'rxjs';
@Injectable({ providedIn: 'root' })
export class LocaleService {
  readonly translate = inject(TranslateService);
  readonly language = signal('en');
  readonly dark = signal(false);
  async init() {
    const [lang, theme] = await Promise.all(
      ['language', 'appearance'].map((key) => Preferences.get({ key })),
    );
    this.dark.set(
      theme.value ? theme.value === 'dark' : window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false,
    );
    await this.use(lang.value === 'hi' ? 'hi' : 'en');
  }
  async use(lang: string) {
    await firstValueFrom(this.translate.use(lang));
    this.language.set(lang);
    document.documentElement.lang = lang;
    await Preferences.set({ key: 'language', value: lang });
  }
  toggle() {
    this.dark.update((v) => !v);
    void Preferences.set({ key: 'appearance', value: this.dark() ? 'dark' : 'light' });
  }
  date(value: string | Date) {
    return new Intl.DateTimeFormat(this.language() + '-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(value));
  }
  number(value: number) {
    return new Intl.NumberFormat(this.language() + '-IN').format(value);
  }
}
