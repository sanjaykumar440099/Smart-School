import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { RouterLink } from '@angular/router';
import { TimetableService } from '../../services/timetable.service';
import { ScheduleSummaryComponent } from '../../components/schedule-summary/schedule-summary.component';
import { PeriodCardComponent } from '../../components/period-card/period-card.component';
@Component({
  providers: [TimetableService],
  selector: 'tt-my-timetable',
  imports: [TranslatePipe, RouterLink, ScheduleSummaryComponent, PeriodCardComponent],
  templateUrl: './my-timetable.page.html',
  styleUrl: './my-timetable.page.scss',
})
export class MyTimetablePage {
  readonly tt = inject(TimetableService);
  ngOnInit() {
    void this.tt.load();
    this.tt.store.refreshPage = () => this.tt.load(this.tt.mode(), this.tt.selected());
  }
  ngOnDestroy() {
    this.tt.store.refreshPage = undefined;
  }
}
