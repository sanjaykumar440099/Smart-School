import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { ParentPortalPage } from './parent-portal.page';

describe('ParentPortalPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(ParentPortalPage)?.isStandalone).toBe(true);
  });
});
