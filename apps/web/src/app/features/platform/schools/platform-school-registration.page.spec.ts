import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PlatformSchoolRegistrationPage } from './platform-school-registration.page';

describe('PlatformSchoolRegistrationPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(PlatformSchoolRegistrationPage)?.isStandalone).toBe(true);
  });
});
