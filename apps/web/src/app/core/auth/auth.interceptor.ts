import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, switchMap, throwError, timeout } from 'rxjs';
import { SessionService } from './session.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const document = inject(DOCUMENT);
  const url = new URL(request.url, document.baseURI);
  if (url.origin !== document.location.origin || !url.pathname.startsWith('/api/v1/')) return next(request);
  const session = inject(SessionService);
  if (request.headers.has('Authorization')) return next(request).pipe(timeout({ first: 15_000 }));
  if (/\/api\/v1\/auth\/(platform|school)\/(login|refresh|logout)$/.test(request.url)) {
    return next(request).pipe(timeout({ first: 15_000 }));
  }

  return from(session.refreshIfNeeded()).pipe(switchMap(() => {
    const accessToken = session.accessToken();
    const authenticatedRequest = accessToken
      ? request.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } })
      : request;

    return next(authenticatedRequest).pipe(catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || (!accessToken || session.accessToken() !== accessToken)) {
        return throwError(() => error);
      }
      return from(session.refresh()).pipe(switchMap((refreshed) => {
        if (!refreshed) return throwError(() => error);
        const refreshedToken = session.accessToken();
        const retry = refreshedToken
          ? request.clone({ setHeaders: { Authorization: `Bearer ${refreshedToken}` } })
          : request;
        return next(retry).pipe(catchError((retryError: unknown) => {
          if (retryError instanceof HttpErrorResponse && retryError.status === 401 && session.accessToken() === refreshedToken) session.clear();
          return throwError(() => retryError);
        }));
      }));
    }));
  }), timeout({ first: 15_000 }));
};
