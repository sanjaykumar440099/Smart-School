import {
  Component,
  computed,
  inject,
  output,
  signal,
  OnInit,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { TranslatePipe } from "@ngx-translate/core";
import { firstValueFrom } from "rxjs";
import {
  AdmissionsService,
  AdmissionLead,
} from "../services/admissions.service";

export function isDue(l: AdmissionLead, day: string) {
  return (
    l.status === "FOLLOW_UP" && !!l.followUp && l.followUp.slice(0, 10) <= day
  );
}
@Component({
  selector: "app-admissions",
  imports: [FormsModule, TranslatePipe],
  templateUrl: "./admissions.component.html",
  styleUrl: "./admissions.component.scss",
})
export class AdmissionsComponent implements OnInit {
  private api = inject(AdmissionsService);
  readonly admit = output<AdmissionLead>();
  readonly entries = signal<AdmissionLead[]>([]);
  readonly query = signal("");
  readonly filter = signal("");
  readonly busy = signal(false);
  readonly error = signal(false);
  readonly decisions = [
    "CONTACTED",
    "FOLLOW_UP",
    "REVIEW",
    "WAITLIST",
    "APPROVED",
    "REJECTED",
    "CLOSED",
  ];
  readonly statuses = ["NEW", ...this.decisions, "CONVERTED", "ADMITTED"];
  readonly options = ["", "DUE", ...this.statuses];
  readonly day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  readonly metrics = computed(() =>
    ["", "DUE", "APPROVED", "ADMITTED"].map((key) => ({
      key,
      count: this.entries().filter((l) => this.matches(l, key)).length,
    })),
  );
  readonly filtered = computed(() =>
    this.entries().filter(
      (l) =>
        this.matches(l, this.filter()) &&
        [l.name, l.phone, l.email]
          .join(" ")
          .toLowerCase()
          .includes(this.query().trim().toLowerCase()),
    ),
  );
  editing: AdmissionLead | null = null;
  adding = false;
  form = { name: "", phone: "", email: "", message: "" };
  decision = { status: "", remarks: "", followUp: "" };
  matches(l: AdmissionLead, key: string) {
    return key === "DUE" ? isDue(l, this.day) : !key || l.status === key;
  }
  ngOnInit() {
    void this.load();
  }
  async load() {
    this.busy.set(true);
    this.error.set(false);
    try {
      this.entries.set(await firstValueFrom(this.api.list()));
    } catch {
      this.error.set(true);
    } finally {
      this.busy.set(false);
    }
  }
  edit(l: AdmissionLead) {
    this.error.set(false);
    this.adding = false;
    this.editing = l;
    this.decision = {
      status: this.decisions.includes(l.status) ? l.status : "CONTACTED",
      remarks: l.remarks,
      followUp: l.followUp?.slice(0, 10) ?? "",
    };
  }
  async save() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(false);
    try {
      const l = this.editing;
      if (l)
        await firstValueFrom(
          this.api.decide(l.id, {
            ...this.decision,
            updatedAt: l.updatedAt,
            followUp:
              this.decision.status === "FOLLOW_UP"
                ? this.decision.followUp
                : undefined,
          }),
        );
      else
        await firstValueFrom(
          this.api.add({ ...this.form, email: this.form.email || undefined }),
        );
      this.adding = false;
      this.editing = null;
      this.form = { name: "", phone: "", email: "", message: "" };
      this.filter.set("");
      this.query.set("");
      await this.load();
    } catch {
      this.error.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
