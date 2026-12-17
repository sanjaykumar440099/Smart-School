# Mobile localization

The mobile app reads src/assets/i18n/en.json and hi.json with ngx-translate. Settings → Language persists through Capacitor Preferences. English is the fallback. The language and theme are stored independently of the tenant hostname and session. To add a label, add the same key to both JSON files, then use TranslatePipe or the locale service. Keep teacher names, subject names and unlocalized school content as stored.

Dates and counts use Intl with en-IN or hi-IN. Date-only values use UTC to avoid moving a calendar day. Homework, announcements, materials, events and notifications use Hindi fields when supplied and fall back to the source text. The profile display name is school-specific. Existing parent portal strings are outside the teacher scope.

Run pnpm --filter @smart-school/mobile test and pnpm --filter @smart-school/mobile test:teacher. Check the Hindi screenshot in teacher-screens/hindi.png.

