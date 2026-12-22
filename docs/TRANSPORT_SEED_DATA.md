# Local fixtures

The [runbook](TRANSPORT_MANAGEMENT.md) checks local Docker identity and Green Valley metadata before seeding. The seed supplies ten vehicles, twelve drivers, eight routes, forty stops, 200 student allocations, 15 staff riders and thirty days of trip history. Static records use deterministic IDs. The optional --qa-pupil adds one unassigned demo pupil. Browser tests add records beyond these counts.

The --crew option sets up transport.driver@demo.invalid, transport.helper@demo.invalid and transport.parent@demo.invalid. They are disabled outside automated tests. The browser harness generates temporary passwords in memory and disables the accounts and revokes refresh tokens in cleanup. No reusable demo password is stored here. After an interrupted test verify account status before another run.
