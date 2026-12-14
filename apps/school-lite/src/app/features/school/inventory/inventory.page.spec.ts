import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolInventoryPage } from './inventory.page';

describe('SchoolInventoryPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolInventoryPage)?.isStandalone).toBe(true);
  });
});
