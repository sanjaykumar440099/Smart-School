import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, switchMap, throwError, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SessionService } from './session.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const document = inject(DOCUMENT);
  const url = new URL(request.url, document.baseURI);
  const apiPath = '/api/v1';
  if (
    url.origin !== document.location.origin ||
    (url.pathname !== apiPath && !url.pathname.startsWith(`${apiPath}/`))
  ) return next(request);
  const apiRequest = request.clone({
    url: `${environment.apiUrl.replace(/\/+$/, '')}${url.pathname.slice(apiPath.length)}${url.search}`,
    setHeaders: {
      'X-Tenant-Host': environment.tenantHost || document.location.hostname,
    },
  });
  if (url.pathname.startsWith('/api/v1/public/')) return next(apiRequest).pipe(timeout({ first: 15_000 }));
  const session = inject(SessionService);
  if (apiRequest.headers.has('Authorization')) return next(apiRequest).pipe(timeout({ first: 15_000 }));
  if (/\/api\/v1\/auth\/(platform|school)\/(login|refresh|logout)$/.test(url.pathname)) {
    return next(apiRequest).pipe(timeout({ first: 15_000 }));
  }

  return from(session.refreshIfNeeded()).pipe(switchMap(() => {
    const accessToken = session.accessToken();
    const authenticatedRequest = accessToken
      ? apiRequest.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } })
      : apiRequest;

    return next(authenticatedRequest).pipe(catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || (!accessToken || session.accessToken() !== accessToken)) {
        return throwError(() => error);
      }
      return from(session.refresh()).pipe(switchMap((refreshed) => {
        if (!refreshed) return throwError(() => error);
        const refreshedToken = session.accessToken();
        const retry = refreshedToken
          ? apiRequest.clone({ setHeaders: { Authorization: `Bearer ${refreshedToken}` } })
          : apiRequest;
        return next(retry).pipe(catchError((retryError: unknown) => {
          if (retryError instanceof HttpErrorResponse && retryError.status === 401 && session.accessToken() === refreshedToken) session.clear();
          return throwError(() => retryError);
        }));
      }));
    }));
  }), timeout({ first: url.pathname.startsWith('/api/v1/school/fees/ledger/')?100_000:15_000 }));
};
