import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { FeeSetup } from './setup';
describe('FeeSetup', () => {
  it('registers standalone setup', () => {
    const meta = reflectComponentType(FeeSetup);
    expect(meta?.selector).toBe('fee-setup');
    expect(meta?.isStandalone).toBe(true);
  });
});
