import { it, expect } from 'vitest';
import { seats } from './operations.component';
it('shows remaining seats without negative availability', () => {
  expect(seats(40, 15)).toBe(25);
  expect(seats(20, 25)).toBe(0);
});
