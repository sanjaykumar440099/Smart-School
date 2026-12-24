import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeeWorkspace } from '../services/fee-workspace.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'fee-reports',
  imports: [FormsModule],
  templateUrl: './reports.html',
  styleUrl: './reports.scss',
})
export class FeeReports {
  s = inject(FeeWorkspace);
  groups = [
    'Student',
    'Class',
    'Month',
    'Bus',
    'Route',
    'Day',
    'Mode',
    'Advance',
    'Discounts',
    'Outstanding',
  ];
  group = 'Student';
  get cashBasis() {
    return ['Day', 'Mode', 'Advance'].includes(this.group);
  }
  get titles() {
    return (
      this.cashBasis
        ? [this.s.t('Received', 'प्राप्त'), this.s.t('Credit left', 'अग्रिम शेष')]
        : [
            this.s.t('Original', 'मूल'),
            this.s.t('Discount', 'छूट'),
            this.s.t('Payable', 'देय'),
          ]
    ).concat(
      [
        this.s.t('Academic paid', 'शैक्षिक भुगतान'),
        this.s.t('Transport paid', 'परिवहन भुगतान'),
      ],
      this.cashBasis
        ? []
        : [
            this.s.t('Academic due', 'शैक्षिक बकाया'),
            this.s.t('Transport due', 'परिवहन बकाया'),
          ],
    );
  }
  get results() {
    const values = new Map<string, number[]>();
    const total = this.titles.map(() => 0);
    const add = (key: string, n: number[]) => {
      const v = values.get(key) ?? n.map(() => 0);
      n.forEach((x, i) => {
        v[i] += x;
        total[i] += x;
      });
      values.set(key, v);
    };
    for (const p of this.s.filtered) {
      const id = p.name + ' · ' + p.admission;
      if (this.cashBasis) {
        for (const r of this.s.data()?.receipts ?? []) {
          const day = r.receivedAt.slice(0, 10);
          if (
            r.studentId !== p.id ||
            day < this.s.from ||
            (this.s.to && day > this.s.to) ||
            (this.s.mode && r.method !== this.s.mode) ||
            (this.group === 'Advance' && !r.available && !r.snapshot.advance)
          )
            continue;
          const part = (scope: string) =>
            r.snapshot.lines?.reduce(
              (v, x) => v + (x.scope === scope ? x.applied : 0),
              0,
            ) ?? 0;
          add(
            this.group === 'Day' ? day : this.group === 'Mode' ? r.method : id,
            [r.amount, r.available, part('ACADEMIC'), part('TRANSPORT')],
          );
        }
      } else
        for (const x of p.rows) {
          const j = x.journey,
            due = this.s.total([x]),
            bus = x.scope === 'TRANSPORT';
          if (
            (this.s.period && x.period !== this.s.period) ||
            (this.s.scope !== 'ALL' && this.s.scope !== x.scope) ||
            (this.group === 'Discounts' && !x.discount) ||
            (this.group === 'Outstanding' && !due) ||
            (['Bus', 'Route'].includes(this.group) && !bus) ||
            (this.s.routeName &&
              ![j?.bus, j?.route]
                .join(' ')
                .toLowerCase()
                .includes(this.s.routeName.toLowerCase()))
          )
            continue;
          add(
            this.group === 'Class'
              ? p.grade + '-' + p.section
              : this.group === 'Month'
                ? x.period
                : this.group === 'Route'
                  ? (j?.route ?? '—')
                  : this.group === 'Bus'
                    ? (j?.bus ?? '—')
                    : id,
            [
              x.original,
              x.discount,
              x.original - x.discount,
              bus ? 0 : x.paid,
              bus ? x.paid : 0,
              bus ? 0 : due,
              bus ? due : 0,
            ],
          );
        }
    }
    values.set(this.s.t('Grand total', 'कुल योग') + ' ∑', total);
    return [...values];
  }
}
