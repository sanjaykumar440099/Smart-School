import { BusMap } from '../../../../../../web/src/app/features/parent/pages/bus-map';
import { environment } from '../../../../environments/environment';
import type { Map as RouteMap } from 'leaflet';
import {
  Component,
  inject,
  input,
  signal,
  output,
  OnInit,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import type { TransportOverview } from './transport.page';
import { TransportService } from '../services/transport.service';

type LPoint = [number, number];
interface Person {
  id: string;
  firstName: string;
  lastName: string;
  designation?: string;
  status?: string;
}
interface Trip {
  id: string;
  routeId: string;
  vehicleId: string;
  driverId: string;
  direction: string;
  day: string;
  start: string;
  end: string;
  status: string;
  startedAt: string | null;
  _count: { riders: number };
  fixes: {
    lat: number;
    lng: number;
    speed: number;
    createdAt: string;
    simulated: boolean;
  }[];
}
interface Rider {
  id: string;
  student?: Person;
  staff?: Person;
  stop: string;
  status: string;
}
interface Log {
  id: string;
  kind: string;
  label: string;
  amount: string;
  status: string;
  vehicleId: string;
  day: string;
  expiry?: string;
  mime?: string;
  quantity?: string;
}
interface Operations {
  simulationEnabled: boolean;
  replayEnabled: boolean;
  staff: Person[];
  trips: Trip[];
  rides: {
    id: string;
    staff: Person;
    stop: { name: string };
    routeId: string;
    yearId: string;
    endDate: string | null;
  }[];
  records: Log[];
  requests: {
    id: string;
    student: Person;
    kind: string;
    message: string;
    status: string;
    reply: string;
  }[];
  invoices: {
    invoiceNumber: string;
    studentId: string;
    totalAmount: string;
    paidAmount: string;
    payments: { receivedAt: string; amount: string; refundedAmount: string }[];
  }[];
}
export const seats = (capacity: number, count: number) =>
  Math.max(0, capacity - count);
const kinds: Record<string, string> = {
  fuel: 'FUEL',
  expenses: 'EXPENSE',
  maintenance: 'MAINTENANCE',
  documents: 'DOCUMENT',
};
const person = (x?: Person) => (x ? x.firstName + ' ' + x.lastName : '—');
@Component({
  selector: 'app-operations',
  imports: [BusMap, TranslatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './operations.component.html',
  styleUrl: './operations.component.scss',
})
export class OperationsComponent implements OnInit {
  readonly busOrigin = environment.apiUrl;
  readonly data = input.required<TransportOverview>();
  readonly tool = input.required<string>();
  readonly reload = output<void>();
  readonly state = signal<Operations | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly riders = signal<Rider[]>([]);
  readonly selected = signal('');
  readonly search = signal('');
  readonly note = new FormControl('', { nonNullable: true });
  readonly api = inject(TransportService);
  readonly lang = inject(TranslateService);
  readonly day = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
  }).format(new Date());
  readonly kind = kinds;
  readonly person = person;
  readonly actions = [
    'vehicles',
    'drivers',
    'routes',
    'stops',
    'students',
    'trips',
    'fuel',
    'maintenance',
  ];
  readonly form = new FormGroup({
    vehicleId: new FormControl(''),
    routeId: new FormControl(''),
    driverId: new FormControl(''),
    staffId: new FormControl(''),
    stopId: new FormControl(''),
    yearId: new FormControl(''),
    label: new FormControl(''),
    licenseNumber: new FormControl(''),
    expiry: new FormControl(''),
    day: new FormControl(this.day),
    direction: new FormControl('PICKUP'),
    start: new FormControl('06:45'),
    end: new FormControl('07:50'),
    fee: new FormControl(0),
    distance: new FormControl(0),
    minutes: new FormControl(60),
    amount: new FormControl(0),
    quantity: new FormControl<number | null>(null),
    odometer: new FormControl<number | null>(null),
    capacity: new FormControl(40),
    lat: new FormControl<number | null>(null),
    lng: new FormControl<number | null>(null),
  });
  get f() {
    return this.form.getRawValue();
  }
  get route() {
    return this.data().routes.find((x) => x.id === this.f.routeId);
  }
  get vehicle() {
    return this.data().vehicles.find((x) => x.id === this.f.vehicleId);
  }
  get stop() {
    return this.route?.stops.find((x) => x.id === this.f.stopId);
  }
  routeName(id: string) {
    return this.data().routes.find((x) => x.id === id)?.name || '—';
  }
  plate(id: string) {
    return (
      this.data().vehicles.find((x) => x.id === id)?.registrationNumber || '—'
    );
  }
  match(v: string) {
    return v.toLowerCase().includes(this.search().trim().toLowerCase());
  }
  get trips() {
    return (
      this.state()?.trips.filter((x) =>
        this.match(
          [
            x.day,
            this.routeName(x.routeId),
            this.plate(x.vehicleId),
            x.status,
          ].join(' '),
        ),
      ) ?? []
    );
  }
  get logs() {
    return (
      this.state()?.records.filter(
        (x) =>
          x.kind === kinds[this.tool()] &&
          this.match(x.label + ' ' + this.plate(x.vehicleId)),
      ) ?? []
    );
  }
  get current() {
    return this.state()?.trips.find((t) => t.id === this.selected());
  }
  get ops() {
    return this.state()!;
  }
  money(n: number) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
    }).format(n);
  }
  get year() {
    return (
      this.data().academicYears.find(
        (y) =>
          y.startDate.slice(0, 10) <= this.day &&
          y.endDate.slice(0, 10) >= this.day,
      ) ?? this.data().academicYears.find((y) => y.isCurrent)
    );
  }
  get loads() {
    const counts = new Map<string, number>();
    const year = this.year;
    for (const a of this.data().allocations)
      if (
        a.academicYear.id === year?.id &&
        a.startDate.slice(0, 10) <= this.day
      )
        counts.set(a.route.id, (counts.get(a.route.id) ?? 0) + 1);
    for (const a of this.ops.rides)
      if (!a.endDate && a.yearId === year?.id)
        counts.set(a.routeId, (counts.get(a.routeId) ?? 0) + 1);
    return this.data().routes.map((route) => {
      const count = counts.get(route.id) ?? 0;
      return { route, count, free: seats(route.vehicle.capacity, count) };
    });
  }
  get totals() {
    const x = this.ops,
      d = this.data(),
      month = this.day.slice(0, 7);
    const trips = x.trips.filter((t) => t.day.startsWith(this.day));
    const expense = (k: string) =>
      this.money(
        x.records
          .filter((l) => l.kind === k && l.day.startsWith(month))
          .reduce((a, l) => a + Number(l.amount), 0),
      );
    const occupied = this.loads.reduce((n, v) => n + v.count, 0);
    const capacity = d.vehicles.reduce((n, v) => n + v.capacity, 0);
    return Object.entries({
      vehicles: d.vehicles.length,
      active: d.vehicles.filter((v) => v.status === 'ACTIVE').length,
      maintenance: d.vehicles.filter(
        (v) =>
          v.status === 'MAINTENANCE' ||
          x.records.some(
            (l) =>
              l.vehicleId === v.id &&
              l.status === 'OPEN' &&
              l.day.slice(0, 10) <= this.day,
          ),
      ).length,
      drivers: d.drivers.length,
      conductors: d.routes.filter((r) => r.conductorId).length,
      routes: d.routes.length,
      stops: d.routes.flatMap((r) => r.stops).length,
      students: d.allocations.filter(
        (a) =>
          a.academicYear.id === this.year?.id &&
          a.startDate.slice(0, 10) <= this.day,
      ).length,
      staff: x.rides.filter((r) => !r.endDate).length,
      capacity,
      occupied,
      free: seats(capacity, occupied),
      scheduled: trips.filter((t) => t.status === 'SCHEDULED').length,
      running: trips.filter(
        (t) => t.startedAt && !['COMPLETED', 'CANCELLED'].includes(t.status),
      ).length,
      completed: trips.filter((t) => t.status === 'COMPLETED').length,
      pending: x.requests.filter((r) => r.status === 'PENDING').length,
      received: this.money(
        x.invoices
          .flatMap((i) => i.payments)
          .filter((p) => p.receivedAt.startsWith(month))
          .reduce((a, p) => a + Number(p.amount) - Number(p.refundedAmount), 0),
      ),
      dues: this.money(
        x.invoices.reduce(
          (a, i) => a + Number(i.totalAmount) - Number(i.paidAmount),
          0,
        ),
      ),
      fuel: expense('FUEL'),
      service: expense('MAINTENANCE'),
      expiry: this.alerts.length,
    });
  }
  readonly reminder = signal(
    Number(localStorage.getItem('transport.reminder')) || 30,
  );
  setDays(n: number) {
    if (Number.isInteger(n) && n >= 1 && n <= 365) {
      this.reminder.set(n);
      localStorage.setItem('transport.reminder', String(n));
    }
  }
  get alerts() {
    const limit = Date.parse(this.day) + this.reminder() * 86400000;
    return [
      ...this.ops.records
        .filter((x) => x.expiry)
        .map((x) => ({
          title: this.plate(x.vehicleId) + ' · ' + x.label,
          date: x.expiry!,
        })),
      ...this.data().drivers.map((d) => ({
        title: person(d),
        date: d.licenseExpiresOn,
      })),
    ].filter((x) => Date.parse(x.date) <= limit);
  }
  ngOnInit() {
    void this.load();
    this.form.patchValue({ yearId: this.year?.id });
  }
  async load() {
    this.error.set('');
    try {
      this.state.set(
        await firstValueFrom(this.api.get<Operations>('/transport/operations')),
      );
    } catch {
      this.error.set('loadError');
    }
  }
  private map?: RouteMap;
  private cursor?: import('leaflet').CircleMarker;
  readonly history = signal<Trip['fixes']>([]);
  readonly frame = signal(0);
  async replay(id: string, host: HTMLElement) {
    this.history.set([]);
    this.map?.remove();
    try {
      const L = await import('leaflet');
      const fixes = await firstValueFrom(
        this.api.get<Trip['fixes']>('/transport/trips/' + id + '/history'),
      );
      if (!host.isConnected || this.selected() !== id || !fixes.length) return;
      this.history.set(fixes);
      this.frame.set(0);
      const map = (this.map = L.map(host));
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      }).addTo(map);
      const path = L.polyline(fixes).addTo(map);
      this.cursor = L.circleMarker(fixes[0], {
        radius: 9,
        fillOpacity: 1,
      }).addTo(map);
      requestAnimationFrame(() => {
        if (this.map === map && host.isConnected)
          map
            .invalidateSize()
            .fitBounds(path.getBounds(), { maxZoom: 17, padding: [20, 20] });
      });
    } catch {
      this.error.set('loadError');
    }
  }
  seek(index: number) {
    const p = this.history()[index];
    if (p) {
      this.frame.set(index);
      this.cursor?.setLatLng(p);
    }
  }
  ngOnDestroy() {
    this.map?.remove();
  }
  async openMap(host: HTMLElement) {
    const r = this.route;
    if (!r) return;
    const L = await import('leaflet');
    if (!host.isConnected || this.route !== r) return;
    this.map?.remove();
    const map = (this.map = L.map(host).setView([22.5, 79], 5));
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(map);
    const points: LPoint[] = [];
    for (const s of r.stops) {
      if (s.lat == null || s.lng == null) continue;
      const p: LPoint = [Number(s.lat), Number(s.lng)];
      points.push(p);
      const label = document.createElement('span');
      label.textContent = s.sequence + ' · ' + s.name;
      L.circleMarker(p, { radius: 8, fillOpacity: 1 })
        .bindTooltip(label)
        .addTo(map);
    }
    if (points.length) {
      L.polyline(points).addTo(map);
      map.fitBounds(points, { padding: [30, 30], maxZoom: 16 });
    }
    if (this.tool() === 'stops')
      map.on('click', ({ latlng }) => {
        this.form.patchValue({
          lat: +latlng.lat.toFixed(6),
          lng: +latlng.lng.toFixed(6),
        });
      });
  }
  chooseRoute() {
    this.map?.remove();
    this.map = undefined;
    const r = this.route;
    this.form.patchValue({
      stopId: '',
      vehicleId: '',
      driverId: '',
      fee: r?.monthlyFee ?? 0,
      minutes: r?.minutes ?? 60,
      distance: r?.distanceKm ?? 0,
    });
  }
  chooseVehicle() {
    this.form.patchValue({
      label: this.vehicle?.name ?? '',
      capacity: this.vehicle?.capacity ?? 40,
      expiry: this.vehicle?.insuranceExpiry?.slice(0, 10) ?? '',
    });
  }
  chooseStop() {
    const s = this.stop;
    if (s)
      this.form.patchValue({
        start: s.scheduledTime,
        end: s.dropTime ?? '',
        fee: s.monthlyFee ?? this.route?.monthlyFee ?? 0,
        lat: s.lat ?? null,
        lng: s.lng ?? null,
      });
  }
  async manifest(id: string) {
    if (this.tool() === 'tracking') {
      this.history.set([]);
      this.map?.remove();
      this.map = undefined;
      this.selected.set(id);
      return;
    }
    this.selected.set(id);
    this.riders.set([]);
    try {
      const list = await firstValueFrom(
        this.api.get<Rider[]>('/transport/trips/' + id),
      );
      if (this.selected() === id) this.riders.set(list);
    } catch {
      this.error.set('loadError');
    }
  }
  async post(path: string, body: unknown, refresh = false) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.post('/transport/' + path, body));
      this.note.reset();
      if (refresh) this.reload.emit();
      else {
        await this.load();
        if (this.selected()) await this.manifest(this.selected());
      }
    } catch {
      this.error.set('conflict');
    } finally {
      this.busy.set(false);
    }
  }
  save() {
    if (this.form.invalid || this.busy()) return;
    const v = this.f,
      {
        vehicleId,
        routeId,
        staffId,
        day,
        stopId,
        yearId,
        amount,
        odometer,
        quantity,
        label,
        expiry,
      } = v;
    switch (this.tool()) {
      case 'vehicles':
        return this.post(
          'vehicles/' + vehicleId,
          {
            name: label,
            capacity: v.capacity,
            insuranceExpiry: expiry || undefined,
          },
          true,
        );
      case 'drivers':
        return this.post(
          'drivers',
          { staffId, licenseNumber: v.licenseNumber, licenseExpiresOn: expiry },
          true,
        );
      case 'conductors':
        return this.post('conductors', { staffId, routeId }, true);
      case 'staff':
        return this.post('staff-allocations', {
          staffId,
          routeId,
          stopId,
          yearId,
        });
      case 'stops':
        return this.post(
          'stops/' + stopId,
          { pickup: v.start, drop: v.end, fee: v.fee, lat: v.lat, lng: v.lng },
          true,
        );
      case 'fares':
      case 'planner':
        return this.post(
          'routes/' + routeId + '/plan',
          { distanceKm: v.distance, minutes: v.minutes, monthlyFee: v.fee },
          true,
        );
      case 'trips':
      case 'assignments':
        return this.post('trips', {
          routeId,
          vehicleId: vehicleId || undefined,
          driverId: v.driverId || undefined,
          conductorId: staffId || undefined,
          day,
          direction: v.direction,
          start: v.start,
          end: v.end,
        });
      default:
        return this.post('records', {
          kind: kinds[this.tool()],
          vehicleId,
          day,
          label,
          amount,
          quantity,
          odometer,
          expiry: expiry || undefined,
        });
    }
  }
  upload(id: string, files: FileList | null) {
    if (files?.length) {
      const f = new FormData();
      f.set('file', files[0]);
      void this.post('records/' + id + '/file', f);
    }
  }
  async download(id: string) {
    try {
      this.saveBlob(
        await firstValueFrom(
          this.api.getBlob('/transport/records/' + id + '/file'),
        ),
        'transport-document',
      );
    } catch {
      this.error.set('loadError');
    }
  }
  saveBlob(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  print() {
    window.print();
  }
  async excel() {
    try {
      const { default: writeExcel } = await import('write-excel-file');
      await writeExcel(
        this.capacityRows.map((row) => row.map((value) => ({ value }))),
        {
          fileName: 'transport.xlsx',
          columns: [30, 24, 18, 18, 18].map((width) => ({ width })),
        },
      );
    } catch {
      this.error.set('loadError');
    }
  }
  get capacityRows(): (string | number)[][] {
    return [
      ['routes', 'vehicles', 'capacity', 'occupied', 'free'].map((x) =>
        this.lang.instant('fleet.' + x),
      ),
      ...this.loads.map((x) => [
        x.route.name,
        x.route.vehicle.registrationNumber,
        x.route.vehicle.capacity,
        x.count,
        x.free,
      ]),
    ];
  }
  csv() {
    const rows = this.capacityRows;
    this.saveBlob(
      new Blob(
        [
          '\ufeff' +
            rows
              .map((row) =>
                row
                  .map(
                    (cell) =>
                      '"' +
                      String(cell)
                        .replace(/^[=+@-]/, "'$&")
                        .replaceAll('"', '""') +
                      '"',
                  )
                  .join(','),
              )
              .join('\r\n'),
        ],
        { type: 'text/csv' },
      ),
      'transport.csv',
    );
  }
}
