import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { StaffPage } from './staff.page';

describe('StaffPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(StaffPage)?.isStandalone).toBe(true);
  });
});
