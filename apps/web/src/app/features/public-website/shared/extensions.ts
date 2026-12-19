import type { Type } from '@angular/core';
export const extensions: Record<string, () => Promise<Type<unknown>>> = {};

extensions['premium-cinematic-banner@1'] = () =>
  import('./extensions/premium-cinematic-banner-v1/block').then((m) => m.PremiumCinematicBanner);

extensions['student-result-checker@1'] = () =>
  import('../../../website-components/student-result-checker/student-result-checker.component').then(m=>m.StudentResultChecker);
