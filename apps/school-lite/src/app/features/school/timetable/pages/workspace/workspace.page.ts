import { Component, inject, ChangeDetectionStrategy, ViewEncapsulation } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { FormsModule } from '@angular/forms';
import { TimetableService } from '../../services/timetable.service';
@Component({
  selector: 'tt-workspace',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslatePipe, FormsModule, RouterOutlet, RouterLink],
  templateUrl: './workspace.page.html',
  styleUrl: './workspace.page.scss',
  providers: [TimetableService],
  encapsulation: ViewEncapsulation.None,
})
export class WorkspacePage {
  api = inject(TimetableService);
  route = inject(ActivatedRoute);
  mode = this.route.snapshot.routeConfig?.path;
  get db() {
    return this.api.data()!;
  }
  router = inject(Router);
  links = [
    'daily-routine',
    'manage-periods',
    'class-timetable',
    'assign-teachers',
    'teacher-timetable',
    'teacher-availability',
    'substitute-teachers',
    'teacher-workload',
    'reports',
  ];
  get active() {
    return this.router.url.split('?')[0].split('/').pop();
  }
  ngOnInit() {
    this.load();
  }
  load() {
    void this.api.run(() => this.api.reload());
  }
}
