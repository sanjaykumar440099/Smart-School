import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

export const schoolAdminGuard: CanActivateFn = async () => {
  const auth = inject(SessionService);
  const login = inject(Router).parseUrl('/login');
  const session = auth.session();
  return session?.kind === 'school' && session.role === 'SCHOOL_ADMIN' && await auth.refreshIfNeeded() || login;
};
