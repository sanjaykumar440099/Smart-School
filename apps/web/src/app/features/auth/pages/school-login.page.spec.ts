import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolLoginPage } from './school-login.page';

describe('SchoolLoginPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolLoginPage)?.isStandalone).toBe(true);
  });
});
