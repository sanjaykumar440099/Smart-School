import { expect, it } from 'vitest';
import { metres } from './tracking.service.js';
it('measures the arrival boundary in metres', () => {
  const a = { lat: 26.85, lng: 80.95 };
  expect(metres(a, a)).toBe(0);
  expect(metres(a, { ...a, lat: 26.852 })).toBeLessThan(300);
  expect(metres(a, { ...a, lat: 26.853 })).toBeGreaterThan(300);
});
