# Simulator

Set NODE_ENV to development and TRANSPORT_SIMULATION to true before starting the API with a local platform database. Under Tracking select an active trip with at least two mapped stops. Each click advances a simulated fix along the stop sequence. These are straight-line samples. The browser test also uses Chrome's simulated geolocation.

For the automated demo, start the services described in [the runbook](TRANSPORT_MANAGEMENT.md) and run the following from the root. Choose an unused local trip hour for the current day.

```powershell
$env:DEMO_TRIP_HOUR='13'
node apps/api/scripts/smart-transport.local.mjs --schedule
```

The test creates a local trip, records attendance for the fictional manifest and uses temporary local accounts. It requires installed Chrome. A failed run may leave an active trip. Inspect Trips before repeating and omit --schedule to resume. Do not run against a shared or live database.
