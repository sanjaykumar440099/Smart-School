import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { WebsiteService } from './website.service';

it('waits for the private media retry window and cancels on exit', async () => {
  vi.useFakeTimers();
  try {
    TestBed.configureTestingModule({providers: [WebsiteService, provideHttpClient(), provideHttpClientTesting()]});
    const service = TestBed.inject(WebsiteService);
    const http = TestBed.inject(HttpTestingController);
    const root = '/api/v1/school/website/media';
    const first='ba032139-8f71-4310-abb6-d8774ee32293';
    const second='5ce230b5-8259-4218-bce3-d20ed6cf0a26';
    const pending = Promise.all([service.previewAsset(first),service.previewAsset(second)]);
    await vi.advanceTimersByTimeAsync(0);
    for (const [id,seconds] of [[first,'1'],[second,'5']]) {
      http.expectOne(root+'/'+id).flush(new Blob(),{
        status:429,statusText:'Too Many Requests',headers:{'Retry-After':seconds}
      });
    }
    await vi.advanceTimersByTimeAsync(1000);
    http.expectNone(root+'/'+first);
    await vi.advanceTimersByTimeAsync(250);
    http.expectOne(root+'/'+first).flush(new Blob());
    service.ngOnDestroy();
    await vi.advanceTimersByTimeAsync(6000);
    await pending;
    http.verify();
    expect(service.asset(second)).toBe('');
  } finally {
    vi.useRealTimers();
  }
});

it('shares one thumbnail download with concurrent requests and the full preview', async () => {
  TestBed.configureTestingModule({providers: [WebsiteService, provideHttpClient(), provideHttpClientTesting()]});
  const service = TestBed.inject(WebsiteService);
  const http = TestBed.inject(HttpTestingController);
  const root = '/api/v1/school/website/media';
  const id = 'ba032139-8f71-4310-abb6-d8774ee32293';
  const downloads = [service.previewAsset(id), service.previewAsset(id)];
  http.expectNone(root);
  http.expectOne(root+'/'+id).flush(new Blob(['photo'],{type:'image/jpeg'}));
  await Promise.all(downloads);
  expect(service.asset(id)).toBeTruthy();
  await service.previewAsset(id);
  expect(service.renderAsset(id)).toBe(service.asset(id));
  await Promise.resolve();
  http.verify();
});

it('loads the library index once and fetches only rendered assets',async()=>{
  TestBed.configureTestingModule({providers:[WebsiteService,provideHttpClient(),provideHttpClientTesting()]});
  const service=TestBed.inject(WebsiteService);
  const http=TestBed.inject(HttpTestingController);
  const root='/api/v1/school/website/media';
  const id='ba032139-8f71-4310-abb6-d8774ee32293';
  const loads=[service.loadCatalog(),service.loadCatalog()];
  http.expectOne(root).flush([id,'5ce230b5-8259-4218-bce3-d20ed6cf0a26'].map(id=>({id,mime:'image/jpeg'})));
  await Promise.all(loads);
  http.verify();
  service.renderAsset(id);
  service.renderAsset(id);
  await Promise.resolve();
  http.expectOne(root+'/'+id).flush(new Blob());
  http.verify();
});
