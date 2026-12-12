import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolTransportPage } from './transport.page';

describe('SchoolTransportPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolTransportPage)?.isStandalone).toBe(true);
  });
});
