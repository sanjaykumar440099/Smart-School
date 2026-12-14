import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { AttendancePage } from './attendance.page';

describe('AttendancePage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(AttendancePage)?.isStandalone).toBe(true);
  });
});
