import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { FeeRecords } from './records';
describe('FeeRecords', () => {
  it('registers standalone records', () => {
    const meta = reflectComponentType(FeeRecords);
    expect(meta?.selector).toBe('fee-records');
    expect(meta?.isStandalone).toBe(true);
  });
});
