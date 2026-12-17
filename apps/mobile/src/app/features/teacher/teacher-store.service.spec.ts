import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideIonicAngular } from '@ionic/angular';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TeacherApi } from './teacher-api.service';
import { TeacherStore } from './teacher-store.service';
describe('Teacher request lifecycle', () => {
  let store: TeacherStore;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideTranslateService(),
        provideIonicAngular(),
        TeacherApi,
        TeacherStore,
      ],
    });
    store = TestBed.inject(TeacherStore);
  });
  it.each([
    [400, 'invalid'],
    [403, 'denied'],
    [404, 'missing'],
    [409, 'conflict'],
    [422, 'invalid'],
    [500, 'failure'],
    [0, 'network'],
  ] as const)('finishes loading on HTTP %i', async (status, key) => {
    const read = vi
      .fn()
      .mockRejectedValueOnce(new HttpErrorResponse({ status }))
      .mockResolvedValueOnce(undefined);
    await store.run(read);
    expect(store.error()).toBe(key);
    expect(store.busy()).toBe(false);
    await store.retry();
    expect(read).toHaveBeenCalledTimes(2);
    expect(store.error()).toBe('');
  });
  it('prevents duplicate submissions and never automatically replays writes', async () => {
    const write = vi.fn().mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    await Promise.all([store.run(write, true), store.run(write, true)]);
    await store.retry();
    expect(write).toHaveBeenCalledTimes(1);
  });
  it('settles with no assignments for an unallocated teacher', async () => {
    vi.spyOn(store.api, 'overview').mockResolvedValue({
      teacher: { firstName: 'Demo', lastName: 'Teacher', email: 'demo@example.test' },
      academicYear: null,
      assignments: [],
    });
    await store.init();
    expect(store.overview()).not.toBeNull();
    expect(store.sections()).toBe(0);
    expect(store.busy()).toBe(false);
  });
});
