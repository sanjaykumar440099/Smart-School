import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from '../../../../web/src/app/core/auth/session.service';

export const mobileRoleGuard: CanActivateFn = (route) => {
  const session = inject(SessionService).session();
  const roles = route.data['roles'] as string[];
  if (session?.kind === 'school' && session.role && roles.includes(session.role)) return true;
  return inject(Router).parseUrl('/login');
};
