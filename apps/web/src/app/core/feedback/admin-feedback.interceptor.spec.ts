import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminFeedback, adminFeedbackInterceptor } from './admin-feedback.interceptor';

describe('Shared administration request feedback', () => {
  let http: HttpClient;
  let requests: HttpTestingController;
  let feedback: AdminFeedback;
  const initial = location.href;
  beforeEach(() => {
    history.replaceState({}, '', '/platform/dashboard');
    TestBed.configureTestingModule({providers: [
      provideHttpClient(withInterceptors([adminFeedbackInterceptor])), provideHttpClientTesting(),
    ]});
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
    feedback = TestBed.inject(AdminFeedback);
    vi.spyOn(feedback, 'success').mockImplementation(() => undefined);
    vi.spyOn(feedback, 'failure').mockImplementation(() => undefined);
  });
  afterEach(() => {
    history.replaceState({}, '', initial);
    requests.verify();
    expect(feedback.count()).toBe(0);
  });
  it('tracks overlapping work until the final request ends or is cancelled', () => {
    const url = '/api/v1/platform/schools';
    const stream = http.get(url);
    expect(feedback.count()).toBe(0);
    stream.subscribe();
    const second = stream.subscribe();
    const calls = requests.match(url);
    expect(feedback.count()).toBe(2);
    calls[0].flush({});
    expect(feedback.count()).toBe(1);
    second.unsubscribe();
    expect(calls[1].cancelled).toBe(true);
    expect(feedback.success).not.toHaveBeenCalled();
  });
  it.each(['POST','PUT','PATCH','DELETE'])('reports one success for %s', method => {
    history.replaceState({}, '', '/school/staff');
    const url = '/api/v1/school/staff';
    http.request(method,url).subscribe();
    requests.expectOne(url).flush(null, {status:204,statusText:'No Content'});
    expect(feedback.success).toHaveBeenCalledExactlyOnceWith(method,url);
  });
  it('reports a failed request once and propagates the error to the page', () => {
    const url = '/api/v1/platform/schools';
    const error = vi.fn();
    http.post(url, {}).subscribe({error});
    requests.expectOne(url).flush({}, {status:409,statusText:'Conflict'});
    expect(error).toHaveBeenCalledTimes(1);
    expect(feedback.failure).toHaveBeenCalledTimes(1);
    expect(feedback.success).not.toHaveBeenCalled();
  });
  it('keeps previews and the first school sign-in step free of misleading success messages', () => {
    for (const url of ['/api/v1/platform/navigation/preview','/api/v1/auth/school/login']) {
      http.post(url,{}).subscribe();
      requests.expectOne(url).flush({});
    }
    expect(feedback.success).not.toHaveBeenCalled();
  });
  it.each(['/api/v1/school-admin/navigation/sidebar?version=abc','/api/v1/public/tenant-config','/assets/i18n/en.json'])('ignores background work %s', url => {
    http.get(url).subscribe();
    expect(feedback.count()).toBe(0);
    requests.expectOne(url).flush({});
  });
});
