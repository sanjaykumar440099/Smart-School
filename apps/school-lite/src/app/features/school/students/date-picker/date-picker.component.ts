import {
  Component,
  DestroyRef,
  ElementRef,
  forwardRef,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

interface CalendarDay {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  disabled: boolean;
}

@Component({
  selector: 'app-date-picker',
  templateUrl: './date-picker.component.html',
  styleUrl: './date-picker.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DatePickerComponent),
      multi: true,
    },
  ],
})
export class DatePickerComponent implements ControlValueAccessor, OnInit {
  readonly placeholder = input('');
  readonly includeTime = input(false);
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  readonly invalid = input(false);
  readonly align = input<'start' | 'end'>('start');
  readonly inputId = input('');
  readonly opened = output<void>();

  readonly open = signal(false);
  readonly disabled = signal(false);
  readonly value = signal('');
  readonly displayText = signal('');
  readonly viewMonth = signal(new Date().getMonth());
  readonly viewYear = signal(new Date().getFullYear());
  readonly timeHour = signal('00');
  readonly timeMinute = signal('00');
  readonly menuStyle = signal({ top: '0px', bottom: 'auto', left: '0px', maxHeight: '360px' });

  private readonly triggerGroup = viewChild<ElementRef<HTMLElement>>('triggerGroup');

  readonly weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  readonly months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  readonly hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  readonly minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

  readonly todayIso = this.toIso(new Date());

  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  ngOnInit(): void {
    // Capture phase ensures outside clicks inside stopPropagation() modals still close the calendar.
    const handleOutside = (event: Event) => {
      if (!this.open()) return;
      if (event.target instanceof Node && !this.el.nativeElement.contains(event.target)) {
        this.open.set(false);
        this.onTouched();
      }
    };
    const handleReposition = () => {
      if (this.open()) this.updatePosition();
    };
    document.addEventListener('click', handleOutside, true);
    document.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('click', handleOutside, true);
      document.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    });
  }

  effectivePlaceholder(): string {
    return this.placeholder() || (this.includeTime() ? 'dd-mm-yyyy --:--' : 'dd-mm-yyyy');
  }

  datePart(iso: string): string {
    return iso.slice(0, 10);
  }

  writeValue(value: string | null): void {
    const normalized = typeof value === 'string' ? value.trim() : '';
    const timeMatch = /T(\d{2}):(\d{2})/.exec(normalized);
    if (this.includeTime() && timeMatch) {
      this.timeHour.set(timeMatch[1]);
      this.timeMinute.set(timeMatch[2]);
    }
    this.value.set(normalized);
    this.displayText.set(this.formatDisplay(normalized));
    this.syncViewToValue(this.datePart(normalized));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
    if (isDisabled) this.open.set(false);
  }

  toggleCalendar(): void {
    if (this.disabled()) return;
    const next = !this.open();
    if (next) {
      this.initOpenTime();
      this.syncViewToValue(this.datePart(this.value()) || this.datePart(this.max() || '') || this.datePart(this.min() || '') || this.todayIso);
      this.updatePosition();
      this.opened.emit();
    } else {
      this.onTouched();
    }
    this.open.set(next);
  }

  openCalendar(): void {
    if (this.disabled() || this.open()) return;
    this.initOpenTime();
    this.syncViewToValue(this.datePart(this.value()) || this.datePart(this.max() || '') || this.datePart(this.min() || '') || this.todayIso);
    this.updatePosition();
    this.opened.emit();
    this.open.set(true);
  }

  private initOpenTime(): void {
    if (!this.includeTime() || this.value()) return;
    const now = new Date();
    this.timeHour.set(String(now.getHours()).padStart(2, '0'));
    this.timeMinute.set(String(now.getMinutes()).padStart(2, '0'));
  }

  private updatePosition(): void {
    const trigger = this.triggerGroup()?.nativeElement;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const menuWidth = Math.min(284, Math.round(viewportW * 0.86));
    const estimatedHeight = this.includeTime() ? 330 : 285;
    const spaceBelow = viewportH - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const available = Math.round(openAbove ? spaceAbove - 4 : spaceBelow - 4);

    const desiredLeft = this.align() === 'end' ? rect.right - menuWidth : rect.left;
    const clampedLeft = Math.max(8, Math.min(desiredLeft, viewportW - menuWidth - 8));

    this.menuStyle.set({
      top: openAbove ? 'auto' : `${Math.round(rect.bottom + 4)}px`,
      bottom: openAbove ? `${Math.round(viewportH - rect.top + 4)}px` : 'auto',
      left: `${Math.round(clampedLeft)}px`,
      maxHeight: available < estimatedHeight ? `${Math.max(200, available)}px` : 'none',
    });
  }

  yearChoices(): number[] {
    const currentYear = new Date().getFullYear();
    const minY = this.parseYear(this.min()) ?? 1970;
    const maxY = this.parseYear(this.max()) ?? currentYear + 10;
    const start = Math.min(minY, this.viewYear());
    const end = Math.max(maxY, this.viewYear());
    const years: number[] = [];
    for (let y = end; y >= start; y--) years.push(y);
    return years;
  }

  calendarDays(): CalendarDay[] {
    const year = this.viewYear();
    const month = this.viewMonth();
    const firstOfMonth = new Date(year, month, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    const minIso = this.min()?.slice(0, 10) || null;
    const maxIso = this.max()?.slice(0, 10) || null;

    const days: CalendarDay[] = [];
    for (let i = 0; i < 42; i++) {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = this.toIso(date);
      days.push({
        iso,
        day: date.getDate(),
        inMonth: date.getMonth() === month,
        isToday: iso === this.todayIso,
        disabled: (!!minIso && iso < minIso) || (!!maxIso && iso > maxIso),
      });
    }
    return days;
  }

  prevMonth(): void {
    const month = this.viewMonth();
    if (month === 0) {
      this.viewMonth.set(11);
      this.viewYear.update((y) => y - 1);
    } else {
      this.viewMonth.set(month - 1);
    }
  }

  nextMonth(): void {
    const month = this.viewMonth();
    if (month === 11) {
      this.viewMonth.set(0);
      this.viewYear.update((y) => y + 1);
    } else {
      this.viewMonth.set(month + 1);
    }
  }

  selectDay(day: CalendarDay): void {
    if (day.disabled) return;
    this.commitIso(this.withTime(day.iso));
    this.open.set(false);
  }

  selectToday(): void {
    if (this.isDisabledIso(this.todayIso)) return;
    this.syncViewToValue(this.todayIso);
    this.commitIso(this.withTime(this.todayIso));
    this.open.set(false);
  }

  onTimeChange(hour: string, minute: string): void {
    this.timeHour.set(hour);
    this.timeMinute.set(minute);
    const currentDate = this.datePart(this.value());
    if (currentDate) {
      this.commitIso(`${currentDate}T${hour}:${minute}`);
    }
  }

  clear(): void {
    this.commitIso('');
    this.open.set(false);
  }

  canSelectToday(): boolean {
    return !this.isDisabledIso(this.todayIso);
  }

  onManualInput(raw: string): void {
    this.displayText.set(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      this.value.set('');
      this.onChange('');
      return;
    }
    const parsed = this.parseDisplayOrIso(trimmed);
    if (parsed) {
      this.value.set(parsed);
      this.syncViewToValue(this.datePart(parsed));
      this.onChange(parsed);
    }
  }

  onInputBlur(): void {
    this.onTouched();
    this.displayText.set(this.formatDisplay(this.value()));
  }

  private commitIso(iso: string): void {
    this.value.set(iso);
    this.displayText.set(this.formatDisplay(iso));
    this.onChange(iso);
    this.onTouched();
  }

  private withTime(dateIso: string): string {
    return this.includeTime() ? `${dateIso}T${this.timeHour()}:${this.timeMinute()}` : dateIso;
  }

  private isDisabledIso(iso: string): boolean {
    const minIso = this.min()?.slice(0, 10) || null;
    const maxIso = this.max()?.slice(0, 10) || null;
    return (!!minIso && iso < minIso) || (!!maxIso && iso > maxIso);
  }

  private syncViewToValue(iso: string): void {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) return;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    if (month >= 0 && month <= 11) {
      this.viewYear.set(year);
      this.viewMonth.set(month);
    }
  }

  private parseYear(iso: string | null): number | null {
    if (!iso) return null;
    const match = /^(\d{4})-/.exec(iso);
    return match ? Number(match[1]) : null;
  }

  private formatDisplay(iso: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(iso);
    if (!match) return '';
    const dateStr = `${match[3]}-${match[2]}-${match[1]}`;
    return this.includeTime() && match[4] && match[5] ? `${dateStr} ${match[4]}:${match[5]}` : dateStr;
  }

  private parseDisplayOrIso(text: string): string | null {
    let year: number;
    let month: number;
    let day: number;
    let hour = this.timeHour();
    let minute = this.timeMinute();
    const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})(?:[ T](\d{2}):(\d{2}))?$/.exec(text);
    const ymd = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(text);
    const match = dmy || ymd;
    if (!match) return null;
    if (dmy) {
      day = Number(dmy[1]);
      month = Number(dmy[2]);
      year = Number(dmy[3]);
    } else {
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
    }
    if (match[4] && match[5]) {
      const h = Number(match[4]);
      const m = Number(match[5]);
      if (h < 0 || h > 23 || m < 0 || m > 59) return null;
      hour = match[4];
      minute = match[5];
    }
    const check = new Date(year, month - 1, day);
    if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
      return null;
    }
    const dateIso = this.toIso(check);
    if (this.includeTime()) {
      this.timeHour.set(hour);
      this.timeMinute.set(minute);
      return `${dateIso}T${hour}:${minute}`;
    }
    return dateIso;
  }

  private toIso(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
