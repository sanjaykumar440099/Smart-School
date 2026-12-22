import { HttpErrorResponse } from '@angular/common/http';
import { Component, ChangeDetectorRef, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { TransportService } from '../services/transport.service';
import { Bus, Driver, Route, Workspace, counts, full, today } from './models';
import { RouteDesigner } from './route-designer';
import { StudentAllocation } from './student-allocation';
export type TransportOverview = import('./legacy-overview').TransportOverview;
@Component({
  selector: 'app-school-transport-page',
  imports: [
    FormsModule,
    TranslatePipe,
    RouterLink,
    RouteDesigner,
    StudentAllocation,
  ],
  templateUrl: './transport.page.html',
  styleUrl: './transport.page.scss',
})
export class SchoolTransportPage implements OnInit {
  readonly tool: string =
    inject(ActivatedRoute).snapshot.data['tool'] ?? 'vehicles';
  private api = inject(TransportService);
  private cd = inject(ChangeDetectorRef);
  data?: Workspace;
  loading = true;
  saving = false;
  error = '';
  returnBus = '';
  success = false;
  query = '';
  editor = false;
  readOnly = false;
  route?: Route;
  full = full;
  today = today();
  bus = this.blankBus();
  driver = this.blankDriver();
  blankBus() {
    return {
      id: '',
      busNumber: '',
      registrationNumber: '',
      vehicleType: 'BUS',
      capacity: 40,
      driverId: '',
      routeId: '',
      active: true,
      photo: '',
      remarks: '',
    };
  }
  blankDriver() {
    return {
      id: '',
      name: '',
      phone: '',
      licenseNumber: '',
      licenseExpiresOn: '',
      staffId: '',
      busId: '',
      address: '',
      emergency: '',
      photo: '',
      active: true,
    };
  }
  private preselect =
    inject(ActivatedRoute).snapshot.queryParamMap.get('busId');
  async ngOnInit() {
    await this.load();
    if (this.data && this.tool === 'routes' && this.preselect) {
      this.open(undefined, undefined, this.routeOf(this.preselect));
      this.cd.markForCheck();
    }
  }
  toggle(b?: Bus, d?: Driver) {
    this.open(b, d);
    this.editor = false;
    this.bus.active = !this.bus.active;
    this.driver.active = !this.driver.active;
    void this.saveProfile();
  }
  async load() {
    this.loading = true;
    this.error = '';
    try {
      this.data = await firstValueFrom(
        this.api.get<Workspace>('/transport/admin'),
      );
      for (const r of this.data.routes) {
        if (r.stops.at(-1)?.name === 'School') r.stops = r.stops.slice(0, -1);
      }
    } catch {
      this.error = 'load';
    } finally {
      this.loading = false;
      this.cd.markForCheck();
    }
  }
  match(...fields: string[]) {
    return fields
      .join(' ')
      .toLowerCase()
      .includes(this.query.trim().toLowerCase());
  }
  routeOf(busId: string) {
    return this.data?.routes.find((x) => x.vehicleId === busId);
  }
  driverOf(id: string) {
    return this.data?.drivers.find((x) => x.id === id);
  }
  busOf(id: string) {
    return this.data?.vehicles.find((x) => x.assignedDriverId === id);
  }
  seats(route?: Route) {
    return this.data ? counts(this.data, route) : { students: 0, total: 0 };
  }
  open(b?: Bus, d?: Driver, r?: Route, view = false) {
    this.readOnly = view;
    this.success = false;
    this.error = '';
    this.bus = b
      ? {
          ...this.blankBus(),
          ...b,
          photo: b.photo ?? '',
          driverId: b.assignedDriverId ?? '',
          routeId: this.routeOf(b.id)?.id ?? '',
          active: b.status === 'ACTIVE',
        }
      : this.blankBus();
    this.driver = d
      ? {
          ...this.blankDriver(),
          ...d,
          staffId: d.staffId ?? '',
          photo: d.photo ?? '',
          name: full(d),
          busId: this.busOf(d.id)?.id ?? '',
          licenseExpiresOn: d.licenseExpiresOn.slice(0, 10),
          active: d.status === 'ACTIVE',
        }
      : this.blankDriver();
    this.route = r;
    this.editor = true;
  }
  employee() {
    const e = this.data?.employees.find((x) => x.id === this.driver.staffId);
    this.driver.name = e ? full(e) : '';
    this.driver.phone = e?.phone ?? '';
  }
  selectRoute() {
    const route = this.data?.routes.find((r) => r.id === this.bus.routeId);
    if (route && !this.bus.driverId) this.bus.driverId = route.driverId;
  }
  photo(file?: File) {
    if (!file) return;
    if (
      file.size > 256000 ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    ) {
      this.error = 'photoError';
      return;
    }
    const target = this.tool === 'vehicles' ? this.bus : this.driver;
    const reader = new FileReader();
    reader.onload = () => {
      target.photo = String(reader.result);
      this.error = '';
      this.cd.markForCheck();
    };
    reader.readAsDataURL(file);
  }
  async saveProfile() {
    const b = this.bus,
      d = this.driver;
    if (
      this.tool === 'vehicles' &&
      this.data?.vehicles.some(
        (v) =>
          v.id !== b.id &&
          (v.busNumber?.toUpperCase() === b.busNumber.trim().toUpperCase() ||
            v.registrationNumber.toUpperCase() ===
              b.registrationNumber.trim().toUpperCase()),
      )
    ) {
      this.error = 'duplicateBus';
      return;
    }
    if (this.tool === 'vehicles')
      await this.save('buses', {
        id: b.id || undefined,
        busNumber: b.busNumber,
        registrationNumber: b.registrationNumber,
        capacity: b.capacity,
        vehicleType: b.vehicleType,
        remarks: b.remarks || undefined,
        active: b.active,
        photo: b.photo || undefined,
        driverId: b.driverId || undefined,
        routeId: b.routeId || undefined,
      });
    else
      await this.save('driver-profile', {
        id: d.id || undefined,
        name: d.name,
        staffId: d.staffId || undefined,
        busId: d.busId || undefined,
        phone: d.phone,
        licenseNumber: d.licenseNumber,
        licenseExpiresOn: d.licenseExpiresOn,
        active: d.active,
        address: d.address || undefined,
        emergency: d.emergency || undefined,
        photo: d.photo || undefined,
      });
  }
  async save(path: string, body: unknown) {
    if (this.saving) return;
    this.saving = true;
    this.error = '';
    this.success = false;
    try {
      await firstValueFrom(this.api.post('/transport/' + path, body));
      if (
        this.tool === 'students' &&
        body &&
        typeof body === 'object' &&
        'busId' in body &&
        typeof body.busId === 'string'
      )
        this.returnBus = body.busId;
      this.editor = false;
      this.success = true;
      await this.load();
    } catch (e) {
      const code = e instanceof HttpErrorResponse ? e.error?.message : '';
      this.error =
        typeof code === 'string' &&
        [
          'expired',
          'duplicateBus',
          'duplicateDriver',
          'invalidStop',
          'duplicateStop',
          'allocated',
          'capacity',
          'linkedRoute',
          'stopUsed',
          'inUse',
          'inactive',
          'employee',
          'duplicate',
          'needDriver',
          'maps',
          'year',
          'enrollment',
          'campus',
        ].includes(code)
          ? code
          : 'failed';
    } finally {
      this.saving = false;
      this.cd.markForCheck();
    }
  }
}
