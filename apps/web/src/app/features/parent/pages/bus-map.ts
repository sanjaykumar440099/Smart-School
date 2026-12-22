import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  input,
  signal,
  inject,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { io, type Socket } from 'socket.io-client';
import type { Map as LiveMap, CircleMarker } from 'leaflet';

interface Bus {
  id: string;
  vehicle: string;
  direction: string;
  status: string;
  attendance?: string;
  studentId?: string;
  distance: number | null;
  fix: { lat: number; lng: number; speed: number; simulated: boolean; createdAt: string } | null;
}
@Component({
  selector: 'school-bus-map',
  templateUrl: './bus-map.html',
  styleUrl: './bus-map.scss',
})
export class BusMap implements OnInit, OnDestroy {
  @ViewChild('map', { static: true }) container!: ElementRef<HTMLElement>;
  apiUrl = input.required<string>();
  hindi = input(false);
  names = input<Record<string, string>>({});
  readonly buses = signal<Bus[]>([]);
  readonly offline = signal(false);
  private http = inject(HttpClient);
  private map?: LiveMap;
  private markers = new Map<string, CircleMarker>();
  private socket?: Socket;
  private interval?: ReturnType<typeof setInterval>;
  private destroyed = false;
  private pending = false;
  private group = '';
  private readonly root = '/api/v1/school/transport/';
  ngOnInit() {
    void this.update();
    this.interval = setInterval(() => void this.update(), 15000);
  }
  ngOnDestroy() {
    this.destroyed = true;
    clearInterval(this.interval);
    this.map?.remove();
    this.socket?.disconnect();
  }
  stale(b: Bus) {
    return !b.fix || Date.now() - Date.parse(b.fix.createdAt) > 90000;
  }
  async update() {
    if (this.pending || this.destroyed) return;
    this.pending = true;
    try {
      const buses = await firstValueFrom(this.http.get<Bus[]>(this.root + 'live'));
      if (this.destroyed) return;
      this.buses.set(buses);
      this.offline.set(false);
      const L = await import('leaflet');
      if (this.destroyed) return;
      const points = buses.flatMap((b) => (b.fix ? [b.fix] : []));
      for (const [id, marker] of this.markers)
        if (!buses.some((b) => b.id === id && b.fix)) {
          marker.remove();
          this.markers.delete(id);
        }
      if (points.length) {
        const m = (this.map ??= L.map(this.container.nativeElement));
        if (
          !m.hasLayer(
            (this.layer ??= L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
              attribution:
                '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            })),
          )
        )
          this.layer.addTo(m);
        const fit = !this.markers.size;
        for (const b of buses)
          if (b.fix) {
            const marker =
              this.markers.get(b.id) ??
              L.circleMarker(b.fix, { radius: 10, weight: 3, fillOpacity: 1 }).addTo(m);
            const label = document.createElement('b');
            label.textContent = b.vehicle;
            marker
              .setLatLng(b.fix)
              .setStyle({ fillColor: this.stale(b) ? '#798192' : '#046bda', color: '#fff' })
              .bindTooltip(label, { permanent: true, direction: 'top' });
            this.markers.set(b.id, marker);
          }
        m.invalidateSize();
        if (fit)
          m.fitBounds(L.latLngBounds(points.map((p) => L.latLng(p.lat, p.lng))), {
            maxZoom: 16,
            padding: [30, 30],
          });
      }
      const group = buses
        .map((b) => b.id)
        .sort()
        .join(',');
      if (!group) {
        this.socket?.disconnect();
        this.group = '';
        return;
      }
      if (group !== this.group || !this.socket?.connected) {
        const { ticket } = await firstValueFrom(
          this.http.post<{ ticket: string }>(this.root + 'stream-ticket', {}),
        );
        if (this.destroyed) return;
        this.socket?.disconnect();
        this.group = group;
        this.socket = io(new URL(this.apiUrl(), location.href).origin, {
          auth: { ticket },
          path: '/transport-stream',
          transports: ['websocket'],
          reconnection: false,
        });
        this.socket.on('trip.changed', () => void this.update());
      }
    } catch {
      this.offline.set(true);
      this.buses.set([]);
      this.socket?.disconnect();
      this.map?.remove();
      this.map = undefined;
      this.markers.clear();
    } finally {
      this.pending = false;
    }
  }
  private layer?: import('leaflet').TileLayer;
}
