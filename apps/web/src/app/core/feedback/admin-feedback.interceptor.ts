import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { defer, finalize, tap } from 'rxjs';
import { notifyAction } from './admin-alerts';

@Injectable({ providedIn: 'root' })
export class AdminFeedback {
  private readonly pending = signal(0);
  readonly count = this.pending.asReadonly();

  begin(): void { this.pending.update(n => n + 1); }
  end(): void { this.pending.update(n => n - 1); }

  success(method: string, path: string): void {
    if (path.endsWith('/login') || path.endsWith('/auth/school/session')) void notifyAction(true, 'Signed in', 'साइन इन हो गया');
    else if (path.endsWith('/logout')) void notifyAction(true, 'Signed out', 'साइन आउट हो गया');
    else if (path.endsWith('/publish')) void notifyAction(true, 'Published successfully', 'प्रकाशित हो गया');
    else if (path.endsWith('/validate')) void notifyAction(true, 'Validation complete', 'जाँच पूरी हुई');
    else if (method === 'DELETE') void notifyAction(true, 'Removed successfully', 'सफलतापूर्वक हटाया गया');
    else void notifyAction(true, 'Changes saved', 'बदलाव सहेज लिए गए');
  }

  failure(error: unknown): void {
    const status = error instanceof HttpErrorResponse ? error.status : null;
    if (status === 0) void notifyAction(false, 'Cannot reach the server. Check your connection.', 'सर्वर से संपर्क नहीं हो सका। अपना कनेक्शन जाँचें।');
    else if (status === 403) void notifyAction(false, 'You do not have access to this action.', 'आपको इस कार्य की अनुमति नहीं है।');
    else if (status === 409) void notifyAction(false, 'Could not save. Check the latest details.', 'सहेजा नहीं जा सका। नवीनतम जानकारी जाँचें।');
    else void notifyAction(false, 'Request failed. Please check the details.', 'अनुरोध विफल हुआ। कृपया जानकारी जाँचें।');
  }
}

// Run outside the auth interceptor so retries count as one user operation.
export const adminFeedbackInterceptor: HttpInterceptorFn = (request, next) => {
  const doc = inject(DOCUMENT);
  const url = new URL(request.urlWithParams, doc.baseURI);
  const path = url.pathname;
  if (!/^\/(platform|school|login)(\/|$)/.test(doc.location.pathname) ||
      /^\/school\/portal(\/|$)/.test(doc.location.pathname) ||
      url.origin !== doc.location.origin || !path.startsWith('/api/v1/') ||
      (request.method === 'GET' && path.startsWith('/api/v1/preferences/')) || path.startsWith('/api/v1/public/') || path.endsWith('/refresh') ||
      (path.endsWith('/navigation/sidebar') && url.searchParams.has('version'))) {
    return next(request);
  }
  const feedback = inject(AdminFeedback);
  const mutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)
    && !path.endsWith('/preview')
    // School sign-in is complete only after the role and tenant have been resolved.
    && !path.endsWith('/auth/school/login');
  return defer(() => {
    feedback.begin();
    return defer(() => next(request)).pipe(
      tap({
        next: event => {
          if (mutation && event instanceof HttpResponse && event.ok) feedback.success(request.method, path);
        },
        error: (error: unknown) => feedback.failure(error),
      }),
      finalize(() => feedback.end()),
    );
  });
};
