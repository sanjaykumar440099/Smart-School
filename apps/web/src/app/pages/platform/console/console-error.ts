import { HttpErrorResponse } from '@angular/common/http';

export function consoleError(error: unknown): string {
  const message = error instanceof HttpErrorResponse ? error.error?.message : null;
  if (typeof message === 'string' && error instanceof HttpErrorResponse && error.status < 500) return message;
  if (Array.isArray(message)) return message.join(' · ');
  return 'The request could not be completed. Refresh the page and try again.';
}
