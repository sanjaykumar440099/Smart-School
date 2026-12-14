import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolLibraryPage } from './library.page';

describe('SchoolLibraryPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolLibraryPage)?.isStandalone).toBe(true);
  });
});
