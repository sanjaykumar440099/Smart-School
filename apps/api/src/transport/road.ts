import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { TransportStopInputDto } from './dto/create-transport-route.dto.js';
export async function road(stops: TransportStopInputDto[], optimize = false) {
  const key = process.env.GOOGLE_ROUTES_API_KEY || process.env.GOOGLE_ROUTES_SERVER_KEY;
  if (!key)
    throw new ServiceUnavailableException('Google Routes is not configured');
  if (stops.length > 27 || stops.some((s) => s.lat == null || s.lng == null))
    throw new BadRequestException('Map every stop first');
  const points = stops.map((s) => ({
    location: { latLng: { latitude: s.lat, longitude: s.lng } },
  }));
  const response = await fetch(
    'https://routes.googleapis.com/directions/v2:computeRoutes',
    {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask':
          'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.optimizedIntermediateWaypointIndex',
      },
      body: JSON.stringify({
        origin: points[0],
        destination: points.at(-1),
        intermediates: points.slice(1, -1),
        travelMode: 'DRIVE',
        optimizeWaypointOrder: optimize,
      }),
    },
  );
  if (!response.ok)
    throw new ServiceUnavailableException('Route calculation unavailable');
  const result: {
    routes?: {
      distanceMeters: number;
      duration: string;
      polyline: { encodedPolyline: string };
      optimizedIntermediateWaypointIndex?: number[];
    }[];
  } = await response.json();
  const route = result.routes?.[0];
  if (
    !route?.polyline?.encodedPolyline ||
    !route.distanceMeters ||
    !route.duration
  )
    throw new BadRequestException('No road route found');
  return {
    distanceKm: route.distanceMeters / 1000,
    minutes: Math.ceil(parseFloat(route.duration) / 60),
    approvedPath: route.polyline.encodedPolyline,
    order: route.optimizedIntermediateWaypointIndex,
  };
}
