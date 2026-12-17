import { Component, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { RouterLink } from '@angular/router';
import { TimetableService } from '../../services/timetable.service';

@Component({
  selector: 'tt-schedule-summary',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './schedule-summary.component.html',
  styleUrl: './schedule-summary.component.scss',
})
export class ScheduleSummaryComponent {
  readonly tt = inject(TimetableService);
  readonly compact = input(false);
  ngOnInit() {
    if (this.compact()) {
      this.tt.store.refreshPage = () => this.tt.load();
      void this.tt.load();
    }
  }
}
