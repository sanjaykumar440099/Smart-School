import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { HomePage } from './home.page';

describe('HomePage', () => {
  it('provides a standalone route component', () => {
    expect(reflectComponentType(HomePage)?.isStandalone).toBe(true);
  });
});
