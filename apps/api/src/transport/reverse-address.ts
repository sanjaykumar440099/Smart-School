import { ServiceUnavailableException } from '@nestjs/common';
import type { MapCoordinates } from './dto/workspace.dto.js';

export async function reverseAddress({ lat, lng, language }: MapCoordinates) {
  const key = process.env.GOOGLE_GEOCODING_API_KEY;
  if (!key)
    throw new ServiceUnavailableException('Geocoding is not configured');
  try {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.search = new URLSearchParams({
      latlng: lat + ',' + lng,
      language: language || 'en',
      key,
    }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw Error();
    const result: {
      status: string;
      results?: { formatted_address: string; place_id: string }[];
    } = await response.json();
    if (result.status === 'ZERO_RESULTS') return {};
    const first = result.results?.[0];
    if (result.status !== 'OK' || !first) throw Error();
    return {
      name: first.formatted_address.split(',')[0].slice(0, 120),
      address: first.formatted_address.slice(0, 500),
      placeId: first.place_id,
    };
  } catch {
    throw new ServiceUnavailableException('Address lookup unavailable');
  }
}
