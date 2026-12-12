import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { FeesPage } from './fees.page';

describe('FeesPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(FeesPage)?.isStandalone).toBe(true);
  });
});
