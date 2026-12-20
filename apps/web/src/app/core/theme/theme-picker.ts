import { Component, ElementRef, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { ThemeService, type Mode } from './theme.service';

@Component({
  selector: 'erp-theme',
  templateUrl: './theme-picker.html',
  styleUrl: './theme-picker.scss',
  host: { '[class.branding-picker]': 'branding() !== null' },
})
export class ThemePicker {
  readonly theme = inject(ThemeService);
  readonly branding = input<Mode | null>(null);
  readonly locked = input(false);
  readonly brandingChange = output<Mode>();
  readonly open = signal(false);
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  readonly options = [
    ['DEFAULT','building','School Default','विद्यालय की डिफ़ॉल्ट थीम'],
    ['LIGHT','sun','Light Mode','लाइट मोड'],
    ['DARK','moon-stars','Dark Mode','डार्क मोड'],
    ['SYSTEM','display','System Default','सिस्टम डिफ़ॉल्ट']
  ] as const;
  readonly personal = computed(() => this.branding() === null);
  readonly restricted = computed(() => this.personal() ? this.theme.policy().locked : this.locked());
  readonly selected = computed(() => {
    const choice = this.branding() ?? this.theme.choice();
    return choice === 'DEFAULT' && !this.theme.school() ? 'SYSTEM' : choice;
  });
  readonly title = computed(() => this.personal()
    ? (this.theme.hindi() ? 'स्वरूप' : 'Appearance')
    : (this.theme.hindi() ? 'विद्यालय की डिफ़ॉल्ट थीम' : 'School default appearance'));

  choose(value: Mode | 'DEFAULT', trigger: HTMLButtonElement) {
    if (this.restricted()) return;
    this.open.set(false);
    trigger.focus();
    if (!this.personal()) {
      if (value !== 'DEFAULT') this.brandingChange.emit(value);
    } else if (value !== this.selected()) {
      this.theme.setTheme(value);
    }
  }

  @HostListener('document:pointerdown', ['$event.target'])
  @HostListener('document:focusin', ['$event.target'])
  outside(target: EventTarget | null) {
    if (this.open() && target instanceof Node && !this.element.nativeElement.contains(target)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown', ['$event'])
  keyboard(event: KeyboardEvent) {
    if (this.restricted()) return;
    const host = this.element.nativeElement;
    if (event.key === 'Escape' && this.open()) {
      event.stopPropagation();
      this.open.set(false);
      host.querySelector('button')?.focus();
    }
    if (!(event.target instanceof Node) || !host.contains(event.target)) return;
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    this.open.set(true);
    requestAnimationFrame(() => {
      const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-mode]'));
      const index = buttons.findIndex(b => b === event.target);
      const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1)
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    });
  }
}
