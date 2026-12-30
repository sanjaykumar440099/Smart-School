import { it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { TransportService } from '../services/transport.service';
import { RouteDesigner, reordered } from './route-designer';
it('moves a stop without changing the original', () => {
  const a = [1, 2, 3];
  expect(reordered(a, 0, 2)).toEqual([2, 3, 1]);
  expect(a).toEqual([1, 2, 3]);
  expect(reordered(a, 0, -1)).toEqual(a);
});

function editor() {
  const post = vi.fn(() => of({}));
  TestBed.configureTestingModule({
    imports: [RouteDesigner],
    providers: [
      { provide: TransportService, useValue: { post } },
      {
        provide: TenantBrandingService,
        useValue: { schoolName: () => 'Demo School' },
      },
      { provide: TranslateService, useValue: { getCurrentLang: () => 'en' } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(RouteDesigner);
  fixture.componentRef.setInput('data', {
    campus: { campusLat: null, campusLng: null },
  });
  return { page: fixture.componentInstance, post };
}
it('requires explicit confirmation before a current position becomes the campus', async () => {
  const { page, post } = editor();
  page.current.set({ lat: 26, lng: 80 });
  page.useCurrent();
  expect(post).not.toHaveBeenCalled();
  expect(page.campus()).toBeNull();
  await page.confirm();
  expect(post).toHaveBeenCalledTimes(1);
  expect(page.campus()).toMatchObject({ lat: 26, lng: 80 });
  page.useCurrent();
  expect(page.pending()).toBeNull();
});
it('retains a custom stop and its schedule and fee when dragged without geocoding', () => {
  const { page } = editor();
  const campus = page.point(26, 80, 'School');
  page.campus.set(campus);
  page.add(27, 81);
  expect(page.points()).toHaveLength(0);
  expect(page.lookupError()).toBe(true);
  Object.assign(page.pending()!, {
    name: 'Gate',
    scheduledTime: '07:15',
    dropTime: '15:30',
    monthlyFee: 500,
  });
  page.accept();
  page.drag(page.points()[0], { lat: 28, lng: 82 });
  expect(page.loop()).toEqual([
    campus,
    expect.objectContaining({
      lat: 28,
      lng: 82,
      name: 'Gate',
      scheduledTime: '07:15',
      dropTime: '15:30',
      monthlyFee: 500,
    }),
    campus,
  ]);
  page.remove(0);
  expect(page.loop()).toEqual([campus, campus]);
});

it('requests a fresh GPS fix for a pickup and waits for review before adding it', () => {
  const { page, post } = editor();
  const fix = vi.fn((success: (position: unknown) => void) =>
    success({ coords: { latitude: 27, longitude: 81, accuracy: 12.5 } }),
  );
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: fix } });
  try {
    page.locate(true, true);
    expect(fix).not.toHaveBeenCalled();
    page.campus.set(page.point(26, 80, 'School'));
    page.locate(true, true);
    expect(fix).toHaveBeenCalledWith(expect.any(Function), expect.any(Function),
      expect.objectContaining({ maximumAge: 0, enableHighAccuracy: true }));
    expect(page.pending()).toMatchObject({ lat: 27, lng: 81 });
    expect(page.locationMessage()).toContain('13');
    expect(page.points()).toHaveLength(0);
    expect(post).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('discards an imprecise pickup fix without saving it',()=>{
  const {page,post}=editor();
  page.campus.set(page.point(26,80,'School'));
  vi.stubGlobal('navigator',{geolocation:{getCurrentPosition:(success:(fix:unknown)=>void)=>
    success({coords:{latitude:26,longitude:80,accuracy:100}})}});
  try {
    page.locate(true,true);
    expect(page.pending()).toBeNull();
    expect(page.locationMessage()).toContain('50');
    expect(post).not.toHaveBeenCalled();
  } finally {vi.unstubAllGlobals();}
});
