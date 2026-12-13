import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PlatformBreadcrumbComponent } from './platform-breadcrumb.component';

describe('PlatformBreadcrumbComponent', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(PlatformBreadcrumbComponent)?.isStandalone).toBe(true);
  });
});
