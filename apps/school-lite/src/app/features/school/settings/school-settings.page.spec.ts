import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolSettingsPage } from './school-settings.page';

describe('SchoolSettingsPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolSettingsPage)?.isStandalone).toBe(true);
  });
});
