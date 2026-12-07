import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

export const sessionGuard: CanActivateFn = (route) => {
  const expected = route.data['sessionKind'] as 'platform' | 'school';
  const session = inject(SessionService).session();
  if (session?.kind === expected) return true;
  return inject(Router).parseUrl(expected === 'platform' ? '/platform/login' : '/login');
};
