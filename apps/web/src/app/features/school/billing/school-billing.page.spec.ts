import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolBillingPage } from './school-billing.page';

describe('SchoolBillingPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolBillingPage)?.isStandalone).toBe(true);
  });
});
