import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { TransportService } from '../services/transport.service';
import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

interface AcademicYearOption { id: string; name: string; isCurrent: boolean; startDate: string; endDate: string; }
interface TransportStop { id: string; name: string; sequence: number; scheduledTime: string; address: string | null; }
interface TransportVehicle { id: string; registrationNumber: string; vehicleType: string; make: string | null; model: string | null; capacity: number; status: string; }
interface TransportDriver { id: string; employeeNumber: string; firstName: string; lastName: string; phone: string; licenseNumber: string; licenseExpiresOn: string; status: string; }
interface TransportRoute { id: string; code: string; name: string; description: string | null; status: string; vehicle: TransportVehicle; driver: TransportDriver; stops: TransportStop[]; }
interface TransportStudent { id: string; admissionNumber: string; firstName: string; lastName: string; enrollments: { academicYearId: string; academicYear: { name: string; isCurrent: boolean } }[]; }
interface TransportAllocation { id: string; status: string; startDate: string; student: { id?: string; admissionNumber: string; firstName: string; lastName: string }; academicYear: { id: string; name: string; isCurrent: boolean }; route: TransportRoute; pickupStop: TransportStop; dropoffStop: TransportStop; }
interface TransportOverview { academicYears: AcademicYearOption[]; vehicles: TransportVehicle[]; drivers: TransportDriver[]; routes: TransportRoute[]; allocations: TransportAllocation[]; students: TransportStudent[]; }

@Component({
  selector: 'app-school-transport-page',
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink],
  templateUrl: './transport.page.html',

  styleUrl: './transport.page.scss',
})
export class SchoolTransportPage implements OnInit {
  readonly language = inject(LanguageService);
  private readonly api = inject(TransportService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  overview: TransportOverview | null = null;
  vehicleForm = { registrationNumber: '', vehicleType: 'BUS', make: '', model: '', capacity: 40 };
  driverForm = { employeeNumber: '', firstName: '', lastName: '', phone: '', licenseNumber: '', licenseExpiresOn: '' };
  routeForm = { code: '', name: '', description: '', vehicleId: '', driverId: '', stopsText: '' };
  allocationForm = { studentId: '', academicYearId: '', routeId: '', pickupStopId: '', dropoffStopId: '', startDate: '' };
  loading = true;
  saving = false;
  actionId = '';
  error = '';
  success = '';

  get years(): AcademicYearOption[] { return this.overview?.academicYears ?? []; }
  get vehicles(): TransportVehicle[] { return this.overview?.vehicles ?? []; }
  get drivers(): TransportDriver[] { return this.overview?.drivers ?? []; }
  get routes(): TransportRoute[] { return this.overview?.routes ?? []; }
  get allocations(): TransportAllocation[] { return this.overview?.allocations ?? []; }
  get activeVehicles(): TransportVehicle[] {
    const assigned = new Set(this.routes.map(({ vehicle }) => vehicle.id));
    return this.vehicles.filter((vehicle) => vehicle.status === 'ACTIVE' && !assigned.has(vehicle.id));
  }
  get eligibleStudents(): TransportStudent[] {
    return (this.overview?.students ?? []).filter((student) => student.enrollments.some((enrollment) => enrollment.academicYearId === this.allocationForm.academicYearId));
  }
  get activeRoutes(): TransportRoute[] { return this.routes.filter((route) => route.status === 'ACTIVE'); }
  get selectedRoute(): TransportRoute | undefined { return this.routes.find(({ id }) => id === this.allocationForm.routeId); }
  get activeAllocationCount(): number { return this.allocations.filter(({ status }) => status === 'ACTIVE').length; }

  async ngOnInit(): Promise<void> { await this.refresh(); }

  async refresh(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      this.overview = await firstValueFrom(this.api.get<TransportOverview>('/transport/admin'));
      if (!this.allocationForm.academicYearId) this.allocationForm.academicYearId = this.years.find(({ isCurrent }) => isCurrent)?.id ?? this.years[0]?.id ?? '';
      if (!this.routeForm.vehicleId) this.routeForm.vehicleId = this.activeVehicles[0]?.id ?? '';
      if (!this.routeForm.driverId) this.routeForm.driverId = this.availableDrivers()[0]?.id ?? '';
      if (!this.allocationForm.studentId) this.allocationForm.studentId = this.eligibleStudents[0]?.id ?? '';
      if (!this.allocationForm.routeId) this.allocationForm.routeId = this.activeRoutes[0]?.id ?? '';
      this.syncStops();
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Transport data could not be loaded.';
    } finally { this.loading = false; }
  }

  availableDrivers(): TransportDriver[] {
    const assigned = new Set(this.routes.map(({ driver }) => driver.id));
    const today = new Date().toISOString().slice(0, 10);
    return this.drivers.filter((driver) => driver.status === 'ACTIVE' && driver.licenseExpiresOn >= today && !assigned.has(driver.id));
  }

  syncStops(): void {
    const stops = this.selectedRoute?.stops ?? [];
    if (!stops.some(({ id }) => id === this.allocationForm.pickupStopId)) this.allocationForm.pickupStopId = stops[0]?.id ?? '';
    if (!stops.some(({ id }) => id === this.allocationForm.dropoffStopId)) this.allocationForm.dropoffStopId = stops[stops.length - 1]?.id ?? '';
  }

  async createVehicle(): Promise<void> {
    await this.submit('Vehicle added to the fleet.', () => firstValueFrom(this.api.post('/transport/admin/vehicles', this.vehicleForm)), () => { this.vehicleForm = { registrationNumber: '', vehicleType: 'BUS', make: '', model: '', capacity: 40 }; });
  }

  async createDriver(): Promise<void> {
    await this.submit('Driver added to the transport team.', () => firstValueFrom(this.api.post('/transport/admin/drivers', this.driverForm)), () => { this.driverForm = { employeeNumber: '', firstName: '', lastName: '', phone: '', licenseNumber: '', licenseExpiresOn: '' }; });
  }

  async createRoute(): Promise<void> {
    const stops = this.routeForm.stopsText.split(/\r?\n/).map((line) => line.split('|').map((part) => part.trim())).filter(([name]) => !!name).map(([name, scheduledTime, address]) => ({ name, scheduledTime, ...(address ? { address } : {}) }));
    if (stops.some(({ scheduledTime }) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduledTime ?? ''))) { this.error = 'Enter each stop as “name | HH:mm | optional address”.'; return; }
    const { code, name, description, vehicleId, driverId } = this.routeForm;
    await this.submit('Route and stops created.', () => firstValueFrom(this.api.post('/transport/admin/routes', { code, name, description, vehicleId, driverId, stops })), () => { this.routeForm = { code: '', name: '', description: '', vehicleId: this.activeVehicles[0]?.id ?? '', driverId: '', stopsText: '' }; });
  }

  async allocateStudent(): Promise<void> {
    const allocation = { ...this.allocationForm, ...(this.allocationForm.startDate ? {} : { startDate: undefined }) };
    await this.submit('Student transport allocation saved.', () => firstValueFrom(this.api.post('/transport/admin/allocations', allocation)), () => { this.allocationForm.studentId = ''; });
  }

  async changeStatus(kind: 'vehicles' | 'drivers' | 'routes', item: TransportVehicle | TransportDriver | TransportRoute): Promise<void> {
    const status = item.status === 'ACTIVE' ? (kind === 'vehicles' ? 'MAINTENANCE' : 'INACTIVE') : 'ACTIVE';
    await this.runAction(`${kind.slice(0, -1)} status updated.`, () => firstValueFrom(this.api.patch(`/transport/admin/${kind}/${item.id}/status`, { status })));
  }

  async endAllocation(allocation: TransportAllocation): Promise<void> {
    await this.runAction('Student allocation ended.', () => firstValueFrom(this.api.post(`/transport/admin/allocations/${allocation.id}/end`, {})));
  }

  async logout(): Promise<void> { await this.sessions.logout(); await this.router.navigateByUrl('/login'); }

  private async submit(message: string, action: () => Promise<unknown>, reset: () => void): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try { await action(); reset(); await this.refresh(); this.success = message; }
    catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The transport change could not be saved.'; }
    finally { this.saving = false; }
  }

  private async runAction(message: string, action: () => Promise<unknown>): Promise<void> {
    this.actionId = message; this.error = ''; this.success = '';
    try { await action(); await this.refresh(); this.success = message; }
    catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The transport change could not be saved.'; }
    finally { this.actionId = ''; }
  }

  private apiMessage(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !('error' in error)) return undefined;
    const response = error.error;
    return typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string' ? response.message : undefined;
  }
}
