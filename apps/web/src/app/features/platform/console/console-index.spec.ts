import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { ConsoleIndex } from './console-index';

describe('ConsoleIndex', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(ConsoleIndex)?.isStandalone).toBe(true);
  });
});
