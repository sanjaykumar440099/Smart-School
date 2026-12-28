import { afterEach, expect, it, vi } from 'vitest';
import { reverseAddress } from './reverse-address.js';
import { road } from './road.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('uses the server geocoding key, accepts Hindi and returns just the selected fields', async () => {
  vi.stubEnv('GOOGLE_GEOCODING_API_KEY', 'test-only');
  const request = vi.fn(async (url: URL) => {
    expect(url.searchParams.get('language')).toBe('hi');
    expect(url.searchParams.get('latlng')).toBe('26,80');
    return Response.json({
      status: 'OK',
      results: [{ place_id: 'id', formatted_address: 'Gate, District' }],
    });
  });
  vi.stubGlobal('fetch', request);
  expect(await reverseAddress({ lat: 26, lng: 80, language: 'hi' })).toEqual({
    placeId: 'id',
    name: 'Gate',
    address: 'Gate, District',
  });
});
it('allows manual entry for an unmapped point and sanitizes provider errors', async () => {
  vi.stubEnv('GOOGLE_GEOCODING_API_KEY', 'test-only');
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ status: 'ZERO_RESULTS' }))
      .mockRejectedValueOnce(new Error('sensitive provider error')),
  );
  expect(await reverseAddress({ lat: 26, lng: 80 })).toEqual({});
  await expect(reverseAddress({ lat: 26, lng: 80 })).rejects.toThrow(
    'Address lookup unavailable',
  );
});
it('requests a closed driving loop without optimizing the selected sequence', async () => {
  vi.stubEnv('GOOGLE_ROUTES_API_KEY', 'test-only');
  const request = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    expect(body.origin).toEqual(body.destination);
    expect(body.optimizeWaypointOrder).toBe(false);
    expect(body.intermediates).toEqual(
      [28, 27].map((latitude) => ({
        location: { latLng: { latitude, longitude: 80 } },
      })),
    );
    return Response.json({
      routes: [
        {
          distanceMeters: 2100,
          duration: '121s',
          polyline: { encodedPolyline: 'fixture' },
        },
      ],
    });
  });
  vi.stubGlobal('fetch', request);
  const stops = [26, 28, 27, 26].map((lat) => ({
    lat,
    lng: 80,
    name: 'Stop',
    scheduledTime: '',
  }));
  expect(await road(stops)).toMatchObject({
    distanceKm: 2.1,
    minutes: 3,
    approvedPath: 'fixture',
  });
});
