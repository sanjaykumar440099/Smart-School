import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { FeeDiscount } from './discount';
describe('FeeDiscount', () => {
  it('registers standalone discount', () => {
    const meta = reflectComponentType(FeeDiscount);
    expect(meta?.selector).toBe('fee-discount');
    expect(meta?.isStandalone).toBe(true);
  });
});
