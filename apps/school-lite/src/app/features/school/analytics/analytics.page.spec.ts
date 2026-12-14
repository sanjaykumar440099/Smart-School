import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolAnalyticsPage } from './analytics.page';

describe('SchoolAnalyticsPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolAnalyticsPage)?.isStandalone).toBe(true);
  });
});
