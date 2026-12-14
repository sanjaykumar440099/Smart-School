import { describe, expect, it } from 'vitest';
import { isLocalDevelopmentHost } from './tenant-config.service';

describe('isLocalDevelopmentHost', () => {
  it.each(['localhost', '127.0.0.1', '::1'])('uses fallback branding on %s', (hostname) => {
    expect(isLocalDevelopmentHost(hostname)).toBe(true);
  });

  it('loads tenant branding for a school domain', () => {
    expect(isLocalDevelopmentHost('sunrise.smart-school.test')).toBe(false);
  });
});
