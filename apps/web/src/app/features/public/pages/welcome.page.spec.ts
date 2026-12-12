import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { WelcomePage } from './welcome.page';

describe('WelcomePage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(WelcomePage)?.isStandalone).toBe(true);
  });
});
