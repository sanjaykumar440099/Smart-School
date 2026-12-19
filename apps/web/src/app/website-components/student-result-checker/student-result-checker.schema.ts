export interface CheckerStyle {
  presentation?: 'checker' | 'button';
  heading?: string;
  headingHi?: string;
  description?: string;
  descriptionHi?: string;
  buttonColor?: string;
}
export function uniqueById<T extends { id: string }>(rows: T[]) {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}
