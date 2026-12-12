import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SubscriptionInvoices } from './subscription-invoices';

describe('SubscriptionInvoices', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SubscriptionInvoices)?.isStandalone).toBe(true);
  });
});
