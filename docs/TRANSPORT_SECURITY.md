# Security review

Existing JWT, active membership and verified host checks precede tenant database access. Tracking depends on the transport entitlement. Crew queries use per-school employee links. Parent coordinates require both a guardian link and an eligible passenger on a running trip. Live events are invalidations only. Location writes validate bounds, accuracy, timestamp, minimum interval and apparent movement. Simulation requires development mode, the explicit flag and a local database.

Pending security acceptance includes cross-tenant adversarial tests, guardian revocation during a trip, lost-device handling, native storage review, signed QR rotation, managed identity binding, location retention, traffic limits, provider privacy and end-to-end consent review. Do not enable production tracking before review.
