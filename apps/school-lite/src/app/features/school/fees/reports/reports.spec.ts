import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { FeeReports } from './reports';
describe('FeeReports', () => {
  it('registers standalone reports', () => {
    const meta = reflectComponentType(FeeReports);
    expect(meta?.selector).toBe('fee-reports');
    expect(meta?.isStandalone).toBe(true);
  });
});
