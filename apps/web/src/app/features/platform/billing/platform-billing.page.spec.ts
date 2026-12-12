import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PlatformBillingPage } from './platform-billing.page';

describe('PlatformBillingPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(PlatformBillingPage)?.isStandalone).toBe(true);
  });
});
