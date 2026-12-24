export interface Item {
  period: string;
  original: number;
  discount: number;
  paid: number;
  name: string;
  scope: string;
  dueDate: string;
  invoice: string;
  journey?: { bus: string; route: string; stop: string };
  payments: {
    receiptNumber: string;
    collectionId: string;
    method: string;
    receivedAt: string;
  }[];
}
export interface Person {
  id: string;
  name: string;
  admission: string;
  roll: string;
  section: string;
  sectionId: string;
  grade: string;
  classId: string;
  parent?: { firstName: string; lastName: string; phone: string };
  rows: Item[];
}
export interface Head {
  name: string;
  amount: number;
  months: string[];
  frequency: string;
  audience: string;
}
export interface Preview {
  lines: (Item & { applied: number; balance: number })[];
  remaining: number;
  advance: number;
}
export interface Receipt {
  id: string;
  studentId: string;
  method: string;
  amount: number;
  reference: string;
  available: number;
  number: number;
  receivedAt: string;
  snapshot: Preview;
}
export interface Ledger {
  today: string;
  year: string;
  gateway: boolean;
  years: { id: string; name: string }[];
  months: string[];
  classes: {
    id: string;
    name: string;
    sections: { id: string; name: string }[];
  }[];
  students: Person[];
  receipts: Receipt[];
  orders: {
    id: string;
    studentId: string;
    status: string;
    url: string;
    amount: number;
    createdAt: string;
  }[];
  plans: {
    classId: string;
    sectionId: string;
    effective: string;
    components: Head[];
  }[];
  settings?: {
    dueDay: number;
    before: number;
    after: number;
    enabled: boolean;
  };
  discounts: {
    studentId: string;
    months: string[];
    reason: string;
    scope: string;
    kind: string;
    components: string[];
    value: number;
    createdAt: string;
  }[];
}
export const total = (rows: Item[], what = 'due') =>
  rows.reduce(
    (n, x) =>
      n +
      (what === 'original'
        ? x.original
        : what === 'discount'
          ? x.discount
          : what === 'paid'
            ? x.paid
            : what === 'net'
              ? x.original - x.discount
              : x.original - x.discount - x.paid),
    0,
  );
export function paise(value: string | number) {
  const [a, b = ''] = String(value).split('.');
  return /^\d{1,8}(\.\d{1,2})?$/.test(String(value))
    ? Number(a) * 100 + Number(b.padEnd(2, '0'))
    : -1;
}
