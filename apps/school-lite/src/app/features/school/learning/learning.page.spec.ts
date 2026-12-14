import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { LearningPage } from './learning.page';

describe('LearningPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(LearningPage)?.isStandalone).toBe(true);
  });
});
