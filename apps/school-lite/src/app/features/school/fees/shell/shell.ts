import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeeWorkspace } from '../services/fee-workspace.service';

import { FeeSetup } from '../setup/setup';
import { FeeDiscount } from '../discount/discount';
import { FeeCollection } from '../collection/collection';
import { FeeRecords } from '../records/records';
import { FeeReports } from '../reports/reports';
@Component({
  selector: 'fee-shell',
  imports: [
    FormsModule,
    FeeSetup,
    FeeDiscount,
    FeeCollection,
    FeeRecords,
    FeeReports,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  providers: [FeeWorkspace],
})
export class FeeShell {
  s = inject(FeeWorkspace);
  get title() {
    const row = [
      ['setup', 'Class-wise Fee Setup', 'कक्षावार शुल्क निर्धारण'],
      ['discount', 'Student Fee Discount', 'विद्यार्थी शुल्क छूट'],
      ['collection', 'Fee Collection', 'शुल्क संग्रह'],
      ['records', 'Monthly Fee Records', 'मासिक शुल्क विवरण'],
      ['reports', 'Fee Reports', 'शुल्क रिपोर्ट'],
    ].find((x) => x[0] === this.s.tool);
    return row ? this.s.t(row[1], row[2]) : '';
  }
  ngOnInit() {
    void this.s.run(() => this.s.load());
  }
}
