import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolWorkspace } from './school-workspace';

describe('SchoolWorkspace', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolWorkspace)?.isStandalone).toBe(true);
  });
});
