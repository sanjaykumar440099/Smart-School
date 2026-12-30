# School attendance and pickup location rollout

## Before teachers sign in

1. Back up the platform and every school database. Rehearse deployment on staging. Apply platform migration 20261230120000_teacher_staff_binding and school migration 20261230090000_teacher_check_in to the corresponding databases, including the school provisioning template. Deploy the updated API, School Admin and mobile clients together. Older mobile versions lack the GPS payload and register revision fields.
2. Sign in as School Admin. In Teachers & Staff, verify the employee number, person and account email. Choose **Create or link teacher login** on each existing teacher profile. This links an active teacher membership without resetting its password. Existing unlinked accounts cannot access teacher data until confirmed. Resolve mismatched emails or duplicate accounts before linking. New teacher memberships store the staff ID at creation. Changing an email does not move the link.
3. In Attendance → Students select the academic year and section. Choose an active assigned subject teacher and enter the homeroom. **Save class teacher** updates the section’s homeroom for the year. Rooms must be unique per year. An existing homeroom teacher must also have a subject assignment. Without a homeroom, a sole assigned active teacher can take the register. Multiple teachers require an explicit owner. Other assigned teachers can read the register, as can administrators. Updates require the latest saved version and a reason for changes. Corrections are audited immediately. There is no separate principal approval queue.
4. Confirm school coordinates in Transport. Set working days in the active school routine and record school-wide holidays in the calendar. If multiple active routines overlap, a working day on any one of them counts. With no effective routine, Monday through Friday applies.
5. In Attendance → Staff enable teacher check-in. It starts disabled. The suggested 08:00 IST start and 30 minutes allow check-ins up to but excluding 08:30. Choose 1–240 minutes ending by midnight.

## Daily operations

Teachers tap **Mark me present** on the mobile dashboard. A fresh location is requested only on that action. The server compares the submitted position with the school's campus. The distance plus reported uncertainty must be within 150 m. Accuracy must be 50 m or better and the fix no more than 60 seconds old. The check-in record does not store coordinates. Device coordinates can be spoofed and do not independently prove physical presence.

Scheduled school-wide holidays and non-working days close regular self-service. In today's staff roster a school administrator can authorize an individual exception even on a closed day or with regular check-in disabled. It starts immediately and ends by midnight. Revoking it leaves any regular window intact. An exception cannot override approved leave or the campus check. The administrator can mark staff manually if GPS fails. Review these exceptions before payroll.

In Transport, confirm the school location first. Search by place or coordinates or choose **Pin pickup here** at the stop. GPS readings worse than 50 m are rejected. Inspect the draft pin, move it to the correct boarding side and confirm it before saving. If GPS is denied or inaccurate, use manual placement. Have a driver verify each boarding location in person.

## Local verification

The API build and 158 API tests passed. Ten targeted Angular tests passed across mobile and school-lite. Six deployment safety tests passed. After generating both Prisma clients and building the database clients and API, run `node scripts/test-teacher-attendance.cjs` with Docker running. The script uses disposable platform and school databases. It covers both migration chains, teacher identity after email reuse, register ownership, stale writes, correction reasons, location rejection, holiday exceptions, duplicate check-ins, audit and leave.

Production was not changed. Still required before release are staging with existing accounts, mobile permission tests on an actual handset, live Maps and Places searches, and physical validation of pickup locations. This review covers attendance and pickup editing only.
