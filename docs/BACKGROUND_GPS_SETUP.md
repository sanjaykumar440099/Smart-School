# Background GPS

The Ionic app registers @capacitor-community/background-geolocation 2.0.1 with Capacitor 9. Android has fine/coarse location, notification and foreground location service declarations and uses the legacy bridge. iOS has location usage descriptions and background location mode.

Run pnpm --filter @smart-school/mobile build with an approved test environment, then pnpm --filter @smart-school/mobile exec cap sync android or cap sync ios on macOS. Inspect the merged Android manifest and grant notification permission in device settings. Verify location consent and the visible tracking indicator before travelling.

A maximum of 24 recent readings is buffered in memory and retried on the next fix. There is no durable offline queue. Process termination, permission revocation, locked-screen operation and platform battery behavior require physical testing. Do not rely on this build for safety monitoring.
