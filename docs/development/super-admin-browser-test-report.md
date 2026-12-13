# Super Admin browser verification

Date: 13 December 2026. Browser: Chrome through Playwright, isolated headless profile. Local web: http://localhost:4200. Desktop: 1440 ? 900; mobile viewport: 390 ? 844.

Result: 20 checks passed. No browser runtime exceptions were captured. Temporary local accounts, school, plan, tickets and their audit records were cleaned up. No real school notifications or financial transactions were submitted.

| Check | Result |
|---|---|
| Login and dashboard cards | PASS |
| Session survives browser refresh | PASS |
| Sidebar expands and collapses | PASS |
| School pencil opens editable form and saves | PASS |
| Registration wizard opens with consistent navigation | PASS |
| Create subscription plan in Settings | PASS |
| Support ticket reply and resolve | PASS |
| Open billing | PASS |
| Open finance | PASS |
| Open finance/subscription-invoices | PASS |
| Open finance/ledger | PASS |
| Open users | PASS |
| Open health | PASS |
| Open audit | PASS |
| Open notifications | PASS |
| Open transport | PASS |
| Mobile dashboard and vertical scrolling | PASS |
| PLATFORM_SUPPORT login and route restriction | PASS |
| PLATFORM_BILLING login and route restriction | PASS |
| No browser runtime exceptions | PASS |

## Evidence

Screenshots and machine-readable results: `C:\Users\MW-Sanjay\AppData\Local\Temp\smart-school-browser-tests\results-1797161586379`.

Desktop and mobile dashboard screenshots were visually inspected. The first run failed to locate the address input using a DOM name selector; the test was corrected to use its accessible label. The school edit/save check then passed and database persistence was confirmed.

## Scope limits

Page-open checks validate route rendering and visible alerts; they do not exercise every action on those pages. Registration was tested through opening its wizard, not provisioning a new school database. Invoice issuance, partial/full payment recording, notification delivery/read in a school inbox, and full expiry/renewal scenarios still need dedicated browser scenarios. No browser failure found in the completed scenarios remains unresolved.

## Repeat

Install Playwright in `%TEMP%/smart-school-browser-tests` and ensure Chrome, local API, web and database are running. Run `node apps/api/scripts/verify-super-admin-browser.mjs`. The script generates temporary credentials and does not print passwords or tokens.
