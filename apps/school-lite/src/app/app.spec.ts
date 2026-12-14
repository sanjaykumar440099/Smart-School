import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { App } from './app';

describe('App', () => {
  it('provides a standalone route component', () => {
    expect(reflectComponentType(App)?.isStandalone).toBe(true);
  });
});
