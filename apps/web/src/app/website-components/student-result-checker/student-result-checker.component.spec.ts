import { expect, it } from 'vitest';
import { uniqueById } from './student-result-checker.schema';
it('lists a class once across sections', () =>
  expect(uniqueById([{ id: 'a' }, { id: 'b' }, { id: 'a' }])).toEqual([{ id: 'a' }, { id: 'b' }]));
