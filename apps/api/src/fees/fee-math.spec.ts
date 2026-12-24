import { describe, it, expect } from 'vitest';
import {
  cents,
  decimal,
  distribute,
  reduceFees,
  calendar,
  type Line,
} from './fee-math.js';
function sample(bus = false): Line[] {
  return ['2026-04', '2026-05', '2026-06'].flatMap((period) =>
    [350, 100, 50, ...(bus ? [300] : [])].map((amount, i) => ({
      invoice: period + (i === 3 ? 'B' : 'A'),
      period,
      name: ['Tuition', 'Computer', 'Library', 'Bus'][i],
      scope: i === 3 ? 'TRANSPORT' : 'ACADEMIC',
      original: amount * 100,
      paid: 0,
      discount: 0,
      journey: null,
      dueDate: period + '-10',
    })),
  );
}
describe('academic and bus ledger', () => {
  it.each([
    [400, 400, 0, 0, 0],
    [500, 500, 0, 0, 0],
    [600, 500, 100, 0, 0],
    [1300, 500, 500, 300, 0],
    [1500, 500, 500, 500, 0],
    [1600, 500, 500, 500, 100],
  ])('allocates ₹%i without losing money', (value, a, b, c, credit) => {
    const { split, remaining } = distribute(sample(), value * 100, 'ALL');
    expect(
      [0, 3, 6].map((i) =>
        split.slice(i, i + 3).reduce((n, x) => n + x.applied, 0),
      ),
    ).toEqual([a * 100, b * 100, c * 100]);
    expect(remaining).toBe(credit * 100);
  });
  it('prioritises academics within a month', () =>
    expect(
      distribute(sample(true), 60000, 'ALL')
        .split.slice(0, 4)
        .map((x) => x.balance),
    ).toEqual([0, 0, 0, 20000]));
  it('excludes transport from default discount', () => {
    const rows = sample(true).slice(0, 4);
    reduceFees(rows, {
      kind: 'FIXED',
      value: 10000,
      scope: 'ACADEMIC',
      components: [],
    });
    expect(distribute(rows, 45000, 'ALL').split.map((x) => x.balance)).toEqual([
      0, 0, 0, 25000,
    ]);
  });
  it('handles prior payments and selected months', () => {
    const rows = sample();
    rows[3].paid = 30000;
    expect(
      distribute(rows, 6500, 'ALL', ['2026-05'])
        .split.slice(0, 2)
        .map((x) => x.applied),
    ).toEqual([5000, 1500]);
  });
  it('isolates transport credit', () =>
    expect(distribute(sample(true), 100000, 'TRANSPORT').remaining).toBe(
      10000,
    ));
  it('isolates waived items', () => {
    const rows = sample(true);
    reduceFees(rows, {
      kind: 'WAIVE',
      value: 0,
      scope: 'ALL',
      components: ['Computer'],
    });
    expect(rows.map((x) => x.discount).slice(0, 4)).toEqual([0, 10000, 0, 0]);
  });
  it('rounds half paise', () => {
    const rows = sample();
    rows[0].original = 101;
    reduceFees(rows, {
      kind: 'PERCENT',
      scope: 'ACADEMIC',
      value: 5000,
      components: [],
    });
    expect(rows[0].discount).toBe(51);
  });
  it('checks dates across years', () =>
    expect(
      calendar({
        startDate: new Date('2026-12-10'),
        endDate: new Date('2027-01-01'),
      }),
    ).toEqual(['2026-12', '2027-01']));
  it('rejects fractional paise', () => {
    expect(() => cents('1.001')).toThrow();
    expect(decimal(cents('1.05'))).toBe('1.05');
  });
  it.each([0, -1, 0.2, Infinity])('rejects invalid tender %s', (v) =>
    expect(() => distribute(sample(), v, 'ALL')).toThrow(),
  );
});
