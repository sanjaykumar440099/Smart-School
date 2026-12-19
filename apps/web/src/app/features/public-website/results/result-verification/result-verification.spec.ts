import { it, expect } from 'vitest';
import { ResultVerification } from './result-verification';
import { reflectComponentType } from '@angular/core';
it('registers verification', () =>
  expect(reflectComponentType(ResultVerification)?.selector).toBe('result-verification'));
