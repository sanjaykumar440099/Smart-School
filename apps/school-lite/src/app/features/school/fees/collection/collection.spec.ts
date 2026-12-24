import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { FeeCollection } from './collection';
describe('FeeCollection', () => {
  it('registers standalone collection', () => {
    const meta = reflectComponentType(FeeCollection);
    expect(meta?.selector).toBe('fee-collection');
    expect(meta?.isStandalone).toBe(true);
  });
});
