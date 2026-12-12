import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PlatformShell } from './platform-shell';

describe('PlatformShell', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(PlatformShell)?.isStandalone).toBe(true);
  });
});
