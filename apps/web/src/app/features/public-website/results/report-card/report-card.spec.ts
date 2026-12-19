import { it, expect } from 'vitest';
import { ReportCard } from './report-card';
import { reflectComponentType } from '@angular/core';
it('exposes only the report download event', () =>
  expect(reflectComponentType(ReportCard)?.outputs.map((o) => o.templateName)).toEqual([
    'download',
  ]));
