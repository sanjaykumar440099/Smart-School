# Local teacher setup

Use the repository Node 24 toolchain, pnpm 12, Docker Desktop and Chrome. The commands assume the existing migrated local platform and Maple Grove demo tenant. See DATABASE_SEED.md for verification and credentials.

```powershell
Set-Location -LiteralPath 'E:\my projects\Smart-School'
pnpm install --frozen-lockfile
docker compose up -d platform-db
node apps/api/scripts/seed-teacher-demo.mjs --local-demo
pnpm dev:api
```

In another PowerShell window at the repository root run:

```powershell
pnpm --filter @smart-school/mobile start
```

Visit http://maple-grove-demo.localhost:8100/login. The tenant subdomain is required for browser login. The dev API is http://localhost:3000/api/v1. The Angular build replaces the shared web environment with apps/mobile/src/environments/environment.ts or environment.prod.ts. Confirm that the deployed HTTPS URL has a trusted certificate, the new APIs, native CORS origins, and the verified tenant domain. A local demo account does not exist in production.

## Native

From apps/mobile run pnpm build and pnpm exec cap sync. On Android use Android Studio with SDK 37 and a compatible JDK, or run .\gradlew.bat assembleDebug in the android folder. For iOS open the generated App project with pnpm exec cap open ios on macOS and configure signing in Xcode. These are development projects, without release signing.

To use the local API on a connected Android emulator or phone, use adb reverse tcp:3000 tcp:3000 and run pnpm exec ng build --configuration development followed by pnpm exec cap sync android before building the debug APK. Cleartext localhost is allowed only by the debug manifest. For iOS Simulator, use a trusted development API reachable from the Mac. Physical devices without ADB reverse require a trusted HTTPS API reachable from the device. Enter the school domain without scheme, path or port. For local testing use maple-grove-demo.localhost. Switch school from login. The selected hostname persists after logout. Browser users continue to use the URL.

Always rebuild production assets and sync before distribution. Do not publish a debug APK.

