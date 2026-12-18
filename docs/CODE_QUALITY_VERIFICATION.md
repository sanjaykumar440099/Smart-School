# Smart School quality verification

18 December 2026 · Node 24.20.0 · pnpm 12.27.0 · local development

## Findings

| Check | Earlier report | At task start | Final |
|---|---:|---:|---:|
| Workspace lint errors | 2 | 0 with 29 warnings | 0 errors and 0 warnings |
| API full project including tests | 26 | 1 different error | 0 |
| Mobile application and test projects | Unreported | 9 + 5 overlapping diagnostics | 0 |
| Worker integration | Unreported | 1 failed | 2 passed |

The original three affected specs already contained fixes in the working tree. To reproduce the earlier errors without replacing local changes, I used git show at edba753, ESLint with --stdin --stdin-filename for mobile and the TypeScript compiler host with the two historical database test sources in memory. They reproduced the earlier 2 and 26 errors. The current registry fixture is a separate later failure. No lint rules, strict checks or tests were disabled. No website feature or schema was implemented.

## Verification commands

Run pnpm lint from the repository root. This invokes the configured mobile ESLint and API and worker type-aware Oxlint. Web and School Lite have no separate lint scripts. The following PowerShell matrix shows the commands executed per workspace, grouped by purpose.

~~~powershell
pnpm lint
foreach ($app in 'api','worker','mobile','web','school-lite','database-clients','reporting') {
  $name = "@smart-school/$app"
  if ($app -in 'web','mobile','school-lite') {
    $configs = 'tsconfig.app.json','tsconfig.spec.json'
    pnpm --filter $name build --configuration=production
  } elseif ($app -in 'api','worker') {
    $configs = 'tsconfig.json','tsconfig.build.json'
    pnpm --filter $name build
    pnpm --filter $name test:e2e
  } else {
    $configs = 'tsconfig.json'
  }
  foreach ($config in $configs) {
    pnpm --filter $name exec tsc -p $config --noEmit --pretty false
  }
  if ($app -notin 'database-clients','reporting') {
    pnpm --filter $name test --watch=false
  }
}
git diff --check
~~~

The full API tsconfig includes test files omitted by the production config. Run worker integrations against an isolated test database.

| App | Unit | Integration |
|---|---:|---:|
| API | 86 | 2 |
| Worker | 11 | 2 |
| Web | 39 | — |
| School Lite | 42 | — |
| Mobile | 23 | — |
| Total | 201 | 4 |

All five builds passed. The mobile initial bundle was 1.11 MB, 112.66 kB over the 1 MB warning budget. The budget remains unchanged.

## Original errors and causes

### Mobile ESLint

~~~text
apps\mobile\src\app\features\teacher\timetable\pages\my-timetable\my-timetable.page.spec.ts
  1:10  error  'describe' is defined but never used         @typescript-eslint/no-unused-vars
  2:10  error  'MyTimetablePage' is defined but never used  @typescript-eslint/no-unused-vars

✖ 2 problems (2 errors, 0 warnings)
~~~

The unused imports in my-timetable.page.spec.ts had already been removed. The year-boundary assertion remains intact.

### API database test files

~~~text
apps/api/src/database/openbao-secret-store.spec.ts(11,8): error TS7016: Could not find a declaration file for module '../../../../packages/secret-store/src/index.mjs'. 'packages/secret-store/src/index.mjs' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(13,7): error TS7034: Variable 'credentialFiles' implicitly has type 'any[]' in some locations where its type cannot be determined.
apps/api/src/database/openbao-secret-store.spec.ts(15,22): error TS7006: Parameter 'fetch' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(37,19): error TS7006: Parameter 'status' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(49,19): error TS7005: Variable 'credentialFiles' implicitly has an 'any[]' type.
apps/api/src/database/openbao-secret-store.spec.ts(54,11): error TS7034: Variable 'calls' implicitly has type 'any[]' in some locations where its type cannot be determined.
apps/api/src/database/openbao-secret-store.spec.ts(55,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(55,39): error TS7006: Parameter 'init' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(69,12): error TS7005: Variable 'calls' implicitly has an 'any[]' type.
apps/api/src/database/openbao-secret-store.spec.ts(70,12): error TS7005: Variable 'calls' implicitly has an 'any[]' type.
apps/api/src/database/openbao-secret-store.spec.ts(74,12): error TS7005: Variable 'calls' implicitly has an 'any[]' type.
apps/api/src/database/openbao-secret-store.spec.ts(78,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(103,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(118,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(136,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(153,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(167,11): error TS7034: Variable 'paths' implicitly has type 'any[]' in some locations where its type cannot be determined.
apps/api/src/database/openbao-secret-store.spec.ts(168,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(168,39): error TS7006: Parameter 'init' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(175,12): error TS7005: Variable 'paths' implicitly has an 'any[]' type.
apps/api/src/database/openbao-secret-store.spec.ts(180,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(180,39): error TS7006: Parameter 'init' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(194,12): error TS18048: 'operationInit' is possibly 'undefined'.
apps/api/src/database/openbao-secret-store.spec.ts(197,34): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/openbao-secret-store.spec.ts(346,14): error TS7006: Parameter 'url' implicitly has an 'any' type.
apps/api/src/database/tenant-database-client-manager.service.spec.ts(34,88): error TS2345: Argument of type '{ connectionString: string; }' is not assignable to parameter of type 'SchoolDatabaseCredentials'.
  Type '{ connectionString: string; }' is missing the following properties from type 'SchoolDatabaseCredentials': databaseName, username, password
~~~

| Original spec and lines | Root cause and fix already present |
|---|---|
| openbao-secret-store.spec.ts 11 | TS7016. The relative .mjs path bypassed the package types. Use @smart-school/secret-store. |
| 13, 49, 54, 69, 70, 74, 167, 175 | TS7034 and TS7005. Cleanup paths, fetch calls and method pairs needed explicit string and tuple element types. |
| 15, 37, 55, 78, 103, 118, 136, 153, 168, 180, 197, 346 | TS7006. Type the fetch function and response status to contextualize all URL and options parameters, including both arguments at 55, 168 and 180. |
| 194 | TS18048. Captured request options can be undefined. The test checks the redirect value against manual, so missing options still fail. |
| tenant-database-client-manager.service.spec.ts 34 | TS2345. The credential mock needed databaseName, username and password in addition to connectionString. |

The previous fix exercises token refresh through the public get method. This audit also asserted the first login count and normalized strings, URLs and Requests in the OpenBao fetch mock.

## Current diagnostics and changes

~~~text
src/website/registry.spec.ts(56,44): error TS2322: Type '{ framing: string; motion?: undefined; focus?: undefined; accentColor?: undefined; } | { motion: string; framing?: undefined; focus?: undefined; accentColor?: undefined; } | { focus: string; framing?: undefined; motion?: undefined; accentColor?: undefined; } | { ...; }' is not assignable to type 'Record<string, string | number>'.
  Type '{ framing: string; motion?: undefined; focus?: undefined; accentColor?: undefined; }' is not assignable to type 'Record<string, string | number>'.
    Property 'motion' is incompatible with index signature.
      Type 'undefined' is not assignable to type 'string | number'.
pnpm.cmd : Error: ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL
At line:2 char:265
+ ... log=Join-Path $out "$name.txt";& pnpm.cmd @paramsList *> $log;$result ...
+                                    ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: (Error: ERR_PNPM...EXEC_FIRST_FAIL:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 

  × "pnpm recursive exec" failed in apps\api
~~~

In apps/api/src/website/registry.spec.ts the array inferred a union with optional undefined properties. A Block['style'][] annotation now supplies the correct contextual type and retains every invalid-input assertion. Only test code changed for this feature.

~~~text
src/app/app.config.ts(2,36): error TS6059: File 'apps/web/src/app/core/auth/session.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via '../../../web/src/app/core/auth/session.service' from file 'apps/mobile/src/app/app.config.ts'
    Imported via './session.service' from file 'apps/web/src/app/core/auth/auth.interceptor.ts'
    Imported via '../../../../web/src/app/core/auth/session.service' from file 'apps/mobile/src/app/core/mobile-session.guard.ts'
    Imported via '../../../../web/src/app/core/auth/session.service' from file 'apps/mobile/src/app/pages/login.page.ts'
    Imported via '../../../core/auth/session.service' from file 'apps/web/src/app/features/parent/pages/parent-portal.page.ts'
    Imported via '../../../../../web/src/app/core/auth/session.service' from file 'apps/mobile/src/app/features/teacher/teacher-store.service.ts'
src/app/app.config.ts(10,33): error TS6059: File 'apps/web/src/app/core/auth/auth.interceptor.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
src/app/app.routes.ts(14,14): error TS6059: File 'apps/web/src/app/features/parent/pages/parent-portal.page.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
src/app/core/services/mobile-tenant.service.ts(5,37): error TS6059: File 'apps/web/src/app/core/tenant/tenant-config.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via '../../../../../web/src/app/core/tenant/tenant-config.service' from file 'apps/mobile/src/app/core/services/mobile-tenant.service.ts'
    Imported via '../../../web/src/app/core/tenant/tenant-config.service' from file 'apps/mobile/src/app/app.config.ts'
    Imported via '../../../../web/src/app/core/tenant/tenant-config.service' from file 'apps/mobile/src/app/pages/login.page.ts'
../web/src/app/core/tenant/tenant-branding.service.ts(3,29): error TS6059: File 'apps/web/src/environments/environment.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via '../../../environments/environment' from file 'apps/web/src/app/core/tenant/tenant-branding.service.ts'
    Imported via '../../../environments/environment' from file 'apps/web/src/app/core/auth/session.service.ts'
    Imported via '../../../environments/environment' from file 'apps/web/src/app/core/auth/auth.interceptor.ts'
../web/src/app/core/tenant/tenant-branding.service.ts(8,8): error TS6059: File 'apps/web/src/app/core/tenant/tenant-branding.model.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
../web/src/app/core/tenant/tenant-config.service.ts(5,39): error TS6059: File 'apps/web/src/app/core/tenant/tenant-branding.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via './tenant-branding.service' from file 'apps/web/src/app/core/tenant/tenant-config.service.ts'
    Imported via '../../../../web/src/app/core/tenant/tenant-branding.service' from file 'apps/mobile/src/app/pages/login.page.ts'
    Imported via '../../../../../web/src/app/core/tenant/tenant-branding.service' from file 'apps/mobile/src/app/features/teacher/teacher-store.service.ts'
../web/src/app/features/parent/pages/parent-portal.page.ts(1,37): error TS6059: File 'apps/web/src/app/features/parent/services/parent-portal.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
../web/src/app/features/parent/services/parent-portal.service.ts(2,34): error TS6059: File 'apps/web/src/app/core/http/api-client.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
pnpm.cmd : Error: ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL
At line:2 char:265
+ ... log=Join-Path $out "$name.txt";& pnpm.cmd @paramsList *> $log;$result ...
+                                    ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: (Error: ERR_PNPM...EXEC_FIRST_FAIL:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 

  × "pnpm recursive exec" failed in apps\mobile
src/app/core/services/mobile-tenant.service.ts(5,37): error TS6059: File 'apps/web/src/app/core/tenant/tenant-config.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via '../../../../../web/src/app/core/tenant/tenant-config.service' from file 'apps/mobile/src/app/core/services/mobile-tenant.service.ts'
    Imported via '../../../../web/src/app/core/tenant/tenant-config.service' from file 'apps/mobile/src/app/pages/login.page.ts'
src/app/features/teacher/teacher-store.service.ts(5,32): error TS6059: File 'apps/web/src/app/core/auth/session.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via '../../../../../web/src/app/core/auth/session.service' from file 'apps/mobile/src/app/features/teacher/teacher-store.service.ts'
    Imported via '../../../../web/src/app/core/auth/session.service' from file 'apps/mobile/src/app/pages/login.page.ts'
src/app/features/teacher/teacher-store.service.ts(6,39): error TS6059: File 'apps/web/src/app/core/tenant/tenant-branding.service.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via '../../../../../web/src/app/core/tenant/tenant-branding.service' from file 'apps/mobile/src/app/features/teacher/teacher-store.service.ts'
    Imported via './tenant-branding.service' from file 'apps/web/src/app/core/tenant/tenant-config.service.ts'
    Imported via '../../../../web/src/app/core/tenant/tenant-branding.service' from file 'apps/mobile/src/app/pages/login.page.ts'
../web/src/app/core/auth/session.service.ts(5,29): error TS6059: File 'apps/web/src/environments/environment.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
  The file is in the program because:
    Imported via '../../../environments/environment' from file 'apps/web/src/app/core/auth/session.service.ts'
    Imported via '../../../environments/environment' from file 'apps/web/src/app/core/tenant/tenant-branding.service.ts'
../web/src/app/core/tenant/tenant-branding.service.ts(8,8): error TS6059: File 'apps/web/src/app/core/tenant/tenant-branding.model.ts' is not under 'rootDir' 'apps/mobile'. 'rootDir' is expected to contain all source files.
pnpm.cmd : Error: ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL
At line:2 char:265
+ ... log=Join-Path $out "$name.txt";& pnpm.cmd @paramsList *> $log;$result ...
+                                    ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: (Error: ERR_PNPM...EXEC_FIRST_FAIL:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 

  × "pnpm recursive exec" failed in apps\mobile
~~~

The 14 TS6059 diagnostics share a cause. Mobile imports web authentication, HTTP, tenant, parent and environment sources. apps/mobile/tsconfig.json declares their shared apps directory as rootDir, fixing the compilation hierarchy without changing strictness, includes or exclusions.

### Worker integration

apps/worker/test/app.e2e-spec.ts:22:8 reported “expected 200 OK, got 404 Not Found”. The worker boots a Nest application context with no HTTP controller. The HTTP test now asserts the exact 404 body for GET / instead of the obsolete Hello World scaffold. A second test checks stale-job recovery, startup ordering and the provisioning and reporting queries. A Prisma test double prevents the real pollers from processing jobs. Each test closes its app.

### Initial lint warnings and files modified

Paths are relative to apps/api/src. Exact locations follow.

- students/students.service.ts, attendance/attendance.service.ts and examinations/dto/create-exam-schedule.dto.ts had unused imports.
- schools/platform-console.service.ts selected an unused secret reference. The listing now omits it at query time and settlement creation maps validated fields explicitly.
- auth/auth.service.ts, auth/school-access-token.guard.ts, public/public.service.ts and schools/school-registration.service.ts had redundant slash escapes inside character classes.
- communications/communications.service.ts wrapped a single tenant operation in Promise.all. Directly awaiting it preserves the concurrent reads inside.
- fees/fees.service.ts and timetable/schedule.service.ts spread class instances. The code now maps the DTO fields for pending invoices, routines, periods, plans, timetable entries, substitutions and exceptions explicitly.
- database/openbao-secret-store.spec.ts used String on potential Request objects, which can yield a generic string. It now reads the actual URL.

~~~text
apps/api lint: src/attendance/attendance.service.ts:2:15: warning eslint(no-unused-vars): Type 'Prisma' is imported but never used. help: Consider removing this import.
apps/api lint: src/auth/auth.service.ts:300:11: warning eslint(no-useless-escape): Unnecessary escape character '/' help: Replace `\/` with `/`.
apps/api lint: src/auth/school-access-token.guard.ts:99:9: warning eslint(no-useless-escape): Unnecessary escape character '/' help: Replace `\/` with `/`.
apps/api lint: src/communications/communications.service.ts:68:34: warning unicorn(no-single-promise-in-promise-methods): Wrapping single-element array with `Promise.all()` is unnecessary. help: Either use the value directly, or switch to `Promise.resolve(…)`.
apps/api lint: src/database/openbao-secret-store.spec.ts:104:18: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:119:18: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:137:18: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:154:18: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:169:26: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:170:21: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:182:18: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:198:14: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:347:16: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:56:26: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:57:21: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/database/openbao-secret-store.spec.ts:79:18: warning typescript(no-base-to-string): 'url' may use Object's default stringification format ('[object Object]') when stringified. help: Consider picking a property (e.g. `user.name`), using a formatter (or `JSON.stringify`), or implementing a custom `toString()`/`toLocaleString()` on the type.
apps/api lint: src/examinations/dto/create-exam-schedule.dto.ts:1:78: warning eslint(no-unused-vars): Identifier 'MaxLength' is imported but never used. help: Consider removing this import.
apps/api lint: src/fees/fees.service.ts:453:42: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
apps/api lint: src/public/public.service.ts:168:9: warning eslint(no-useless-escape): Unnecessary escape character '/' help: Replace `\/` with `/`.
apps/api lint: src/schools/platform-console.service.ts:295:74: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
apps/api lint: src/schools/platform-console.service.ts:49:15: warning eslint(no-unused-vars): Variable 'databaseSecretRef' is declared but never used. Unused variables should start with a '_'. help: Consider removing this declaration.
apps/api lint: src/schools/school-registration.service.ts:416:9: warning eslint(no-useless-escape): Unnecessary escape character '/' help: Replace `\/` with `/`.
apps/api lint: src/students/students.service.ts:7:15: warning eslint(no-unused-vars): Type 'AuthenticatedSchoolRequest' is imported but never used. help: Consider removing this import.
apps/api lint: src/timetable/schedule.service.ts:107:7: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
apps/api lint: src/timetable/schedule.service.ts:179:7: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
apps/api lint: src/timetable/schedule.service.ts:250:22: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
apps/api lint: src/timetable/schedule.service.ts:292:20: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
apps/api lint: src/timetable/schedule.service.ts:63:7: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
apps/api lint: src/timetable/schedule.service.ts:92:20: warning typescript(no-misused-spread): Using the spread operator on class instances will lose their class prototype.
~~~

## Browser and database verification

The existing apps/mobile/e2e/website.mjs login and navigation smoke assertions ran in Chrome. A temporary copy used web port 4201 instead of 4200, School Lite 4300 and API calls routed to an isolated Nest instance on 3099. The temporary PostgreSQL instance on 15439 held copies of the platform and Green Valley databases. The original smoke script was unchanged. Its unpublished fallback simulates a 404. Data-writing teacher and website authoring scenarios were outside the login and navigation regression.

~~~text
green-valley-school.localhost published and isolated
maple-grove-demo.localhost published and isolated
website-riverbank-demo.localhost published and isolated
teacher-lab.localhost published and isolated
sunrise-public-school.localhost published and isolated
4201 branded unpublished fallback and login
4300 branded unpublished fallback and login
platform authenticated
School workspace, Branding and Domains passed
school authenticated
School content workspace passed
~~~

Platform pg_dump COPY rows were sorted and SHA-256 hashed per table before and after verification. The historical website.dump was read via pg_restore --data-only and each row checked against current data projected onto the original columns. No archive was restored over the source database.

~~~text
Platform tables 34 rows 1799
"Website" 5 original rows, identical: 5
"WebsiteAsset" 200 original rows, identical: 200
"WebsiteAssignment" 5 original rows, identical: 5
"WebsiteEnquiry" 50 original rows, identical: 50
"WebsiteVersion" 5 original rows, identical: 5
Platform tables 34 rows 1799
All platform rows identical
~~~

## Final command exit codes

~~~text
worker-tsconfig.json 0
worker-tsconfig.build.json 0
web-tsconfig.app.json 0
web-tsconfig.spec.json 0
school-lite-tsconfig.app.json 0
school-lite-tsconfig.spec.json 0
api-unit 0
lint-final 0
api-integration 0
worker-unit 0
worker-integration 0
final-api-tsconfig.json 0
api-build 0
worker-build 0
final-api-tsconfig.build.json 0
web-unit 0
final-worker-tsconfig.json 0
final-worker-tsconfig.build.json 0
web-build 0
final-web-tsconfig.app.json 0
final-web-tsconfig.spec.json 0
final-school-lite-tsconfig.app.json 0
final-school-lite-tsconfig.spec.json 0
school-lite-build 0
final-mobile-tsconfig.app.json 0
final-mobile-tsconfig.spec.json 0
mobile-unit 0
final-database-clients-tsconfig.json 0
mobile-build 0
final-reporting-tsconfig.json 0
school-lite-unit 0
~~~
