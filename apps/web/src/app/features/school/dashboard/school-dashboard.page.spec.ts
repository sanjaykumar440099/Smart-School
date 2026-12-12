import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolDashboardPage } from './school-dashboard.page';

describe('SchoolDashboardPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolDashboardPage)?.isStandalone).toBe(true);
  });
});
