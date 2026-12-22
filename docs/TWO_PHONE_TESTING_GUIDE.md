# Two-phone acceptance test

1. Use a private staging network, a verified test-school DNS hostname and a certificate trusted by both devices. Serve the development API and Socket.IO upgrade path on the same HTTPS origin. Set the mobile build environment apiUrl to that origin plus /api/v1. Never use localhost on the phones to reach a laptop. Verify the actual build environment before installation.
2. Configure the school domain and separate temporary memberships. The driver staff ID must match the trip and the parent must be linked to one passenger. Use a separate helper session for attendance. Do not share tokens.
3. Install a signed test build. Select the test school on both devices. Sign in as driver on phone 1 and parent on phone 2. Verify no map data before departure.
4. With the vehicle stationary, grant permissions and start the trip. Have a passenger operate the test equipment. Compare reading times at rest and after movement. Lock the driver phone for ten minutes, then repeat with the app minimized. Verify the visible location indicator and continuing updates.
5. Disable connectivity briefly and restore it. Verify timestamps, gaps and duplicate rejection. Test denied permissions. Check another family cannot access the trip.
6. Mark boarding and drop-off through the helper session. Check the parent inbox, map removal, completion and that tracking ceases. Revoke all test credentials afterwards.

Physical Android and iOS checks are pending. A successful browser run cannot verify these steps.
