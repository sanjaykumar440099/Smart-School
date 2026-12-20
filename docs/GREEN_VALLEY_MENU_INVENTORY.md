# Green Valley before configuration

Local database, revision 7. The verified host green-valley-school.localhost resolves to d47ba3ae-ca94-427d-9aa3-87fbc4bbeff2. SCHOOL_ADMIN role eb5bd9dc-7944-4b9b-beee-e659bd219ad7. Basic plan 29b0cb3b-bd89-42d3-81f0-ef9384146b9b, trial expired 2026-12-19T00:00:00.000Z. Only Billing and Settings were visible. [Initial screen](green-valley-navigation/01-before.png)

## School assignments

dashboard enabled, staff enabled, fees enabled, examinations enabled, learning enabled, portal enabled, communications enabled, transport enabled, library enabled, inventory enabled, admissions disabled, analytics disabled, attendance disabled

## Existing role grants

school:analytics:manage, school:analytics:read, school:attendance:manage, school:attendance:read, school:audit:read, school:billing:read, school:branding:read, school:branding:update, school:communications:manage, school:communications:message, school:communications:read, school:dashboard:read, school:exams:manage, school:exams:read, school:fees:manage, school:fees:read, school:fees:refund:approve, school:fees:refund:request, school:inventory:manage, school:inventory:read, school:learning:manage, school:learning:read, school:library:manage, school:library:read, school:members:manage, school:members:read, school:portal:manage, school:portal:read, school:staff:manage, school:staff:read, school:students:manage, school:students:read, school:transport:manage, school:transport:read

## Full platform catalog before seeding

|Key|Parent|English|Hindi|Icon|Route|Enabled and shown|School restriction|
|---|---|---|---|---|---|---|---|
dashboard||Dashboard|डैशबोर्ड|house-door|dashboard|true|
students||Students|विद्यार्थी|people|students|true|
staff||Teachers|शिक्षक|person-badge|staff|true|
lab.tools||Campus tools|विद्यालय उपकरण|building||true|
academics||Academics|शैक्षणिक|mortarboard||true|
academics.academic-years|academics|Academic Years|शैक्षणिक वर्ष|calendar3|academics/academic-years|true|
attendance||Attendance|उपस्थिति|calendar-check|attendance|true|
fees||Fees|शुल्क|wallet2|fees|true|
billing||Billing|बिलिंग|credit-card-2-front|billing|true|
examinations||Exams|परीक्षाएँ|journal-check|examinations|true|
learning||Homework|गृहकार्य|book|learning|true|
analytics||Reports|रिपोर्ट|bar-chart|analytics|true|
communications||Notices|सूचनाएँ|megaphone|communications|true|
transport||Transport|परिवहन|bus-front|transport|true|
library||Library|पुस्तकालय|bookshelf|library|true|
inventory||Inventory|भंडार|box|inventory|true|
settings||Settings|सेटिंग्स|gear|settings|true|
timetable||Timetable Management|समय सारणी प्रबंधन|calendar3||true|
timetable.daily-routine|timetable|Daily Routine|दैनिक दिनचर्या|clock|timetable/daily-routine|true|
timetable.manage-periods|timetable|Manage Periods|पीरियड प्रबंधन|clock|timetable/manage-periods|true|
timetable.class-timetable|timetable|Class Timetable|कक्षा की समय सारणी|clock|timetable/class-timetable|true|
timetable.teacher-timetable|timetable|Teacher Timetable|शिक्षक की समय सारणी|clock|timetable/teacher-timetable|true|
timetable.assign-teachers|timetable|Assign Teachers|शिक्षक नियुक्त करें|clock|timetable/assign-teachers|true|
timetable.teacher-availability|timetable|Teacher Availability|शिक्षक की उपलब्धता|clock|timetable/teacher-availability|true|
timetable.substitute-teachers|timetable|Substitute Teachers|स्थानापन्न शिक्षक|clock|timetable/substitute-teachers|true|
timetable.teacher-workload|timetable|Teacher Workload|शिक्षक का कार्यभार|clock|timetable/teacher-workload|true|
timetable.reports|timetable|Timetable Reports|समय सारणी की रिपोर्ट|clock|timetable/reports|true|
website||Website Management|वेबसाइट प्रबंधन|globe2||true|
website.dashboard|website|Website Dashboard|वेबसाइट डैशबोर्ड|window|website/dashboard|true|
website.appearance|website|Website Appearance|वेबसाइट स्वरूप|window|website/appearance|true|
website.header|website|Header Management|हेडर प्रबंधन|window|website/header|true|
website.result-settings|website|Result Settings|परीक्षा परिणाम सेटिंग|window|website/result-settings|true|
website.menus|website|Menu Management|मेनू प्रबंधन|window|website/menus|true|
website.banners|website|Banner Management|बैनर प्रबंधन|window|website/banners|true|
website.sections|website|Homepage Sections|मुखपृष्ठ अनुभाग|window|website/sections|true|
website.pages|website|Page Management|पृष्ठ प्रबंधन|window|website/pages|true|
website.principal|website|Principal’s Message|प्रधानाचार्य का संदेश|window|website/principal|true|
website.history|website|School History|विद्यालय का इतिहास|window|website/history|true|
website.vision|website|Vision and Mission|दृष्टि और लक्ष्य|window|website/vision|true|
website.academics|website|Academics|शिक्षा|window|website/academics|true|
website.admissions|website|Admissions|प्रवेश|window|website/admissions|true|
website.facilities|website|Facilities|सुविधाएँ|window|website/facilities|true|
website.faculty|website|Faculty Management|शिक्षक प्रबंधन|window|website/faculty|true|
website.albums|website|Gallery Management|गैलरी प्रबंधन|window|website/albums|true|
website.media|website|Photos and Videos|फ़ोटो और वीडियो|window|website/media|true|
website.news|website|News|समाचार|window|website/news|true|
website.events|website|News and Events|समाचार और कार्यक्रम|window|website/events|true|
website.notices|website|Notice Board|सूचना पट्ट|window|website/notices|true|
website.achievements|website|Achievements|उपलब्धियाँ|window|website/achievements|true|
website.testimonials|website|Testimonials|प्रशंसापत्र|window|website/testimonials|true|
website.statistics|website|Statistics|आँकड़े|window|website/statistics|true|
website.downloads|website|Downloads|डाउनलोड|window|website/downloads|true|
website.disclosures|website|Mandatory Disclosures|अनिवार्य प्रकटीकरण|window|website/disclosures|true|
website.links|website|Important Links|महत्वपूर्ण लिंक|window|website/links|true|
website.footer|website|Footer Management|फुटर प्रबंधन|window|website/footer|true|
website.social|website|Social Media|सोशल मीडिया|window|website/social|true|
website.contact|website|Contact Information|संपर्क जानकारी|window|website/contact|true|
website.admission|website|Admission Enquiries|प्रवेश पूछताछ|window|website/admission|true|
website.enquiries|website|Website Enquiries|वेबसाइट पूछताछ|window|website/enquiries|true|
website.seo|website|SEO Settings|एसईओ सेटिंग|window|website/seo|true|
website.preview|website|Preview Website|वेबसाइट पूर्वावलोकन|window|website/preview|true|
website.publish|website|Publish Website|वेबसाइट प्रकाशित करें|window|website/publish|true|
lab.directory|lab.tools|Student directory|विद्यार्थी सूची|people|students|true|a3564450-585f-46c4-80b5-66a0f8098800

Registered destinations without a menu: students.new. The student ID card needs a student ID and stays contextual. The portal module is for families. No standalone ERP destination is registered for it.
