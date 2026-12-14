import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolShell } from './school-shell.component';

describe('SchoolShell', () => {
  it('provides a standalone route component', () => {
    expect(reflectComponentType(SchoolShell)?.isStandalone).toBe(true);
  });
});
