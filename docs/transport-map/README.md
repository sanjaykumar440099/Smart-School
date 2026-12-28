# Route editor browser walkthrough

Chrome via Playwright at green-valley-school.localhost:4300, with the local Nest API and PostgreSQL. The location was simulated, including a permission-denied run. The development map shows OpenStreetMap tiles and saved stops. These images are not live Google results.

| Step | Screenshot |
| --- | --- |
| Open Create route, allow simulated location and keep the saved school pin | [Current location](01-location.png) |
| Search Gomti among stored stops | [Suggestions](02-local-search.png) |
| Select a result and enter the stop details | [Pickup form](03-pickup.png) |
| Click the map for a second stop, drag a pin and reorder the list | [Numbered pins](04-markers.png) |
| Save Map QA Loop 28 and refresh | [Saved list](05-saved.png) |
| Edit and check the retained times and fee | [Reopened route](06-reopened.png) |
| Switch to Hindi at 390 × 844 | [Mobile layout](07-mobile-hi.png) · [Bottom sheet](07-mobile-pickup.png) |
| Switch theme and test location denial | [Light appearance](07-light.png) · [Permission denied](08-denied.png) |
| Select QA North Gate for the synthetic student and apply ₹50 discount | [Allocation](09-allocation.png) |

The local test created a demo bus, driver, route, two stops, one synthetic student TR-MAP-QA-28 and a test allocation. Database verification found one transport invoice per month at ₹450 from December 2026 to March 2027. Test administrator accounts were disabled and their refresh tokens revoked. Existing assignments were left in place.

The local-only script **node apps/api/scripts/map-qa.local.mjs --local-test** requires Chrome, a running development API and school-lite, the existing local Green Valley demo data, a saved school pin, Gomti suggestions, and the test student enrolled. It creates demo data when missing and skips already saved route and allocation creation on repeat runs. Use only in this local demo database.

Google road distance, travel duration and a generated road screenshot remain unverified without Google credentials and billing. No simulated road image was substituted. See [setup instructions](../GOOGLE_MAPS_SETUP.md).
