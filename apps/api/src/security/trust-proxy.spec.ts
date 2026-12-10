import { describe, expect, it } from 'vitest';
import { parseTrustProxy } from './trust-proxy.js';

describe('parseTrustProxy', () => {
  it('does not trust forwarded headers by default', () => {
    expect(parseTrustProxy(undefined, 'production')).toBe(false);
    expect(parseTrustProxy('false', 'production')).toBe(false);
  });

  it('accepts explicit trusted proxy addresses and CIDRs', () => {
    expect(parseTrustProxy('127.0.0.1, 10.20.0.0/16', 'production')).toEqual(['127.0.0.1', '10.20.0.0/16']);
  });

  it('allows broad trust settings only outside production', () => {
    expect(parseTrustProxy('true', 'development')).toBe(true);
    expect(parseTrustProxy('1', 'development')).toBe(1);
    expect(() => parseTrustProxy('true', 'production')).toThrow(/explicit trusted proxy/i);
    expect(() => parseTrustProxy('1', 'production')).toThrow(/hop counts are unsafe/i);
  });

  it('rejects empty entries instead of silently trusting a partial list', () => {
    expect(() => parseTrustProxy('127.0.0.1,', 'production')).toThrow(/comma-separated list/i);
  });
});
