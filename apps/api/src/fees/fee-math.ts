import { BadRequestException } from '@nestjs/common';
export function requireFee(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new BadRequestException(msg);
}
export function cents(val: { toString(): string }) {
  const raw = val.toString();
  requireFee(/^\d{1,8}(\.\d{1,2})?$/.test(raw), 'Invalid currency');
  const [r, p = ''] = raw.split('.');
  return Number(r) * 100 + Number(p.padEnd(2, '0'));
}
export const decimal = (p: number) =>
  Math.floor(p / 100) + '.' + String(p % 100).padStart(2, '0');
export const currentDate = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(
    new Date(),
  );
export const month = (d: Date) => d.toISOString().slice(0, 7);
export function calendar(y: { startDate: Date; endDate: Date }) {
  const result: string[] = [],
    d = new Date(y.startDate);
  d.setUTCDate(1);
  while (d <= y.endDate) {
    result.push(month(d));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return result;
}
export type Line = {
  invoice: string;
  period: string;
  scope: string;
  name: string;
  original: number;
  discount: number;
  paid: number;
  journey: unknown;
  dueDate: string;
};
export const due = (x: Line) => x.original - x.discount - x.paid;
export function distribute(
  rows: Line[],
  amount: number,
  scope: string,
  selected: string[] = [],
) {
  requireFee(
    Number.isSafeInteger(amount) && amount > 0 && amount <= 2_000_000_000,
    'Invalid amount',
  );
  let remaining = amount;
  const eligible = rows
    .filter((r) => scope === 'ALL' || r.scope === scope)
    .sort(
      (a, b) =>
        Number(selected.includes(b.period)) -
          Number(selected.includes(a.period)) ||
        a.period.localeCompare(b.period) ||
        a.scope.localeCompare(b.scope),
    );
  const split = eligible.map((r) => {
    const applied = Math.min(remaining, Math.max(0, due(r)));
    remaining -= applied;
    return { ...r, applied, balance: due(r) - applied };
  });
  return { split, remaining };
}
export function reduceFees(
  lines: { name: string; original: number; discount: number; scope: string }[],
  rule: { kind: string; scope: string; components: string[]; value: number },
) {
  const parts = lines.filter(
    (l) =>
      (rule.scope === 'ALL' || l.scope === rule.scope) &&
      (!rule.components.length || rule.components.includes(l.name)),
  );
  let left = rule.value;
  for (const part of parts) {
    const net = part.original - part.discount;
    const cut =
      rule.kind === 'WAIVE'
        ? net
        : rule.kind === 'PERCENT'
          ? Math.floor((net * rule.value + 5000) / 10000)
          : Math.min(left, net);
    requireFee(cut >= 0 && cut <= net, 'Concession exceeds charge');
    part.discount += cut;
    left -= cut;
  }
  return rule.kind === 'FIXED' && parts.length ? left : 0;
}
