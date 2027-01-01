import { HttpErrorResponse } from "@angular/common/http";
import {
  Component,
  inject,
  signal,
  ViewChild,
  ElementRef,
  computed,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import {
  catchError,
  firstValueFrom,
  of,
  type Observable,
  switchMap,
} from "rxjs";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { confirmAction } from "../../../../../../../web/src/app/core/feedback/admin-alerts";
import { SchoolDashboardService } from "../../services/school-dashboard.service";
import { canPerform } from "../../../../core/navigation/sidebar.service";
import {
  SubjectsService,
  type SubjectRecord,
} from "./services/subjects.service";

@Component({
  imports: [FormsModule, TranslatePipe, RouterLink],
  templateUrl: "./subjects.page.html",
  styleUrl: "./subjects.page.scss",
})
export class SubjectsPage {
  readonly manage = canPerform("school:staff:manage");
  readonly context = inject(SchoolDashboardService);
  readonly api = inject(SubjectsService);
  readonly tr = inject(TranslateService);
  readonly rows = signal<SubjectRecord[]>([]);
  readonly busy = signal(false);
  readonly message = signal("");
  readonly term = signal("");
  readonly filtered = computed(() =>
    this.rows().filter((row) =>
      [
        row.name,
        row.code,
        ...row.assignments.map(
          (a) =>
            a.section.schoolClass.name +
            " " +
            a.section.name +
            " " +
            a.staffMember.firstName +
            " " +
            a.staffMember.lastName,
        ),
      ].some((label) =>
        label.toLowerCase().includes(this.term().toLowerCase().trim()),
      ),
    ),
  );
  id = "";
  draft = { name: "", code: "" };
  @ViewChild("editor") editor!: ElementRef<HTMLDialogElement>;
  constructor() {
    this.busy.set(true);
    this.context
      .academicYears()
      .pipe(
        switchMap((years) => {
          const year = this.context.preferredYear(years);
          if (!year) this.message.set("choose");
          return year ? this.api.list(year) : of([]);
        }),
        catchError(() => {
          this.message.set("failed");
          return of([]);
        }),
        takeUntilDestroyed(),
      )
      .subscribe((items) => {
        this.rows.set(items);
        this.busy.set(false);
      });
  }
  edit(row?: SubjectRecord) {
    this.id = row?.id ?? "";
    this.draft = { name: row?.name ?? "", code: row?.code ?? "" };
    this.message.set("");
    this.editor.nativeElement.showModal();
  }
  async run(request: Observable<unknown>, label?: string) {
    if (
      !this.manage() ||
      this.busy() ||
      (label &&
        !(await confirmAction(
          label + " — " + this.tr.instant("catalog.confirm"),
        )))
    )
      return;
    this.busy.set(true);
    this.message.set("");
    try {
      await firstValueFrom(request);
      if (this.editor.nativeElement.open) this.editor.nativeElement.close();
      this.rows.set(
        await firstValueFrom(
          this.api.list(this.context.selectedAcademicYearId()),
        ),
      );
      this.message.set("saved");
    } catch (e) {
      this.message.set(
        e instanceof HttpErrorResponse && e.status === 409
          ? e.error?.message === "IN_USE"
            ? "IN_USE"
            : "DUPLICATE"
          : "failed",
      );
    } finally {
      this.busy.set(false);
    }
  }
}
