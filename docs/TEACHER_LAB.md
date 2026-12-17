# Ionic teacher test school

Open [Sahyadri Public School](http://teacher-lab.localhost:8100/login) with the local API on port 3000. Use teacher@example.com and the development password supplied to the seed. The host selects the school. The server selects the Teacher role. See the [verified counts and API results](TEACHER_LAB_RESULTS.md) and [Chrome dashboard](teacher-screens/rahul-dashboard.png).

## Run locally

Use the existing Smart-School development environment with dependencies, generated Prisma clients, the built worker, local secret store, migrated platform DB and standard permissions. The lab requires Docker container smart-school-platform-db-1 on 127.0.0.1 port 15432. Keep outbound delivery disabled. The scripts insert in-app records directly and enqueue no notification deliveries.

~~~powershell
Set-Location -LiteralPath 'E:\my projects\Smart-School'
docker compose up -d platform-db
$env:TEACHER_LAB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Teacher lab password' -AsSecureString)).Password
node apps/api/scripts/teacher-lab/seed.mjs --local-test
node apps/api/scripts/teacher-lab/verify.mjs --local-test
~~~

Run the API with pnpm dev:api and the mobile app with ionic serve from apps/mobile in separate terminals if needed. Use the same password on every run. The verification script requires the API and checks the local tenant ID before logging in. It exercises live writes and expects the baseline dataset. Run it before manual edits and without concurrent use. It removes disposable tasks, submissions, marks and attendance, restores the empty teacher profile and password, and leaves normal audit and session history. Repeated password tests may hit the API throttle. The verifier waits and retries once.

## Test scenarios

- Rahul Sharma, TCH001, teaches Mathematics and Science in 6-A, 7-A, 8-A, 8-B and 9-A. Check both subjects in each section. Switch to 8-B for pending attendance on a working day. Use the previous working day to see a completed register.
- Review published and overdue work, evaluate pending submissions and inspect the exam in marks entry. Half the marks for each of its schedules are open. Two exams are complete and two are upcoming.
- Leena Kapoor, teacher10@teacher-lab.example.test, has no assignments. Meera Iyer, teacher2@teacher-lab.example.test, has different assignments. Their local password is the secondary field in the private ownership manifest at $HOME/.ionic-teacher-lab-v1.json. Never commit or share that file.
- The 20 student leave requests belong to 8-A. They can be inspected in PostgreSQL. Swagger has no teacher leave workflow. School announcements remain visible to unassigned teachers.

## Safety and refresh

The scripts check the local Docker PostgreSQL cluster identifier, database names, tenant marker, verified domain and provisioning metadata. Provisioning uses the existing worker and migrations. No new tables are created beyond those migrations. School and platform writes use separate transactions. Keep the manifest for repeat runs. A repeat on 17 December 2026 added zero rows across all fixture tables and zero accounts. A cleanup and reseed was also tested before API validation.

Dates follow Asia/Kolkata. Rerunning builds a rolling 30-working-day window and preserves earlier attendance. Weekends and lab holidays have no register. Dates move for unchanged generated tasks and events. Clean the lab before changing academic years. Existing accounts with conflicting identities or passwords are rejected.

## Remove generated records

With the same environment variable set, run only when finished testing.

~~~powershell
node apps/api/scripts/teacher-lab/seed.mjs --local-test --cleanup --confirm-teacher-lab
Remove-Item Env:TEACHER_LAB_PASSWORD
~~~

Cleanup checks hashes and refuses edited or untracked school records. Review any conflicts manually. It removes generated school fixtures and their dedicated accounts and memberships. It retains the tenant shell, domain, database, roles, configuration, provisioning metadata and audit history. It never drops a database.

## Coverage limits

The schema has no weekly teacher timetable, periods, formal class-teacher mapping, teacher leave or balances, separate academic terms, staff qualification fields, student roll or address fields, assignment file attachments or separate result-publication state. Class teacher 8-A is a designation only. Study materials link to NCERT. Marks and grade bands support performance checks. Exam scheduling avoids duplicate teacher and section slots. No teaching periods were inferred from examinations. Search, pagination and every mobile screen were not tested interactively. The browser check covered login, dashboard counts and reload.
