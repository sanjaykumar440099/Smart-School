import { confirmAction } from '../../../../../../../web/src/app/core/feedback/admin-alerts';
import { DatePipe } from "@angular/common";
import { ChangeDetectorRef, Component, OnInit, inject } from "@angular/core";
import {
  AbstractControl,
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from "@angular/forms";
import { RouterLink } from "@angular/router";
import { TranslatePipe } from "@ngx-translate/core";
import { TranslateService } from "@ngx-translate/core";
import { firstValueFrom } from "rxjs";
import { TenantBrandingService } from "../../../../core/tenant/tenant-branding.service";
import { DatePickerComponent } from "../../students/date-picker/date-picker.component";
import { SchoolDashboardService } from "../../services/school-dashboard.service";
import {
  AcademicYearService,
  CreateAcademicYearRequest,
} from "./academic-year.service";

type YearStatus = "CURRENT" | "UPCOMING" | "PREVIOUS" | "NOT_CURRENT";

function dateRangeValidator(
  control: AbstractControl,
): ValidationErrors | null {
  const start = control.get("startDate")?.value as string | undefined;
  const end = control.get("endDate")?.value as string | undefined;
  if (!start || !end) return null;
  return end > start ? null : { endBeforeStart: true };
}

@Component({
  selector: "app-academic-years-page",
  imports: [DatePipe, FormsModule, ReactiveFormsModule, RouterLink, TranslatePipe, DatePickerComponent],
  templateUrl: "./academic-years.page.html",
  styleUrl: "./academic-years.page.scss",
})
export class AcademicYearsPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly brand = inject(TenantBrandingService);
  private readonly api = inject(AcademicYearService);
  private readonly dashboard = inject(SchoolDashboardService);
  private readonly fb = inject(FormBuilder);
  private readonly translate = inject(TranslateService);

  years: import("../../services/school-dashboard.service").AcademicYearRecord[] = [];
  loading = true;
  saving = false;
  drawerOpen = false;
  canCreate = false;
  errorKey = "";
  successKey = "";
  search = "";
  statusFilter: "ALL" | YearStatus = "ALL";
  sortDescending = true;
  page = 1;
  readonly pageSize = 8;
  readonly Math = Math;
  readonly form = this.fb.nonNullable.group(
    {
      name: ["", [Validators.required, Validators.minLength(3), Validators.maxLength(40)]],
      startDate: ["", Validators.required],
      endDate: ["", Validators.required],
      isCurrent: [false],
    },
    { validators: dateRangeValidator },
  );

  ngOnInit(): void {
    this.dashboard.dashboard().subscribe({
      next: (access) => {
        this.canCreate =
          access.enabledModules.includes("admissions") &&
          access.permissions.includes("school:students:manage");
        this.changes.markForCheck();
      },
      error: () => { this.canCreate = false; this.changes.markForCheck(); },
    });
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorKey = "";
    this.api.getAcademicYears().subscribe({
      next: (years) => {
        this.years = years;
        this.page = 1;
        this.loading = false;
        this.changes.markForCheck();
      },
      error: () => {
        this.errorKey = "academic_years_data_unavailable";
        this.loading = false;
        this.changes.markForCheck();
      },
    });
  }

  sourceYearId='';
  copyCapacity=true;
  async changeStatus(id:string,action:string){
    if(this.saving||!this.canCreate||!await confirmAction(this.translate.instant('catalog.'+action)+' — '+this.translate.instant('catalog.confirm')))return;
    this.saving=true;
    this.errorKey='';
    try{
      await firstValueFrom(this.api.changeStatus(id,action==='closeYear'?'close':action));
      this.years=await firstValueFrom(this.api.refreshAcademicYears());
      this.successKey='catalog.saved';
    }catch(error){this.errorKey=this.apiMessage(error)}
    finally{this.saving=false;this.changes.markForCheck()}
  }
  editing='';
  readonly todayIso=new Date().toISOString().slice(0,10);
  openDrawer(year?:typeof this.years[number]): void {
    if (!this.canCreate) return;
    this.successKey = "";
    this.errorKey = "";
    this.form.reset({ name: "", startDate: "", endDate: "", isCurrent: false });
    this.sourceYearId='';
    this.editing=year?.id??'';
    if(year)this.form.reset({name:year.name,startDate:year.startDate.slice(0,10),endDate:year.endDate.slice(0,10),isCurrent:year.isCurrent});
    this.drawerOpen = true;
  }

  closeDrawer(): void {
    if (this.saving) return;
    this.drawerOpen = false;
  }

  async submit(): Promise<void> {
    if (this.saving) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    if(this.sourceYearId&&!await confirmAction(this.translate.instant('catalog.preview')))return;
    const request: CreateAcademicYearRequest = {
      ...(this.sourceYearId?{sourceYearId:this.sourceYearId,copyCapacity:this.copyCapacity}:{}),
      name: value.name.trim(),
      startDate: value.startDate,
      endDate: value.endDate,
      isCurrent: value.isCurrent,
    };
    if (
      request.isCurrent &&
      this.years.some((year) => year.isCurrent&&year.id!==this.editing) &&
      typeof window !== "undefined" &&
      !(await confirmAction(this.translate.instant("confirm_replace_current_academic_year")))
    ) {
      return;
    }
    this.saving = true;
    this.errorKey = "";
    this.successKey = "";
    try {
      const created = await firstValueFrom(this.editing?this.api.updateYear(this.editing,request):this.api.createAcademicYear(request));
      const years = await firstValueFrom(this.api.refreshAcademicYears());
      this.years = years;
      if (created.isCurrent) {
        this.dashboard.selectYear(created.id);
      }
      this.successKey = this.editing?"catalog.saved":"academic_year_created";
      this.drawerOpen = false;
      this.page = 1;
    } catch (error: unknown) {
      this.errorKey = this.apiMessage(error);
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  get filteredYears() {
    const query = this.search.trim().toLocaleLowerCase();
    return this.years
      .filter((year) => !query || year.name.toLocaleLowerCase().includes(query))
      .filter(
        (year) =>
          this.statusFilter === "ALL" || this.statusOf(year) === this.statusFilter,
      )
      .sort((a, b) => {
        const difference = a.startDate.localeCompare(b.startDate);
        return this.sortDescending ? -difference : difference;
      });
  }

  get pagedYears() {
    const start = (this.page - 1) * this.pageSize;
    return this.filteredYears.slice(start, start + this.pageSize);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredYears.length / this.pageSize));
  }

  get currentYear() {
    return this.years.find((year) => year.isCurrent) ?? null;
  }

  get upcomingCount(): number {
    return this.years.filter((year) => this.statusOf(year) === "UPCOMING").length;
  }

  statusOf(year: { startDate: string; endDate: string; isCurrent: boolean }): YearStatus {
    if (year.isCurrent) return "CURRENT";
    const today = this.dateOnly(new Date());
    if (year.startDate > today) return "UPCOMING";
    if (year.endDate < today) return "PREVIOUS";
    return "NOT_CURRENT";
  }

  toggleSort(): void {
    this.sortDescending = !this.sortDescending;
    this.page = 1;
  }

  applyFilter(): void {
    this.page = 1;
  }

  clearFilters(): void {
    this.search = "";
    this.statusFilter = "ALL";
    this.page = 1;
  }

  changePage(delta: number): void {
    this.page = Math.min(this.totalPages, Math.max(1, this.page + delta));
  }

  fieldInvalid(name: "name" | "startDate" | "endDate"): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  dateRangeInvalid(): boolean {
    return !!this.form.errors?.["endBeforeStart"] &&
      (this.form.controls.startDate.touched || this.form.controls.endDate.touched);
  }

  get minEndDate(): string | null {
    const start = this.form.controls.startDate.value;
    if (!start) return null;
    const [year, month, day] = start.split("-").map(Number);
    return this.dateOnly(new Date(year, month - 1, day + 1));
  }

  private dateOnly(value: Date): string {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  private apiMessage(error: unknown): string {
    const status =
      typeof error === "object" && error !== null && "status" in error
        ? (error as { status?: number }).status
        : undefined;
    if (status === 401) return "unauthorized_academic_year_access";
    if (status === 403) return "forbidden_academic_year_create";
    const body =
      typeof error === "object" && error !== null && "error" in error
        ? (error as { error?: unknown }).error
        : error;
    if (typeof body === "object" && body !== null) {
      const code = (body as { code?: string }).code;
      if (code === "ACADEMIC_YEAR_CONFLICT") return "academic_year_conflict";
      if (typeof (body as { message?: unknown }).message === "string") {
        return (body as { message: string }).message;
      }
    }
    return "academic_year_create_failed";
  }
}
