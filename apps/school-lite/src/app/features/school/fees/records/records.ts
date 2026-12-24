import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeeWorkspace } from '../services/fee-workspace.service';
import { RouterLink } from '@angular/router';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'fee-records',
  imports: [FormsModule, RouterLink],
  templateUrl: './records.html',
  styleUrl: './records.scss',
})
export class FeeRecords {
  s = inject(FeeWorkspace);
  states = ['paid', 'partial', 'advance', 'waived', 'overdue', 'upcoming'];
  translate(k: string) {
    return this.s.t(
      k,
      ['भुगतान', 'आंशिक', 'अग्रिम', 'माफ़', 'विलंबित', 'आगामी'][
        this.states.indexOf(k)
      ],
    );
  }
  remind() {
    this.s.remind(
      this.s.register
        .filter((x) => !this.s.checked.size || this.s.checked.has(x.id))
        .map((x) => x.id),
    );
  }
}
