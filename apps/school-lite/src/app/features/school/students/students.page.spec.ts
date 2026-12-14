import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { StudentsPage } from './students.page';

describe('StudentsPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(StudentsPage)?.isStandalone).toBe(true);
  });
});
