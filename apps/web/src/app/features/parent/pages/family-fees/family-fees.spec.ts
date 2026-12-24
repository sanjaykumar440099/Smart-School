import { it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { FamilyFees } from './family-fees';
it('exposes the selected student input', () =>
  expect(reflectComponentType(FamilyFees)?.inputs[0].propName).toBe('studentId'));
