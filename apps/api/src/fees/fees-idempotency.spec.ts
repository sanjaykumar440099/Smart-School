import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { assertMatchingFeePaymentRetry } from './fees.service.js';

describe('assertMatchingFeePaymentRetry', () => {
  const input = { amount: 500, method: 'UPI_MANUAL' as const, referenceNumber: ' UTR-100 ', note: ' Term fee ' };
  const previous = { invoiceId: 'invoice-a', amount: { toNumber: () => 500 }, method: 'UPI_MANUAL', referenceNumber: 'UTR-100', note: 'Term fee' };

  it('accepts an identical retry after normalizing optional text', () => {
    expect(() => assertMatchingFeePaymentRetry(previous, 'invoice-a', input)).not.toThrow();
  });

  it('rejects an idempotency key reused for another invoice', () => {
    expect(() => assertMatchingFeePaymentRetry(previous, 'invoice-b', input)).toThrow(ConflictException);
  });

  it('rejects an idempotency key reused with changed payment details', () => {
    expect(() => assertMatchingFeePaymentRetry(previous, 'invoice-a', { ...input, amount: 600 })).toThrow(ConflictException);
    expect(() => assertMatchingFeePaymentRetry(previous, 'invoice-a', { ...input, method: 'CASH' })).toThrow(ConflictException);
  });
});
