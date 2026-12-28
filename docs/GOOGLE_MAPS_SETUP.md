# School Admin transport maps

Open **Transport Management → Route Management → Create route** or edit a route. No additional sidebar entry is required. The school needs the transport module and the transport-road entitlement for road computation. Route managers need school:transport:manage. Only users with school:fees:manage may change fares or apply student discounts.

## Google Cloud setup

1. In the [Google Cloud console](https://console.cloud.google.com/projectcreate) create a project, select the organization and give it a recognizable name. Keep development and production in separate projects. In Billing, link an active billing account to each project.
2. Open APIs & Services → Library. Enable **Maps JavaScript API**, **Places API (New)**, **Geocoding API** and **Routes API**. Do not enable Directions or legacy Places for this workflow.
3. In Google Maps Platform → Map Management, [create a JavaScript map ID](https://developers.google.com/maps/documentation/javascript/map-ids/get-map-id). Use this ID for Advanced Markers. The existing Angular editor loads the official Google JavaScript loader with the stable quarterly channel.
4. In APIs & Services → Credentials create three separate keys. Edit each immediately, apply both application and API restrictions, and save. See [Google's key security guidance](https://developers.google.com/maps/api-security-best-practices).
   - **Browser** — choose Websites. For development allow http://green-valley-school.localhost:4300/* and http://localhost:4300/* if needed. Add other approved local hosts explicitly. For production use the exact HTTPS School Admin origin, for example https://admin.example.edu/*, or an owned and controlled wildcard such as https://*.example.edu/* for managed subdomains. Add approved unrelated custom domains separately. Restrict APIs to Maps JavaScript API and Places API (New). This key is intentionally visible in browser requests.
   - **Routing server** — choose IP addresses. Allow the backend's outgoing public IP or NAT address. Restrict to Routes API.
   - **Geocoding server** — same IP restriction, only Geocoding API. For local tests use the development machine's public egress IP, not the private LAN address. Keep these keys out of Angular, browser logs and source control.
5. Under each API's Quotas & System Limits, set editable daily and per-minute limits appropriate for traffic. Count previews after edits and one more Routes call on save. In Billing → Budgets & alerts create a project-scoped budget, choose your amount and recipients, and set actual and forecast notifications, for example 50%, 80% and 100%. [Budget alerts](https://docs.cloud.google.com/billing/docs/how-to/budgets) do not enforce a spending cap. See [Routes quotas](https://developers.google.com/maps/documentation/routes/usage-and-billing).
6. Review provider terms for your account and region before enabling real use. Publish the required terms, privacy notices and attribution. School addresses, stop names and coordinates are saved as operational school records after confirmation. Only save data you have rights to retain. Place IDs can be stored. Encoded route persistence defaults off. Enable it only with explicit rights and appropriate retention controls. Review [Routes policies](https://developers.google.com/maps/documentation/routes/policies), [Places](https://developers.google.com/maps/documentation/javascript/place-autocomplete-data) and [Geocoding policies](https://developers.google.com/maps/documentation/geocoding/policies). No administrator geolocation is sent to the school API just for displaying the blue marker.

## Configure and run locally

Use the repository root private .env for local development and the API runtime secret store for a deployed environment. Keep the entries in .env.example empty. The previous GOOGLE_ROUTES_SERVER_KEY is accepted as a fallback.

    GOOGLE_MAPS_BROWSER_API_KEY=
    GOOGLE_MAPS_MAP_ID=
    GOOGLE_ROUTES_API_KEY=
    GOOGLE_GEOCODING_API_KEY=
    GOOGLE_ROUTES_STORE_GEOMETRY=false

Apply the additive school migration 20261228090000_transport_places to the intended school databases before using the new client. From the repository root verify all tenant connection targets are local before running pnpm db:migrate:schools. The migration has already run on this machine's 14 local school databases. Restart the backend after changing environment values. Run the following in separate PowerShell windows.

    $env:NODE_ENV = 'development'
    pnpm dev:api

    pnpm dev:school-lite:local

Open [School Admin](http://green-valley-school.localhost:4300/school/transport/routes) and [Swagger](http://localhost:3000/api/docs). Production requires HTTPS. Geolocation requires a secure context such as localhost or HTTPS and browser permission.

## Verify

- GET /api/v1/school/transport/map-config returns the restricted browser key, map ID and server capability flags for a signed-in transport manager. Server credentials must never appear in this response.
- Current location is optional. Deny permission to test manual selection. On a school without a campus, use the current location, search, or click the map and then explicitly confirm. POST /api/v1/school/transport/campus saves the school pin once.
- Search in English or Hindi. Suggestions are restricted to India with a school-area bias. Select a result, edit the stop, and enter a time and fee. Click the map for a second point. POST /api/v1/school/transport/reverse-geocode can return no address. Type your own in that case.
- Drag and reorder points. POST /api/v1/school/transport/route-preview should return driving distance, minutes and an encoded path from school through up to 25 stops and back. The editor never requests optimization. A missing road entitlement, billing or a key restriction can prevent preview. Check the response in DevTools and Cloud metrics. Never paste keys into logs.
- Select an active bus with an assigned driver. Save through POST /api/v1/school/transport/routes/save. Reload and edit. In Student Allocation choose the bus and pickup point, verify the fee and any authorized discount, save and check monthly fee records.
- Without a browser key the development build uses Leaflet, OpenStreetMap tiles and previously saved stops. Tile requests disclose the viewed area to the tile provider. This mode cannot verify Google search, reverse geocoding or routes. Production does not use this fallback.

[Local browser evidence and coverage](transport-map/README.md)
