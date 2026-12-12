import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PlatformOperationsPage } from './platform-operations.page';

describe('PlatformOperationsPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(PlatformOperationsPage)?.isStandalone).toBe(true);
  });
});
