# Google Maps setup

Enable billing, Maps JavaScript API and Routes API for a test project. Configure the browser-restricted Maps JavaScript key as mapsBrowserKey in apps/school-lite/src/environments/environment.ts or environment.prod.ts. Restrict origins to the actual school domains including the development port. Supply GOOGLE_ROUTES_SERVER_KEY only to Nest, restricted to Routes API and server egress. Restart both processes after configuration. Use quotas and billing alerts.

Under Routes use Build route on map. Click stops, reorder them, then request road preview or optimization. The server uses computeRoutes with driving mode. Review the result before saving. Saving an approved road route recomputes the path and may incur another request. Routes support a maximum of 27 mapped points.

The development fallback uses Leaflet and OpenStreetMap tiles for planning. Live maps currently use Leaflet. External tile requests disclose the viewed area to the provider. Review hosting, terms and privacy before deployment. Places search, reverse geocoding, native Google SDKs, Google live maps and road ETA are pending. No Google credentials were available for testing.
