import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { ExaminationsPage } from './examinations.page';

describe('ExaminationsPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(ExaminationsPage)?.isStandalone).toBe(true);
  });
});
