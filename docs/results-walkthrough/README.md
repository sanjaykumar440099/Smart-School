# Online examination results

This walkthrough uses the local Green Valley demonstration tenant and the Royal Heritage School layout. It contains fictional records. Never commit local credential files or screenshots of real families.

## Repeat the workflow

1. Open [School Admin → Website Management → Result Settings](http://greenvalley.localhost:4300/school/website/result-settings). Enable online results and menu visibility. Select completed exams, set a start and optional end, choose print and download permissions, and save. Unit Test 2 is still in marks entry. Configure bilingual headings and footers. Use authorized signature and seal files only.

![Exam publication controls](01-completed-exams.png)
![Saved settings](03-settings-saved.png)

2. In Website Management → Menus, add Results, set both labels, arrange the item and save the draft. In this demo News is a child of Events. Keep the school's existing destinations when editing a different site.

![Menu editor](04-menus.png)

3. In [Super Admin Website Builder](http://localhost:4201/platform/website-builder?school=greenvalley&layout=royal-heritage-school) open the existing layout. For a fresh setup create a page with slug `results`. Drag Student Result Checker into it. Set the heading and appearance, then inspect the preview. On Home use the button variant to link to Results. Save the layout and assign it to the intended demo tenant. The demo already has these blocks.

![Builder](05-builder.png)
![Results page](06-create-page.png)
![Checker](07-checker.png)
![Preview](08-preview-checker.png)
![Home shortcut](09-home-button.png)
![Assignment](11-assigned.png)

4. Return to School Admin. Preview and publish the school website. On the [public website](http://greenvalley.localhost:4201/) hover Events or tap its mobile control to reach the submenu. Select Results.

![School preview](12-school-preview.png)
![Publication](13-publish.png)
![Public menu](14-navigation.png)

5. On [Results](http://greenvalley.localhost:4201/results) select 2026–2027, Annual Examination, Class 8, Section A. Enter 101 or GV-8A-101. Use rahul.sharma@example.test and the value of `parent` from `%USERPROFILE%\.smart-school-results-local.json`. Verify, select Aarav Sharma from the two linked children and click View Result. The second parent neha.joshi@example.test uses the key `other` and has no access to Aarav.

![Results form](15-results.png)
![Linked children after verification](16-parent-verified.png)
![Browser report](17-marksheet.png)

6. Download the [English PDF](Aarav-English.pdf), use Print Marksheet for A4, then select हिन्दी and download the [Hindi PDF](Aarav-Hindi.pdf). Compare the six marks 85, 90, 95, 88, 82 and 96 with the browser report. The total is 536/600, 89.33%, A2, passed and promoted. Attendance is 24/25 days. Names and free-text remarks retain the source language.

![Print media preview](18-print-preview.png)
![Hindi result](19-hindi.png)

7. Open the QR link on the same development machine. The address uses a local hostname. The verification page confirms issuance and the document reference. It does not disclose the child or authenticate individual marks on an edited copy.

![Verification](20-verify.png)
![Mobile menu](21-mobile-menu.png)
![Mobile search](22-mobile-results.png)
![Mobile report](23-mobile-card.png)

## Browser and access checks

Headed Chrome with Playwright exercised the builder, CMS, publication and parent flows. Direct denial checks used the browser request context with the corresponding session. The layout was created through the UI.

| Case | Observed |
| --- | --- |
| Invalid roll | [Unavailable](24-invalid.png), HTTP 404 |
| Another parent requesting Aarav | View and PDF both 404 |
| Different school host | View and PDF both 401 |
| No parent token | PDF 401 |
| Session older than five minutes | View and PDF both 401 |
| Unit Test 2 | Omitted from exam options, direct view 404 |
| Roll 106 | [Withheld without marks](25-withheld.png), PDF 404 |
| Other Class 8 A outcomes | [103 failed](case-103.png), [104 absent](case-104.png), [105 compartment](case-105.png) |
| Mobile | 390 px viewport, 366 px report, no horizontal overflow |
| PDFs | Both rendered as one A4 page. Both QR codes decoded. The Hindi link opened the verification page. |

The extra demo guardian uses the `email` and `password` fields in `%USERPROFILE%\.smart-school-result-scenarios-local.json` for rolls 103–106.

## Operations

[Swagger UI](http://localhost:3000/api/docs) lists seven operations under Online results. [Screenshot](26-swagger.png). Parent authentication uses the existing school login. The UI discards the refresh session and keeps the short-lived access token in memory. The server independently checks parent role, portal permission, tenant, family link, enrollment, publication, exam completion and withholding. Disabling online results revokes existing QR tokens. Print controls cannot prevent operating-system screenshots.

Apply the school Prisma migrations 20261218163000_online_results and 20261219043000_authorized_report_photo to each school database before deploying the updated client. The demo migration was local only. These add enrollment roll numbers, ResultSettings, ReportDecision including an optional authorized image, and ReportVerification with hashed tokens. Existing examination marks and grade bands remain authoritative. Access events use SchoolAuditLog. Supply only approved report photos as base64 PNG, JPEG or WebP data URLs up to 140,000 characters on the corresponding decision. The photo setting also needs to be enabled.

Use Node 24 and pnpm, run `pnpm db:generate:school` and `pnpm --filter @smart-school/database-clients build`. Provide Chrome or set CHROMIUM_PATH to a compatible executable on the API host. Serve the public site and its /api paths together with the verified tenant hostname.

For an empty local builder lab only, from apps/api run `node scripts/seed-results.mjs --local-test --populate` then `node scripts/seed-results.mjs --local-test --scenarios`. Do not run fixture scripts on customer databases. The demo has 200 students across classes 1–10, sections A and B, four exams, six subjects, 4,800 mark records and 5,000 attendance entries.


## Final verification on 19 December 2026

Production builds passed for web and school-lite with Angular production configuration and for the API with Nest. The focused Vitest runs passed 13 API tests for results, websites and examinations, 9 web tests for public sites, components and the builder, and 3 School Admin website management tests. API type-aware Oxlint for src/results and git diff --check passed. These were targeted checks.

The rebuilt API accepted the admission number, rendered the same total in Chrome, issued another PDF and returned to the form after View Another Result. Keyboard testing confirmed Enter opened Events, Tab reached its overview and Escape closed the submenu and returned focus. The public navigation order is Home, About Us, Academics, Admissions, Facilities, Gallery, Events, Results, Contact Us and Login.

No physical printer, production deployment, real student photograph or signed school asset was used. The current exam model provides subject totals. Separate theory, practical, internal assessment, CGPA and grace-mark breakdowns are unavailable. Ranks require published source values. Verification uses existing parent credentials.
