import { SessionService } from "../../../../core/auth/session.service";
import { HttpErrorResponse } from "@angular/common/http";
import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  ViewChild,
  ElementRef,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { toObservable, takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { catchError, firstValueFrom, of, switchMap } from "rxjs";
import { confirmAction } from "../../../../../../../web/src/app/core/feedback/admin-alerts";
import { SchoolDashboardService } from "../../services/school-dashboard.service";
import {
  canPerform,
  SidebarService,
} from "../../../../core/navigation/sidebar.service";
import {
  ClassesService,
  type Grade,
  type Group,
} from "./services/classes.service";

@Component({
  imports: [FormsModule, TranslatePipe, RouterLink],
  templateUrl: "./classes.page.html",
  styleUrl: "./classes.page.scss",
})
export class ClassesPage {
  private readonly account = inject(SessionService);
  private readonly attendanceManage = canPerform("school:attendance:manage");
  private readonly attendanceRead = canPerform("school:attendance:read");
  readonly canAssign = () =>
    this.account.session()?.role === "SCHOOL_ADMIN" &&
    this.attendanceManage() &&
    this.attendanceRead() &&
    this.nav.can("/school/attendance");
  readonly owners = signal<
    { id: string; firstName: string; lastName: string }[]
  >([]);
  ownerId = "";
  room = "";
  ownerSection?: Group;
  @ViewChild("ownerDialog") ownerDialog!: ElementRef<HTMLDialogElement>;
  async openOwner(row: Grade, section: Group) {
    const year = this.year()?.id;
    if (!year || this.busy() || !this.canAssign()) return;
    this.error.set("");
    this.busy.set(true);
    this.success.set(false);
    try {
      const data = await firstValueFrom(this.api.owners(year, section.id));
      if (this.year()?.id !== year || this.destroyRef.destroyed) return;
      this.ownerId = data.homeroom?.staffMemberId ?? "";
      this.room = data.homeroom?.room ?? "";
      this.owners.set(data.teachers ?? []);
      this.parent = row;
      this.ownerSection = section;
      this.ownerDialog.nativeElement.showModal();
    } catch {
      this.error.set("failed");
    } finally {
      this.busy.set(false);
    }
  }
  async saveOwner() {
    const academicYearId = this.year()?.id;
    if (
      !academicYearId ||
      this.locked() ||
      this.busy() ||
      !this.canAssign() ||
      !this.ownerSection ||
      !this.ownerId ||
      !this.room.trim()
    )
      return;
    this.busy.set(true);
    try {
      await firstValueFrom(
        this.api.post("/attendance/students/owner", {
          academicYearId,
          sectionId: this.ownerSection.id,
          staffMemberId: this.ownerId,
          room: this.room.trim(),
        }),
      );
      this.ownerDialog.nativeElement.close();
      this.refresh.update((n) => n + 1);
      this.success.set(true);
    } catch {
      this.error.set("ownerError");
    } finally {
      this.busy.set(false);
    }
  }
  readonly context = inject(SchoolDashboardService);
  readonly nav = inject(SidebarService);
  readonly api = inject(ClassesService);
  readonly tr = inject(TranslateService);
  readonly manage = canPerform("school:students:manage");
  readonly year = computed(() =>
    this.context
      .academicYearsState()
      .find((y) => y.id === this.context.selectedAcademicYearId()),
  );
  readonly locked = computed(() => {
    const y = this.year();
    return (
      !y ||
      !!y.archivedAt ||
      !!y.closedAt ||
      y.endDate.slice(0, 10) < new Date().toISOString().slice(0, 10)
    );
  });
  readonly rows = signal<Grade[]>([]);
  readonly list = computed(() => {
    const text = this.term().trim().toLowerCase();
    return this.rows().filter(
      (c) =>
        (this.status() === "all" ||
          (this.status() === "active"
            ? !c.archived
            : c.archived || c.sections.some((s) => s.archived))) &&
        [c.name, ...c.sections.map((s) => s.name + " " + s.teacher)].some((s) =>
          s.toLowerCase().includes(text),
        ),
    );
  });
  readonly stats = computed(() => {
    const active = this.rows().filter((c) => !c.archived);
    const groups = active.flatMap((c) => c.sections.filter((s) => !s.archived));
    return [
      active.length,
      groups.length,
      groups.reduce((n, s) => n + s.students, 0),
      groups.filter((s) => !s.teacher).length,
    ];
  });
  readonly refresh = signal(0);
  readonly term = signal("");
  readonly status = signal("active");
  readonly page = signal(0);
  readonly busy = signal(false);
  readonly error = signal("");
  readonly success = signal(false);
  readonly loading = signal(true);
  expanded = "";
  parent?: Grade;
  record?: Grade | Group;
  draft = { name: "", sortOrder: 0, capacity: null as number | null };
  @ViewChild("editor", { static: true }) editor!: ElementRef<HTMLDialogElement>;
  constructor() {
    this.context
      .academicYears()
      .pipe(takeUntilDestroyed())
      .subscribe({
        error: () => {
          this.loading.set(false);
          this.error.set("failed");
        },
      });
    toObservable(
      computed(() => ({ id: this.year()?.id, refresh: this.refresh() })),
    )
      .pipe(
        switchMap(({ id }) => {
          if (this.editor?.nativeElement.open)
            this.editor.nativeElement.close();
          this.rows.set([]);
          this.error.set("");
          this.loading.set(!!id);
          this.page.set(0);
          return id
            ? this.api.list(id).pipe(
                catchError(() => {
                  this.error.set("failed");
                  return of([]);
                }),
              )
            : of([]);
        }),
        takeUntilDestroyed(),
      )
      .subscribe((rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      });
  }
  retry() {
    this.context
      .refreshAcademicYears()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refresh.update((n) => n + 1),
        error: () => this.error.set("failed"),
      });
  }
  readonly destroyRef = inject(DestroyRef);
  names(c: Grade) {
    return (
      c.sections
        .filter((s) => !s.archived)
        .map((s) => s.name)
        .join(", ") || "—"
    );
  }
  count(c: Grade) {
    return c.sections.reduce((n, s) => n + s.students, 0);
  }
  open(parent?: Grade, record?: Grade | Group) {
    this.parent = parent;
    this.record = record;
    this.error.set("");
    this.success.set(false);
    this.draft = {
      name: record?.name ?? "",
      sortOrder:
        record && "sortOrder" in record
          ? record.sortOrder
          : this.rows().length + 1,
      capacity: record && "capacity" in record ? record.capacity : null,
    };
    this.editor.nativeElement.showModal();
  }
  async action(
    mode: "save" | "archive" | "delete",
    parent?: Grade,
    record?: Grade | Group,
  ) {
    if (mode === "save") {
      parent = this.parent;
      record = this.record;
    }
    const id = this.year()?.id;
    if (!id || this.locked() || !this.manage() || this.busy()) return;
    if (
      mode !== "save" &&
      (!record ||
        !(await confirmAction(
          this.tr.instant(
            "catalog." +
              (mode === "delete"
                ? "deleteConfirm"
                : record.archived
                  ? "restoreConfirm"
                  : "archiveConfirm"),
          ) +
            " " +
            record.name,
        )))
    )
      return;
    if (id !== this.year()?.id || this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    this.success.set(false);
    const source = mode === "save" ? this.draft : record!;
    const body = {
      name: source.name.trim(),
      ...(parent
        ? { capacity: "capacity" in source ? source.capacity : null }
        : { sortOrder: "sortOrder" in source ? source.sortOrder : 0 }),
    };
    try {
      await firstValueFrom(
        this.api.save(id, parent?.id, record?.id, mode === "delete", {
          ...body,
          archived: mode === "archive" ? !record?.archived : !!record?.archived,
        }),
      );
      if (this.year()?.id === id) {
        if (this.editor.nativeElement.open) this.editor.nativeElement.close();
        this.expanded = parent?.id ?? this.expanded;
        this.refresh.update((n) => n + 1);
        this.success.set(true);
      }
    } catch (e) {
      const reason = e instanceof HttpErrorResponse ? e.error?.message : "";
      this.error.set(
        [
          "IN_USE",
          "ARCHIVED",
          "DUPLICATE",
          "FULL_SECTION",
          "YEAR_LOCKED",
        ].includes(reason)
          ? reason
          : e instanceof HttpErrorResponse && e.status === 409
            ? "DUPLICATE"
            : "failed",
      );
    } finally {
      this.busy.set(false);
    }
  }
}
