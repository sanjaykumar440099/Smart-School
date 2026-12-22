# Transport API

[Swagger](http://localhost:3000/api/docs) · [OpenAPI](http://localhost:3000/api/docs/openapi.json). Use the school session bearer token and verified tenant host. Paths are relative to /api/v1/school/transport.

| Method | Path | Purpose |
|---|---|---|
| GET | admin, operations, students/:id | School overview, trip data, student transport |
| POST | admin/vehicles, admin/routes, admin/allocations | Register vehicle, route and student |
| POST | drivers, conductors, staff-allocations | Link staff and rides |
| POST | stops/:id, routes/:id/plan, route-preview | Times, fare, Google road calculation |
| POST | trips | Create a scheduled passenger manifest |
| GET | crew | Today's assigned trips |
| GET / POST | trips/:id | Read manifest or change status |
| POST | attendance/:id | Record one rider's transition |
| POST | trips/:id/location | Assigned driver phone reading |
| POST | trips/:id/simulate | Explicit local development only |
| POST | trips/:id/sos | Alert the school inbox |
| GET | live, trips/:id/history | Scoped active positions or management history |
| POST | stream-ticket | One-use socket credential |
| GET | portal, portal/activity | Family allocation, attendance and notices |
| POST | portal/requests, requests/:id | Submit or review a request |
| POST | records, records/:id/file | Store a vehicle record or upload a document |

Position fields are lat, lng, accuracy in metres, speed in km/h, optional heading and measuredAt as an ISO timestamp. Stale, implausible and out-of-trip samples fail validation. No public GPS endpoint.
