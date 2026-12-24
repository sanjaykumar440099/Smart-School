import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { FeeShell } from './shell';
describe('FeeShell', () => {
  it('registers standalone shell', () => {
    const meta = reflectComponentType(FeeShell);
    expect(meta?.selector).toBe('fee-shell');
    expect(meta?.isStandalone).toBe(true);
  });
});
