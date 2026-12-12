import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PlatformLoginPage } from './platform-login.page';

describe('PlatformLoginPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(PlatformLoginPage)?.isStandalone).toBe(true);
  });
});
