import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

export const sessionGuard: CanActivateFn = (route) => {
  const expected = route.data['sessionKind'] as 'platform' | 'school';
  const session = inject(SessionService).session();
  if (session?.kind === expected) {
    if (expected === 'school' && session.role === 'PARENT' && route.routeConfig?.path !== 'school/portal') {
      return inject(Router).parseUrl('/school/portal');
    }
    return true;
  }
  return inject(Router).parseUrl(expected === 'platform' ? '/platform/login' : '/login');
};
