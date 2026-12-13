import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from './session.service';

export const sessionGuard: CanActivateFn = (route) => {
  const expected = route.data['sessionKind'] as 'platform' | 'school';
  const sessions = inject(SessionService);
  const session = sessions.session();
  if (session?.kind === expected) {
    if (expected === 'platform' && sessions.platformRole() !== 'SUPER_ADMIN') {
      const path = route.routeConfig?.path ?? '';
      const allowed = sessions.platformRole() === 'PLATFORM_SUPPORT' ? ['support', 'notifications'] : sessions.platformRole() === 'PLATFORM_BILLING' ? ['billing', 'finance', 'finance/subscription-invoices', 'finance/ledger'] : [];
      if (!allowed.includes(path)) return inject(Router).parseUrl(allowed.length ? sessions.platformHome() : '/platform/login');
    }
    if (expected === 'school' && session.role === 'PARENT' && route.routeConfig?.path !== 'school/portal') {
      return inject(Router).parseUrl('/school/portal');
    }
    return true;
  }
  return inject(Router).parseUrl(expected === 'platform' ? '/platform/login' : '/login');
};
