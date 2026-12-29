import { Component, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule } from "@angular/forms";
import { HttpClient } from "@angular/common/http";
import { finalize } from "rxjs";
import { LanguageService } from "../../../core/i18n/language.service";
import { DatePickerComponent } from "../../school/students/date-picker/date-picker.component";

export const flags = {
  enabled: ["Enable online results", "ऑनलाइन परिणाम चालू करें"],
  menu: ["Show Results menu", "परिणाम मेनू दिखाएँ"],
  download: ["Download PDF", "पीडीएफ डाउनलोड"],
  print: ["Print marksheet", "अंकपत्र प्रिंट करें"],
  attendance: ["Attendance", "उपस्थिति"],
  grades: ["Subject grades", "विषय ग्रेड"],
  rank: ["Published rank", "प्रकाशित स्थान"],
  teacher: ["Teacher remarks", "शिक्षक टिप्पणी"],
  principal: ["Principal remarks", "प्रधानाचार्य टिप्पणी"],
  affiliation: ["Affiliation details", "संबद्धता विवरण"],
  photo: ["Photo if authorized", "अनुमत छात्र चित्र"],
  announce: ["Homepage announcement", "मुखपृष्ठ घोषणा"],
};
const fields = {
  heading: ["Heading", "शीर्षक"],
  headingHi: ["Heading in Hindi", "हिन्दी शीर्षक"],
  footer: ["Footer message", "पाद संदेश"],
  footerHi: ["Footer in Hindi", "हिन्दी पाद संदेश"],
  alert: ["Announcement", "घोषणा"],
  alertHi: ["Announcement in Hindi", "हिन्दी घोषणा"],
  affiliationNumber: ["Affiliation number", "संबद्धता संख्या"],
  registrationNumber: ["Registration number", "पंजीकरण संख्या"],
};
interface Exam {
  id: string;
  name: string;
  status: string;
  academicYear: { name: string };
}
export function localDate(s: string) {
  if (!s) return "";
  const d = new Date(s);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
@Component({
  imports: [ReactiveFormsModule, DatePickerComponent],
  templateUrl: "./result-settings.html",
  styleUrl: "./result-settings.scss",
})
export class ResultSettings {
  readonly lang = inject(LanguageService);
  t(en: string, hi: string) {
    return this.lang.currentLanguage() === "hi" ? hi : en;
  }
  readonly flags = Object.entries(flags);
  readonly fields = Object.entries(fields);
  readonly exams = signal<Exam[]>([]);
  readonly message = signal("");
  readonly busy = signal(true);
  private http = inject(HttpClient);
  private url = "/api/v1/school/website/result-settings";
  readonly form = inject(FormBuilder).nonNullable.group({
    enabled: false,
    menu: false,
    download: false,
    print: false,
    grades: false,
    attendance: false,
    rank: false,
    teacher: false,
    principal: false,
    photo: false,
    affiliation: false,
    announce: false,
    verification: "parent",
    from: "",
    until: "",
    heading: "",
    headingHi: "",
    footer: "",
    footerHi: "",
    alert: "",
    alertHi: "",
    signature: "",
    seal: "",
    affiliationNumber: "",
    registrationNumber: "",
    exams: new FormBuilder().nonNullable.control<string[]>([]),
  });
  constructor() {
    this.http
      .get<{
        config: ReturnType<ResultSettings["form"]["getRawValue"]>;
        exams: Exam[];
      }>(this.url)
      .subscribe({
        next: (x) => {
          this.exams.set(x.exams);
          this.form.patchValue({
            ...x.config,
            from: localDate(x.config.from).slice(0, 10),
            until: localDate(x.config.until).slice(0, 10),
            exams: x.config.exams.filter((id) =>
              x.exams.some((e) => e.id === id && e.status === "COMPLETED"),
            ),
          });
          this.busy.set(false);
        },
        error: () =>
          this.message.set(
            this.t("Unable to open settings.", "सेटिंग नहीं खुल सकी।"),
          ),
      });
  }
  get minUntilDate(): string | null {
    const from = this.form.controls.from.value?.slice(0, 10);
    if (!from) return null;
    const [year, month, day] = from.split("-").map(Number);
    const next = new Date(year, month - 1, day + 1);
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
  }

  toggle(id: string) {
    const f = this.form.controls.exams;
    f.setValue(
      f.value.includes(id) ? f.value.filter((x) => x !== id) : [...f.value, id],
    );
  }
  upload(event: Event, k: "signature" | "seal") {
    const el = event.target;
    if (!(el instanceof HTMLInputElement)) return;
    const file = el.files?.[0];
    if (!file) return;
    if (
      file.size > 26000 ||
      !["image/webp", "image/png", "image/jpeg"].includes(file.type)
    ) {
      el.value = "";
      this.message.set(
        this.t("Use PNG, JPEG or WebP up to 26 KB.", "२६ केबी तक का चित्र चुनें।"),
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string")
        this.form.controls[k].setValue(reader.result);
    };
    reader.readAsDataURL(file);
  }
  save() {
    const f = this.form.getRawValue();
    if (
      !f.from ||
      (f.until && f.from >= f.until) ||
      (f.enabled && !f.exams.length)
    ) {
      this.message.set(
        this.t(
          "Choose a completed exam and valid dates.",
          "पूर्ण परीक्षा और सही तिथियाँ चुनें।",
        ),
      );
      return;
    }
    this.busy.set(true);
    this.http
      .put(this.url, {
        ...f,
        from: new Date(f.from).toISOString(),
        until: f.until ? new Date(f.until).toISOString() : undefined,
      })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () =>
          this.message.set(
            this.t("Result settings saved", "परिणाम सेटिंग सहेजी गई"),
          ),
        error: () =>
          this.message.set(
            this.t(
              "Could not save. Check publication status.",
              "प्रकाशन स्थिति जाँचें।",
            ),
          ),
      });
  }
}
