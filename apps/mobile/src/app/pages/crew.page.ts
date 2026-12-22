import { Component, inject, signal, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { TranslateService } from '@ngx-translate/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../../web/src/app/core/auth/session.service';
import { ParentPortalService } from '../../../../web/src/app/features/parent/services/parent-portal.service';
interface Trip {
  id: string;
  status: string;
  direction: string;
  start: string;
  end: string;
  startedAt: string | null;
  vehicle: { registrationNumber: string };
  route: {
    name: string;
    stops: { name: string; scheduledTime: string; dropTime?: string }[];
  };
}
interface Rider {
  id: string;
  stop: string;
  status: string;
  student?: { firstName: string; lastName: string };
  staff?: { firstName: string; lastName: string };
}
interface Reading {
  lat: number;
  lng: number;
  speed: number;
  accuracy: number;
  measuredAt: string;
}
const gps = registerPlugin<BackgroundGeolocationPlugin>(
  'BackgroundGeolocation',
);
@Component({
  imports: [IonContent],
  templateUrl: './crew.page.html',
  styleUrl: './crew.page.scss',
})
export class CrewPage implements OnDestroy {
  private sessions = inject(SessionService);
  private api = inject(ParentPortalService);
  private router = inject(Router);
  private lang = inject(TranslateService);
  readonly driver = this.sessions.session()?.role === 'DRIVER';
  readonly trips = signal<Trip[]>([]);
  readonly riders = signal<Rider[]>([]);
  readonly error = signal('');
  readonly tracking = signal('');
  readonly selected = signal('');
  readonly busy = signal(false);
  private stop?: () => Promise<void>;
  private timer?: ReturnType<typeof setInterval>;
  private last = 0;
  private queue: Reading[] = [];
  private sending = false;
  private visible = false;
  text(en: string, hi: string) {
    return this.lang.getCurrentLang() === 'hi' ? hi : en;
  }
  ionViewWillEnter() {
    this.visible = true;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), 20000);
  }
  ionViewWillLeave() {
    this.visible = false;
    clearInterval(this.timer);
    void this.release();
  }
  ngOnDestroy() {
    this.ionViewWillLeave();
  }
  async logout() {
    await this.release();
    await this.sessions.logout();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
  async refresh() {
    try {
      const rows = await firstValueFrom(
        this.api.get<Trip[]>('/transport/crew'),
      );
      this.trips.set(rows);
      if (
        this.tracking() &&
        !rows.some(
          (t) =>
            t.id === this.tracking() &&
            t.startedAt &&
            !['COMPLETED', 'CANCELLED'].includes(t.status),
        )
      )
        await this.release();
      if (this.selected()) await this.show(this.selected());
    } catch {
      this.error.set(
        this.text('Unable to refresh trips', 'यात्राएँ उपलब्ध नहीं हैं'),
      );
    }
  }
  async show(id: string) {
    this.selected.set(id);
    try {
      const rows = await firstValueFrom(
        this.api.get<Rider[]>('/transport/trips/' + id),
      );
      if (id === this.selected()) this.riders.set(rows);
    } catch {
      this.riders.set([]);
      this.error.set(
        this.text('Unable to load riders', 'यात्री सूची उपलब्ध नहीं है'),
      );
    }
  }
  private async release() {
    this.tracking.set('');
    this.queue = [];
    this.last = 0;
    const stop = this.stop;
    this.stop = undefined;
    await stop?.();
  }
  private async watch(id: string) {
    await this.release();
    const fail = () =>
      this.error.set(
        this.text(
          'Enable precise location and try again',
          'सटीक स्थान चालू करें और पुनः प्रयास करें',
        ),
      );
    const send = (
      lat: number,
      lng: number,
      accuracy: number,
      speed: number | null,
      time: number,
    ) => {
      if (this.tracking() !== id || time - this.last < 4000 || accuracy > 100)
        return;
      this.last = time;
      this.queue.push({
        lat,
        lng,
        accuracy,
        speed: Math.max(0, Math.round((speed ?? 0) * 3.6)),
        measuredAt: new Date(time).toISOString(),
      });
      this.queue = this.queue.slice(-24);
      void this.flush(id);
    };
    await new Promise<void>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(() => resolve(), reject, {
        enableHighAccuracy: true,
        timeout: 12000,
      }),
    );
    if (Capacitor.isNativePlatform()) {
      const watcher = await gps.addWatcher(
        {
          backgroundMessage: this.text(
            'Bus trip location sharing is on',
            'बस यात्रा का स्थान साझा किया जा रहा है',
          ),
          backgroundTitle: 'Smart School',
          requestPermissions: true,
          stale: false,
          distanceFilter: 5,
        },
        (p, e) => {
          if (e || !p || p.simulated) {
            fail();
            return;
          }
          send(
            p.latitude,
            p.longitude,
            p.accuracy,
            p.speed,
            p.time ?? Date.now(),
          );
        },
      );
      this.stop = () => gps.removeWatcher({ id: watcher });
    } else {
      const n = navigator.geolocation.watchPosition(
        ({ coords: c, timestamp }) =>
          send(c.latitude, c.longitude, c.accuracy, c.speed, timestamp),
        fail,
        { enableHighAccuracy: true },
      );
      this.stop = async () => navigator.geolocation.clearWatch(n);
    }
  }
  private async flush(id: string) {
    if (this.sending) return;
    this.sending = true;
    try {
      while (this.queue.length && this.tracking() === id) {
        const p = this.queue[0];
        if (Date.now() - Date.parse(p.measuredAt) > 115000) {
          this.queue.shift();
          continue;
        }
        try {
          await firstValueFrom(
            this.api.post('/transport/trips/' + id + '/location', p),
          );
        } catch (e) {
          if (!e || typeof e !== 'object' || !('status' in e) || !e.status)
            break;
          if (e.status === 401 || e.status === 403) {
            await this.release();
            break;
          }
          this.error.set(
            this.text(
              'Position rejected. Check trip and GPS',
              'स्थान अस्वीकृत। यात्रा और जीपीएस जाँचें',
            ),
          );
        }
        if (this.queue[0] === p) this.queue.shift();
      }
    } finally {
      this.sending = false;
    }
  }
  readonly confirm = signal('');
  async sos(id: string) {
    if (this.confirm() !== id) {
      this.confirm.set(id);
      return;
    }
    try {
      await firstValueFrom(
        this.api.post('/transport/trips/' + id + '/sos', {}),
      );
      this.error.set(
        this.text(
          'School inbox alerted. Call emergency services if needed.',
          'विद्यालय को सूचना भेजी गई। आवश्यकता होने पर आपात सेवा को कॉल करें।',
        ),
      );
    } catch {
      this.error.set(
        this.text(
          'Alert failed. Call the school now.',
          'सूचना नहीं भेजी गई। विद्यालय को कॉल करें।',
        ),
      );
    } finally {
      this.confirm.set('');
    }
  }
  async act(id: string, status: string) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const start = status === 'STARTED' || status === 'RESUME';
    try {
      if (start) {
        await this.watch(id);
        if (!this.visible) {
          await this.release();
          return;
        }
      }
      if (status !== 'RESUME')
        await firstValueFrom(
          this.api.post(
            '/transport/' + (this.driver ? 'trips/' : 'attendance/') + id,
            { status },
          ),
        );
      if (start && this.visible) {
        this.tracking.set(id);
        navigator.geolocation.getCurrentPosition(
          ({ coords: c, timestamp }) => {
            if (this.tracking() !== id || this.last || c.accuracy > 100) return;
            this.last = timestamp;
            this.queue.push({
              lat: c.latitude,
              lng: c.longitude,
              accuracy: c.accuracy,
              speed: Math.max(0, Math.round((c.speed ?? 0) * 3.6)),
              measuredAt: new Date(timestamp).toISOString(),
            });
            void this.flush(id);
          },
          () =>
            this.error.set(this.text('Waiting for GPS', 'जीपीएस की प्रतीक्षा है')),
          { enableHighAccuracy: true, timeout: 15000 },
        );
      }
      if (status === 'COMPLETED') await this.release();
      await this.refresh();
    } catch {
      if (start) await this.release();
      this.error.set(
        this.text(
          'Action failed. Check location permission, trip and boarding status.',
          'स्थान अनुमति, यात्रा और उपस्थिति जाँचें।',
        ),
      );
    } finally {
      this.busy.set(false);
    }
  }
}
