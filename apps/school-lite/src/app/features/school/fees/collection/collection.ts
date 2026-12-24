import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeeWorkspace } from '../services/fee-workspace.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'fee-collection',
  imports: [FormsModule],
  templateUrl: './collection.html',
  styleUrl: './collection.scss',
})
export class FeeCollection {
  s = inject(FeeWorkspace);
  applied(scope: string) {
    return (
      this.s
        .preview()
        ?.lines.reduce((n, x) => n + (x.scope === scope ? x.applied : 0), 0) ??
      0
    );
  }
  balance(scope: string) {
    return (
      this.s
        .preview()
        ?.lines.reduce((n, x) => n + (x.scope === scope ? x.balance : 0), 0) ??
      0
    );
  }
}
