import {SchoolDashboardService} from '../services/school-dashboard.service';
import { Component, input, output, inject, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe,TranslateService } from '@ngx-translate/core';
import { FormsModule } from '@angular/forms';
import {
  Workspace,
  Student,
  Ride,
  counts,
  schoolYear,
  full,
  today,
} from './models';

@Component({
  selector: 'student-allocation',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './student-allocation.html',
  styleUrls: ['./transport.page.scss', './student-allocation.scss'],
})
export class StudentAllocation implements OnInit {
  private readonly yearContext=inject(SchoolDashboardService);
  data = input.required<Workspace>();
  returnBus = input('');
  busy = input(false);
  save = output<unknown>();
  endRide = output<{id:string;effective:string;action:string}>();
 locale=inject(TranslateService)
 t(a:string,b:string){return this.locale.getCurrentLang()==='hi'?b:a}
 start=today().slice(0,7);end='';mode='DEFAULT';amount=0;action='STOP'
 fare(stop?:string,mode=this.mode,amount=this.amount){const base=this.route?.stops.find(x=>x.id===stop)?.monthlyFee??this.route?.monthlyFee??0;return mode==='FREE'?0:mode==='CUSTOM'?amount:mode==='DISCOUNT'?base-amount:base}
  private params = inject(ActivatedRoute).snapshot.queryParamMap;
  year = '';
  bus = '';
  filter = '';
  section = '';
  pickup = '';
  grade = '';
  query = '';
  assigned = false;
  changing?: Ride;
  removing?: Ride;
  picks = new Map<string, string>();
  full = full;
  ngOnInit() {
    this.year = this.yearContext.preferredYear(this.data().academicYears) || schoolYear(this.data())?.id || '';
    const student = this.data().students.find(
      (s) => s.id === this.params.get('studentId'),
    );
    const ride = student && this.ride(student);
    this.bus =
      this.returnBus() ||
      this.params.get('busId') ||
      this.data().routes.find((r) => r.id === ride?.route.id)?.vehicleId ||
      '';
    if (student) {
      this.query = student.admissionNumber;
      this.assigned = !!ride;
      if (!ride) this.picks.set(student.id, '');
    }
  }
  get vehicle() {
    return this.data().vehicles.find((b) => b.id === this.bus);
  }
  get route() {
    return this.data().routes.find((r) => r.vehicleId === this.bus);
  }
  get driver() {
    return this.data().drivers.find(
      (d) => d.id === this.vehicle?.assignedDriverId,
    );
  }
  get used() {
    return counts(this.data(), this.route, this.year).total;
  }
  get available() {
    return (this.vehicle?.capacity ?? 0) - this.used;
  }
  get left() {
    return (
      this.available -
      this.picks.size +
      (this.changing?.route.id === this.route?.id && this.changing ? 1 : 0)
    );
  }
  get valid() {
    return (
      this.vehicle?.status === 'ACTIVE' &&
      this.route?.status === 'ACTIVE' &&
      this.driver?.status === 'ACTIVE' &&
      this.driver.licenseExpiresOn.slice(0, 10) >= today()
    );
  }
  get ready() {
    return (
      this.valid &&
      this.picks.size > 0 &&
      this.left >= 0 &&
      [...this.picks.values()].every((id) =>
        this.route?.stops.some((s) => s.id === id),
      )
    );
  }
  get buses() {
    return this.data()
      .vehicles.map((b) => ({
        id: b.id,
        label:
          b.busNumber +
          ' · ' +
          (this.data().routes.find((r) => r.vehicleId === b.id)?.name ?? '—'),
      }))
      .filter(
        (b) =>
          b.id === this.bus ||
          b.label.toLowerCase().includes(this.filter.toLowerCase()),
      );
  }
  enrollment(s: Student) {
    return s.enrollments.find((e) => e.academicYearId === this.year);
  }
  ride(s: Student) {
    return this.data().allocations.find(
      (a) => a.student.id === s.id && a.academicYear.id === this.year,
    );
  }
  get grades() {
    return [
      ...new Set(
        this.data()
          .students.map((s) => this.enrollment(s)?.section?.schoolClass.name)
          .filter(Boolean),
      ),
    ];
  }
  get sections() {
    return [
      ...new Set(
        this.data()
          .students.map((s) => this.enrollment(s)?.section)
          .filter((s) => !this.grade || s?.schoolClass.name === this.grade)
          .map((s) => s?.name)
          .filter(Boolean),
      ),
    ];
  }
  get rows() {
    const rides = new Map(
      this.data()
        .allocations.filter((a) => a.academicYear.id === this.year)
        .map((a) => [a.student.id, a]),
    );
    const route = this.route;
    return this.data().students.filter((s) => {
      const e = this.enrollment(s),
        a = rides.get(s.id);
      if (this.changing) return s.id === this.changing.student.id;
      return (
        e &&
        (this.assigned
          ? a &&
            a.route.id === route?.id &&
            (!this.pickup || this.pickup === a.pickupStop.id)
          : !a) &&
        (!this.grade || this.grade === e.section?.schoolClass.name) &&
        (!this.section || this.section === e.section?.name) &&
        [full(s), s.admissionNumber, e.rollNumber]
          .join(' ')
          .toLowerCase()
          .includes(this.query.trim().toLowerCase())
      );
    });
  }
  reset(assigned = false) {
    this.pickup = '';
    this.picks.clear();
    this.assigned = assigned;
    this.changing = undefined;
    this.removing = undefined;
  }
  toggle(id: string, on: boolean) {
    if (on) this.picks.set(id, '');
    else this.picks.delete(id);
  }
  checked(list: Student[]) {
    return list.every((s) => this.picks.has(s.id));
  }
  all(on: boolean) {
    for (const s of this.rows)
      if (!on || !this.picks.has(s.id)) this.toggle(s.id, on);
  }
  bulk(id: string) {
    for (const key of this.picks.keys()) this.picks.set(key, id);
  }
  change(a: Ride) {
    this.reset();
    this.changing = a;
    this.picks.set(a.student.id, a.pickupStop.id);
  }
  submit() {
    if (this.ready)
      this.save.emit({
        routeId: this.route?.id,
        busId: this.bus,
        academicYearId: this.year,
        items: [...this.picks].map(([studentId, pickupStopId]) => ({
          studentId,
          pickupStopId,start:this.start,end:this.end||undefined,mode:this.mode,amount:Math.round(this.amount*100),
          allocationId: this.changing?.id,
        })),
      });
  }
}
