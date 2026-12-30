/// <reference types="google.maps" />
import { createRouteMap, MapSettings, Position, RouteMap } from './route-map';
import { ActivatedRoute } from '@angular/router';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { Workspace, Route, full } from './models';
import {
  Component,
  input,
  ViewChild,
  ElementRef,
  AfterViewInit,
  OnInit,
  inject,
  signal,
  output,
  OnDestroy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { TransportService } from '../services/transport.service';
import { environment } from '../../../../environments/environment';

export interface Waypoint {
  placeId?: string;
  monthlyFee?: number | null;
  id?: string;
  address?: string;
  lat: number;
  lng: number;
  name: string;
  scheduledTime: string;
  dropTime: string;
}
interface Preview {
  distanceKm: number;
  minutes: number;
  approvedPath: string;
  order?: number[];
}
export function reordered<T>(items: T[], a: number, b: number) {
  const copy = items.slice();
  if (a >= 0 && a < items.length && b >= 0 && b < items.length)
    copy.splice(b, 0, ...copy.splice(a, 1));
  return copy;
}
@Component({
  selector: 'route-designer',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './route-designer.html',
  styleUrls: ['./transport.page.scss', './route-designer.scss'],
})
export class RouteDesigner implements OnDestroy, OnInit, AfterViewInit {
  private api = inject(TransportService);
  private locale = inject(TranslateService);
  readonly points = signal<Waypoint[]>([]);
  readonly preview = signal<Preview | null>(null);
  readonly problem = signal(false);
  settings: MapSettings = {
    key: environment.mapsBrowserKey,
    mapId: '',
    roads: false,
    geocoding: false,
  };
  get googleKey() {
    return this.settings.key;
  }
  readonly dev = !environment.production;
  map?: RouteMap;
  ready = signal(false);
  current = signal<Position | null>(null);
  private locationStatus = signal<readonly [string, string] | null>(null);
  locationMessage() {
    const status = this.locationStatus();
    return status ? this.text(...status) : '';
  }
  private locationText(en: string, hi: string): readonly [string, string] {
    return [en, hi];
  }
  locating = signal(false);
  resolving = signal(false);
  lookupError = signal(false);
  searchFailed = signal(false);
  private token?: google.maps.places.AutocompleteSessionToken;
  private locationId = 0;
  private lookupId = 0;
  dragged = -1;
  text(en: string, hi: string) {
    return this.locale.getCurrentLang() === 'hi' ? hi : en;
  }
  async launch(host: HTMLElement) {
    this.unavailable.set(false);
    try {
      const config = await firstValueFrom(
        this.api.get<MapSettings>('/transport/map-config'),
      );
      if (this.disposed) return;
      this.settings = {
        ...config,
        key: config.key || environment.mapsBrowserKey,
      };
      if ((!this.googleKey && !this.dev) || (this.googleKey && !config.mapId))
        throw Error();
      const map = await createRouteMap(
        host,
        this.settings,
        this.view(),
        (p) => this.add(p.lat, p.lng),
        (p, next) => this.drag(p, next),
        this.text('Current Location', 'वर्तमान स्थान'),
        this.school(),
      );
      if (this.disposed) return map.destroy();
      this.map = map;
      this.ready.set(true);
      this.changed();
      if (!this.campus() && this.current()) map.focus(this.current()!);
    } catch {
      this.unavailable.set(true);
    }
  }
  locate(focus = true, pickup = false) {
    if (pickup && (!this.campus() || this.pending() || this.view())) return;
    if (!navigator.geolocation) {
      this.locationStatus.set(
        this.locationText(
          'Location is unavailable. Search or select on the map.',
          'स्थान उपलब्ध नहीं है। खोजें या मानचित्र पर चुनें।',
        ),
      );
      return;
    }
    const request = ++this.locationId;
    if (pickup) { this.query = ''; this.searchLocation(); }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (this.disposed || request !== this.locationId) return;
        this.locating.set(false);
        if (!(coords.accuracy > 0 && coords.accuracy <= 50) || !Number.isFinite(coords.latitude) ||
            !Number.isFinite(coords.longitude) || Math.abs(coords.latitude)>90 || Math.abs(coords.longitude)>180) {
          this.current.set(null);
          this.locationStatus.set(this.locationText('GPS accuracy must be 50 m or better. Retry or place the pin manually.', 'जीपीएस सटीकता 50 मीटर या बेहतर होनी चाहिए। फिर प्रयास करें या पिन स्वयं लगाएँ।'));
          return;
        }
        const position = { lat: coords.latitude, lng: coords.longitude };
        this.current.set(position);
        this.locationStatus.set(
          this.locationText('Current Location', 'वर्तमान स्थान'),
        );
        if (pickup && this.campus() && !this.pending()) {
          this.add(position.lat, position.lng);
          this.locationStatus.set(this.locationText(
            'Accuracy ±' + Math.ceil(coords.accuracy) + ' m. Check the roadside pin before saving.',
            'सटीकता ±' + Math.ceil(coords.accuracy) + ' मीटर। सहेजने से पहले पिन जाँचें।'
          ));
        }
        this.draw();
        if (focus || (!this.campus() && !this.pending()))
          this.map?.focus(position);
      },
      (err) => {
        if (this.disposed || request !== this.locationId) return;
        this.locating.set(false);
        this.locationStatus.set(
          err.code === 1
            ? this.locationText(
                'Location Permission Denied',
                'स्थान की अनुमति नहीं मिली',
              )
            : err.code === 3
              ? this.locationText(
                  'Location request timed out',
                  'स्थान अनुरोध का समय समाप्त हुआ',
                )
              : this.locationText('Location unavailable', 'स्थान उपलब्ध नहीं है'),
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: pickup ? 0 : 30000 },
    );
  }
  useCurrent() {
    const p = this.current();
    if (p && !this.campus()) {
      this.map?.focus(p);
      this.add(p.lat, p.lng);
    }
  }
  draw(fit = false) {
    this.map?.render(
      this.loop(),
      this.pending(),
      this.current(),
      this.preview()?.approvedPath,
      fit,
    );
  }
  data = input.required<Workspace>();
  existing = input<Route>();
  view = input(false);
  busy = input(false);
  save = output<unknown>();
  cancel = output<void>();
  school = inject(TenantBrandingService).schoolName;
  busId = inject(ActivatedRoute).snapshot.queryParamMap.get('busId') ?? '';
  name = '';
  monthlyFee = 0;
  effective = new Date().toISOString().slice(0, 7);
  active = true;
  private timer?: ReturnType<typeof setTimeout>;
  private delay?: ReturnType<typeof setTimeout>;
  private revision = 0;
  private searchId = 0;
  private disposed = false;
  @ViewChild('search') searchBox?: ElementRef<HTMLInputElement>;
  @ViewChild('canvas') canvas!: ElementRef<HTMLElement>;
  campus = signal<Waypoint | null>(null);
  pending = signal<Waypoint | null>(null);
  suggestions = signal<{ name: string; get: () => Promise<Waypoint> }[]>([]);
  query = '';
  looking = signal(false);
  unavailable = signal(false);
  confirming = signal(false);
  get buses() {
    return this.data().vehicles.filter(
      (b) =>
        b.id === this.existing()?.vehicleId ||
        (b.status === 'ACTIVE' &&
          !this.data().routes.some((r) => r.vehicleId === b.id)),
    );
  }
  get driver() {
    return this.data().drivers.find(
      (d) =>
        d.id === this.buses.find((b) => b.id === this.busId)?.assignedDriverId,
    );
  }
  full = full;
  get duplicate() {
    const p = this.points();
    return (
      p.some(
        (s) => s.lat === this.campus()?.lat && s.lng === this.campus()?.lng,
      ) ||
      new Set(p.map((s) => s.name.trim().toLowerCase())).size !== p.length ||
      new Set(p.map((s) => s.lat + ',' + s.lng)).size !== p.length
    );
  }
  feeValid(value?: number | null) {
    return (
      value == null ||
      (Number.isInteger(value) && value >= 0 && value <= 1000000)
    );
  }
  get valid() {
    return (
      this.campus() &&
      this.name.trim() &&
      this.driver &&
      this.monthlyFee != null &&
      this.feeValid(this.monthlyFee) &&
      !!this.effective &&
      this.points().length &&
      !this.duplicate &&
      this.points().every(
        (s) =>
          this.feeValid(s.monthlyFee) &&
          s.name.trim() &&
          s.name.trim() !== 'School' &&
          s.lat != null &&
          s.lng != null,
      ) &&
      !this.pending() &&
      !this.resolving() &&
      !this.unavailable() &&
      !!this.map &&
      (!this.googleKey || this.preview()) &&
      (this.googleKey || this.dev)
    );
  }
  ngOnInit() {
    const c = this.data().campus;
    if (c?.campusLat != null && c.campusLng != null)
      this.campus.set(this.point(c.campusLat, c.campusLng, this.school()));
    const r = this.existing();
    if (r) {
      this.busId = r.vehicleId;
      this.name = r.name;
      this.monthlyFee = r.monthlyFee ?? 0;
      this.active = r.status === 'ACTIVE';
      this.points.set(
        r.stops.map(
          ({
            lat,
            lng,
            name,
            id,
            scheduledTime,
            address,
            placeId,
            dropTime,
            monthlyFee,
          }) => ({
            lat,
            lng,
            name,
            id,
            scheduledTime,
            monthlyFee,
            placeId,
            address: address || undefined,
            dropTime: dropTime || '',
          }),
        ),
      );
    }
  }
  ngAfterViewInit() {
    // Request device location only after the user chooses a location action.
    void this.launch(this.canvas.nativeElement);
  }
  point(lat: number, lng: number, name: string): Waypoint {
    return { lat, lng, name, scheduledTime: '', dropTime: '' };
  }
  loop() {
    const c = this.campus();
    return c
      ? [c, ...this.points().filter((p) => p.lat != null && p.lng != null), c]
      : [];
  }
  async confirm() {
    const p = this.pending();
    if (!p || this.confirming() || this.campus() || this.resolving()) return;
    this.confirming.set(true);
    try {
      await firstValueFrom(
        this.api.post('/transport/campus', {
          lat: p.lat,
          lng: p.lng,
          address: p.address,
          placeId: p.placeId,
        }),
      );
      this.campus.set({ ...p, name: this.school() });
      this.data().campus = {
        campusLat: p.lat,
        campusLng: p.lng,
        campusAddress: p.address,
        campusPlaceId: p.placeId,
      };
      this.dismiss();
      this.changed();
    } catch {
      this.problem.set(true);
    } finally {
      this.confirming.set(false);
    }
  }
  searchLocation() {
    clearTimeout(this.delay);
    const key = ++this.searchId,
      q = this.query.trim();
    this.suggestions.set([]);
    this.looking.set(false);
    this.searchFailed.set(false);
    if (!q) this.token = undefined;
    if (q.length < 2 || !this.map) return;
    const coordinates = q.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (coordinates) {
      const lat = Number(coordinates[1]), lng = Number(coordinates[2]);
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) { this.searchFailed.set(true); return; }
      const name = this.text('Map pin', 'मानचित्र पिन') + ' · ' + q;
      this.suggestions.set([{name,get:async()=>this.point(lat,lng,'')}]);
      return;
    }
    this.looking.set(true);
    this.delay = setTimeout(async () => {
      try {
        if (this.googleKey) {
          const loader = await import('@googlemaps/js-api-loader');
          const { AutocompleteSuggestion, AutocompleteSessionToken } =
            await loader.importLibrary('places');
          if (key !== this.searchId) return;
          this.token ??= new AutocompleteSessionToken();
          const school = this.campus();
          const { suggestions } =
            await AutocompleteSuggestion.fetchAutocompleteSuggestions({
              input: q,
              sessionToken: this.token,
              language: this.locale.getCurrentLang() === 'hi' ? 'hi' : 'en',
              ...(school
                ? {
                    locationBias: {
                      center: { lat: school.lat, lng: school.lng },
                      radius: 40000,
                    },
                  }
                : {}),
              includedRegionCodes: ['in'],
            });
          if (key !== this.searchId) return;
          this.suggestions.set(
            suggestions.flatMap((s) => {
              const pred = s.placePrediction;
              if (!pred) return [];
              return [
                {
                  name: pred.text.toString(),
                  get: async () => {
                    const p = pred.toPlace();
                    await p.fetchFields({
                      fields: [
                        'id',
                        'displayName',
                        'formattedAddress',
                        'location',
                      ],
                    });
                    if (!p.location) throw Error();
                    return {
                      ...this.point(
                        p.location.lat(),
                        p.location.lng(),
                        p.displayName || pred.text.toString(),
                      ),
                      placeId: p.id,
                      address: p.formattedAddress?.slice(0, 500),
                    };
                  },
                },
              ];
            }),
          );
        } else if (this.dev)
          this.suggestions.set(
            this.data()
              .routes.flatMap((r) => r.stops)
              .filter(
                (p) =>
                  p.lat != null &&
                  p.lng != null &&
                  p.name.toLowerCase().includes(q.toLowerCase()),
              )
              .slice(0, 6)
              .map((p) => ({
                name: p.name,
                get: async () => ({
                  ...this.point(p.lat, p.lng, p.name),
                  address: p.address,
                  placeId: p.placeId,
                }),
              })),
          );
      } catch {
        if (key === this.searchId) this.searchFailed.set(true);
      } finally {
        if (key === this.searchId) this.looking.set(false);
      }
    }, 350);
  }
  async choose(get: () => Promise<Waypoint>) {
    this.token = undefined;
    const id = ++this.searchId;
    this.suggestions.set([]);
    this.looking.set(true);
    try {
      const p = await get();
      if (this.disposed || id !== this.searchId) return;
      this.map?.focus(p);
      this.add(p.lat, p.lng, p.name ? p : undefined);
    } catch {
      if (id === this.searchId) this.searchFailed.set(true);
    } finally {
      if (id === this.searchId) this.looking.set(false);
    }
  }
  add(lat: number, lng: number, place?: Waypoint) {
    if (
      this.view() ||
      this.busy() ||
      this.confirming() ||
      this.pending() ||
      this.resolving()
    )
      return;
    if (this.points().length >= 25 && this.campus()) return;
    const p = place ?? this.point(lat, lng, '');
    p.name = p.name.slice(0, 120);
    this.pending.set(p);
    this.lookupError.set(false);
    this.draw();
    if (!place) void this.reverse(p);
  }
  drag(pin: Position, next: Position) {
    if (
      this.view() ||
      this.busy() ||
      this.confirming() ||
      this.resolving() ||
      (this.pending() && this.pending() !== pin)
    )
      return this.draw();
    const point =
      this.pending() === pin
        ? this.pending()
        : this.points().find((p) => p === pin);
    if (!point) return;
    Object.assign(point, next);
    point.placeId = undefined;
    point.address = '';
    if (point !== this.pending()) this.changed();
    else this.draw();
    void this.reverse(point);
  }
  private async reverse(p: Waypoint) {
    const id = ++this.lookupId;
    this.resolving.set(true);
    this.lookupError.set(false);
    try {
      if (!this.googleKey || !this.settings.geocoding) throw Error();
      const result = await firstValueFrom(
        this.api.post<Pick<Waypoint, 'address' | 'name' | 'placeId'>>(
          '/transport/reverse-geocode',
          {
            lat: p.lat,
            lng: p.lng,
            language: this.locale.getCurrentLang() === 'hi' ? 'hi' : 'en',
          },
        ),
      );
      if (id !== this.lookupId || this.disposed) return;
      if (!result.address) throw Error();
      p.address = result.address;
      p.placeId = result.placeId;
      if (!p.name) p.name = result.name || '';
    } catch {
      if (id === this.lookupId) this.lookupError.set(true);
    } finally {
      if (id === this.lookupId) this.resolving.set(false);
    }
  }
  dismiss() {
    this.lookupId++;
    this.resolving.set(false);
    this.lookupError.set(false);
    this.pending.set(null);
    this.query = '';
    this.searchLocation();
    this.draw();
  }
  accept() {
    const p = this.pending();
    if (
      !p ||
      !this.campus() ||
      !p.name.trim() ||
      this.resolving() ||
      this.points().length >= 25
    )
      return;
    p.name = p.name.trim();
    this.points.update((list) => [...list, p]);
    this.dismiss();
    this.changed();
  }
  move(i: number, j: number) {
    if (this.view()) return;
    this.points.update((p) => reordered(p, i, j));
    this.changed();
  }
  remove(i: number) {
    this.points.update((p) => p.filter((_, k) => k !== i));
    this.changed();
  }
  changed() {
    clearTimeout(this.timer);
    const rev = ++this.revision;
    this.preview.set(null);
    this.problem.set(false);
    const loop = this.loop();
    this.draw(true);
    if (!this.googleKey || !this.settings.roads || loop.length < 3) return;
    this.timer = setTimeout(async () => {
      try {
        const stops = loop.map(({ lat, lng }, index) => ({
          name: 'Point ' + index,
          lat,
          lng,
          scheduledTime: '00:00',
        }));
        const result = await firstValueFrom(
          this.api.post<Preview>('/transport/route-preview', {
            stops,
            optimize: false,
          }),
        );
        if (rev !== this.revision) return;
        this.preview.set(result);
        this.draw(!this.pending());
      } catch {
        if (rev === this.revision) this.problem.set(true);
      }
    }, 600);
  }
  submit() {
    if (this.valid)
      this.save.emit({
        id: this.existing()?.id,
        name: this.name,
        monthlyFee: this.monthlyFee,
        effective: this.effective,
        active: this.active,
        busId: this.busId,
        stops: this.points(),
      });
  }
  ngOnDestroy() {
    this.disposed = true;
    this.revision++;
    clearTimeout(this.timer);
    clearTimeout(this.delay);
    this.searchId++;
    this.map?.destroy();
  }
}
