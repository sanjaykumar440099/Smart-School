import { Component, inject, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { RouterLink } from '@angular/router';
import { TimetableService } from '../../services/timetable.service';
import { Slot } from '../../models/timetable';

@Component({
  selector: 'tt-period-card',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './period-card.component.html',
  styleUrl: './period-card.component.scss',
})
export class PeriodCardComponent {
  readonly tt = inject(TimetableService);
  slot = input.required<Slot>();
  date = input.required<string>();
  open = signal(false);
}
