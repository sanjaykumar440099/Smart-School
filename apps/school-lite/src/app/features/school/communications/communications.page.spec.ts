import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolCommunicationsPage } from './communications.page';

describe('SchoolCommunicationsPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolCommunicationsPage)?.isStandalone).toBe(true);
  });
});
