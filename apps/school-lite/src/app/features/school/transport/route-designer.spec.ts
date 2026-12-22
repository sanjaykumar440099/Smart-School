import { it, expect } from 'vitest';
import { reordered } from './route-designer';
it('moves a stop without changing the original', () => {
  const a = [1, 2, 3];
  expect(reordered(a, 0, 2)).toEqual([2, 3, 1]);
  expect(a).toEqual([1, 2, 3]);
  expect(reordered(a, 0, -1)).toEqual(a);
});
