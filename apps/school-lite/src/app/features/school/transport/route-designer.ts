/// <reference types="google.maps" />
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

export interface Waypoint {monthlyFee?:number|null;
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
  readonly googleKey = environment.mapsBrowserKey;
  readonly dev = !environment.production;

  private clean?: () => void;
  private draw?: (points: Waypoint[], path?: string) => void;
  dragged = -1;
  text(en: string, hi: string) {
    return this.locale.getCurrentLang() === 'hi' ? hi : en;
  }
  async launch(host: HTMLElement) {
    this.unavailable.set(false);
    if (!this.googleKey && !this.dev) {
      this.unavailable.set(true);
      return;
    }
    try {
      if (this.googleKey) {
        const loader = await import('@googlemaps/js-api-loader');
        loader.setOptions({ key: this.googleKey });
        const { Map, Polyline } = await loader.importLibrary('maps');
        const { Marker } = await loader.importLibrary('marker');
        const { encoding } = await loader.importLibrary('geometry');
        if (this.disposed) return;
        const map = new Map(host, { center: { lat: 23, lng: 79 }, zoom: 5 });
        const line = new Polyline({ map, strokeColor: '#345bcc' });
        let markers: google.maps.Marker[] = [];
        this.draw = (pts, path) => {
          markers.forEach((m) => m.setMap(null));
          const bounds = new google.maps.LatLngBounds();
          pts.forEach((p) => bounds.extend(p));
          if (path) encoding.decodePath(path).forEach((p) => bounds.extend(p));
          if (pts.length > 2) map.fitBounds(bounds, 48);
          else if (pts.length) {
            map.setCenter(pts[0]);
            map.setZoom(14);
          }
          markers = pts
            .slice(0, Math.max(1, pts.length - 1))
            .map((position, i) => {
              const m = new Marker({
                map,
                position,
                label: i ? String(i) : '🏫',
                draggable: i > 0 && !this.view(),
              });
              m.addListener('dragend', (e: google.maps.MapMouseEvent) => {
                if (e.latLng) {
                  Object.assign(position, e.latLng.toJSON());
                  this.changed();
                }
              });
              return m;
            });
          line.setPath(path ? encoding.decodePath(path) : pts);
        };
        const listener = map.addListener(
          'click',
          (e: google.maps.MapMouseEvent) => {
            if (e.latLng) this.add(e.latLng.lat(), e.latLng.lng());
          },
        );
        this.clean = () => listener.remove();
      } else if (this.dev) {
        const L = await import('leaflet');
        if (this.disposed) return;
        const map = L.map(host).setView([26.85, 80.95], 12);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        }).addTo(map);
        const group = L.layerGroup().addTo(map);
        this.draw = (pts) => {
          group.clearLayers();
          L.polyline(pts).addTo(group);
          if (pts.length > 2)
            map.fitBounds(L.latLngBounds(pts), {
              padding: [36, 36],
              maxZoom: 16,
            });
          else if (pts.length) map.setView(pts[0], 14);
          pts.slice(0, Math.max(1, pts.length - 1)).forEach((p, i) => {
            const m = L.marker(p, {
              draggable: i > 0 && !this.view(),
              icon: L.divIcon({
                className: i ? 'stop-pin' : 'stop-pin campus-pin',
                html: i ? String(i) : '🏫',
                iconSize: [28, 28],
              }),
            }).addTo(group);
            m.on('dragend', () => {
              p.lat = m.getLatLng().lat;
              p.lng = m.getLatLng().lng;
              this.changed();
            });
          });
        };
        map.on('click', (e) => this.add(e.latlng.lat, e.latlng.lng));
        this.clean = () => map.remove();
      }
      this.changed();
    } catch {
      this.unavailable.set(true);
    }
  }
  data = input.required<Workspace>();
  existing = input<Route>();
  view = input(false);
  busy = input(false);
  save = output<unknown>();
  cancel = output<void>();
  school = inject(TenantBrandingService).schoolName;
  busId = inject(ActivatedRoute).snapshot.queryParamMap.get('busId') ?? '';
  name='';monthlyFee=0;effective=new Date().toISOString().slice(0,7);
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
      new Set(p.map((s) => s.name.trim().toLowerCase())).size !== p.length ||
      new Set(p.map((s) => s.lat + ',' + s.lng)).size !== p.length
    );
  }
  get valid() {
    return (
      this.campus() &&
      this.name.trim() &&
      this.driver &&
      this.points().length &&
      !this.duplicate &&
      this.points().every(
        (s) =>
          s.name.trim() &&
          s.name.trim() !== 'School' &&
          s.lat != null &&
          s.lng != null,
      ) &&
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
      this.name=r.name;this.monthlyFee=r.monthlyFee??0;
      this.active = r.status === 'ACTIVE';
      this.points.set(
        r.stops.map(
          ({ lat, lng, name, id, scheduledTime, address, dropTime,monthlyFee }) => ({
            lat,
            lng,
            name,
            id,
            scheduledTime,
            monthlyFee,address:address||undefined,
            dropTime: dropTime || '',
          }),
        ),
      );
    }
  }
  ngAfterViewInit() {
    void this.launch(this.canvas.nativeElement);
  }
  point(lat: number, lng: number, name: string): Waypoint {
    return { lat, lng, name, scheduledTime: '', dropTime: '' };
  }
  loop() {
    const c = this.campus();
    return c
      ? [c, ...this.points().filter((p) => p.lat != null && p.lng != null), c]
      : this.pending()
        ? [this.pending()!]
        : [];
  }
  async confirm() {
    const p = this.pending();
    if (!p || this.confirming()) return;
    this.confirming.set(true);
    try {
      await firstValueFrom(
        this.api.post('/transport/campus', { lat: p.lat, lng: p.lng }),
      );
      this.campus.set({ ...p, name: this.school() });
      this.pending.set(null);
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
    if (q.length < 2) return;
    this.looking.set(true);
    this.delay = setTimeout(async () => {
      try {
        if (this.googleKey) {
          const loader = await import('@googlemaps/js-api-loader');
          const { AutocompleteSuggestion } =
            await loader.importLibrary('places');
          const { suggestions } =
            await AutocompleteSuggestion.fetchAutocompleteSuggestions({
              input: q,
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
                      fields: ['displayName', 'formattedAddress', 'location'],
                    });
                    if (!p.location) throw Error();
                    return {
                      ...this.point(
                        p.location.lat(),
                        p.location.lng(),
                        p.displayName || pred.text.toString(),
                      ),
                      address: p.formattedAddress ?? undefined,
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
                get: async () => this.point(p.lat, p.lng, p.name),
              })),
          );
      } catch {
        this.problem.set(true);
      } finally {
        if (key === this.searchId) this.looking.set(false);
      }
    }, 350);
  }
  async choose(get: () => Promise<Waypoint>) {
    this.query = '';
    this.searchLocation();
    try {
      const p = await get();
      this.add(p.lat, p.lng, p);
    } catch {
      this.problem.set(true);
    }
  }
  add(lat: number, lng: number, place?: Waypoint) {
    if (this.view() || this.confirming()) return;
    if (!this.campus()) {
      this.pending.set(this.point(lat, lng, this.school()));
      this.draw?.(this.loop());
      return;
    }
    if (this.points().length >= 25) return;
    let n = this.points().length + 1;
    const label = this.text('Stop ', 'पड़ाव ');
    while (this.points().some((s) => s.name === label + n)) n++;
    this.points.update((p) => [...p, place ?? this.point(lat, lng, label + n)]);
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
    this.draw?.(loop);
    if (!this.googleKey || loop.length < 3) return;
    this.timer = setTimeout(async () => {
      try {
        const stops = loop.map(({ name, lat, lng }) => ({
          name,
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
        this.draw?.(loop, result.approvedPath);
      } catch {
        if (rev === this.revision) this.problem.set(true);
      }
    }, 600);
  }
  submit() {
    if (this.valid)
      this.save.emit({
        id: this.existing()?.id,
        name:this.name,monthlyFee:this.monthlyFee,effective:this.effective,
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
    this.clean?.();
  }
}
