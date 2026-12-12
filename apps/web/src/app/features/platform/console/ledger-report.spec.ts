import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { LedgerReport } from './ledger-report';

describe('LedgerReport', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(LedgerReport)?.isStandalone).toBe(true);
  });
});
