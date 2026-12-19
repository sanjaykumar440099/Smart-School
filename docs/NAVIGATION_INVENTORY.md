# Original School Admin sidebar

Order follows the original Angular shell. Website tools are authenticated CMS links. Website access requires SCHOOL_ADMIN. Timetable uses staff management. Settings accepts either listed permission. The old academics group was accidentally nested under attendance visibility.

|Order|Parent|English|Hindi|Icon|Route|Module|Permission|
|---|---|---|---|---|---|---|---|
|1||Dashboard|डैशबोर्ड|house-door|dashboard|dashboard|school:dashboard:read|
|2||Students|विद्यार्थी|people|students|admissions|school:students:read|
|3||Teachers|शिक्षक|person-badge|staff|staff|school:staff:read|
|4||Academics|शैक्षणिक|mortarboard||admissions||
|5|academics|Academic Years|शैक्षणिक वर्ष|calendar3|academics/academic-years|admissions|school:students:read|
|6||Attendance|उपस्थिति|calendar-check|attendance|attendance|school:attendance:read|
|7||Fees|शुल्क|wallet2|fees|fees|school:fees:read|
|8||Billing|बिलिंग|credit-card-2-front|billing||school:billing:read|
|9||Exams|परीक्षाएँ|journal-check|examinations|examinations|school:exams:read|
|10||Homework|गृहकार्य|book|learning|learning|school:learning:read|
|11||Reports|रिपोर्ट|bar-chart|analytics|analytics|school:analytics:read|
|12||Notices|सूचनाएँ|megaphone|communications|communications|school:communications:read|
|13||Transport|परिवहन|bus-front|transport|transport|school:transport:manage|
|14||Library|पुस्तकालय|bookshelf|library|library|school:library:read|
|15||Inventory|भंडार|box|inventory|inventory|school:inventory:read|
|16||Settings|सेटिंग्स|gear|settings||school:branding:read or school:members:read|
|17||Timetable Management|समय सारणी प्रबंधन|calendar3||staff||
|18|timetable|Daily Routine|दैनिक दिनचर्या|clock|timetable/daily-routine|staff|school:staff:manage|
|19|timetable|Manage Periods|पीरियड प्रबंधन|clock|timetable/manage-periods|staff|school:staff:manage|
|20|timetable|Class Timetable|कक्षा की समय सारणी|clock|timetable/class-timetable|staff|school:staff:manage|
|21|timetable|Teacher Timetable|शिक्षक की समय सारणी|clock|timetable/teacher-timetable|staff|school:staff:manage|
|22|timetable|Assign Teachers|शिक्षक नियुक्त करें|clock|timetable/assign-teachers|staff|school:staff:manage|
|23|timetable|Teacher Availability|शिक्षक की उपलब्धता|clock|timetable/teacher-availability|staff|school:staff:manage|
|24|timetable|Substitute Teachers|स्थानापन्न शिक्षक|clock|timetable/substitute-teachers|staff|school:staff:manage|
|25|timetable|Teacher Workload|शिक्षक का कार्यभार|clock|timetable/teacher-workload|staff|school:staff:manage|
|26|timetable|Timetable Reports|समय सारणी की रिपोर्ट|clock|timetable/reports|staff|school:staff:manage|
|27||Website Management|वेबसाइट प्रबंधन|globe2||website||
|28|website|Website Dashboard|वेबसाइट डैशबोर्ड|window|website/dashboard|website||
|29|website|Website Appearance|वेबसाइट स्वरूप|window|website/appearance|website||
|30|website|Header Management|हेडर प्रबंधन|window|website/header|website||
|31|website|Result Settings|परीक्षा परिणाम सेटिंग|window|website/result-settings|website||
|32|website|Menu Management|मेनू प्रबंधन|window|website/menus|website||
|33|website|Banner Management|बैनर प्रबंधन|window|website/banners|website||
|34|website|Homepage Sections|मुखपृष्ठ अनुभाग|window|website/sections|website||
|35|website|Page Management|पृष्ठ प्रबंधन|window|website/pages|website||
|36|website|Principal’s Message|प्रधानाचार्य का संदेश|window|website/principal|website||
|37|website|School History|विद्यालय का इतिहास|window|website/history|website||
|38|website|Vision and Mission|दृष्टि और लक्ष्य|window|website/vision|website||
|39|website|Academics|शिक्षा|window|website/academics|website||
|40|website|Admissions|प्रवेश|window|website/admissions|website||
|41|website|Facilities|सुविधाएँ|window|website/facilities|website||
|42|website|Faculty Management|शिक्षक प्रबंधन|window|website/faculty|website||
|43|website|Gallery Management|गैलरी प्रबंधन|window|website/albums|website||
|44|website|Photos and Videos|फ़ोटो और वीडियो|window|website/media|website||
|45|website|News|समाचार|window|website/news|website||
|46|website|News and Events|समाचार और कार्यक्रम|window|website/events|website||
|47|website|Notice Board|सूचना पट्ट|window|website/notices|website||
|48|website|Achievements|उपलब्धियाँ|window|website/achievements|website||
|49|website|Testimonials|प्रशंसापत्र|window|website/testimonials|website||
|50|website|Statistics|आँकड़े|window|website/statistics|website||
|51|website|Downloads|डाउनलोड|window|website/downloads|website||
|52|website|Mandatory Disclosures|अनिवार्य प्रकटीकरण|window|website/disclosures|website||
|53|website|Important Links|महत्वपूर्ण लिंक|window|website/links|website||
|54|website|Footer Management|फुटर प्रबंधन|window|website/footer|website||
|55|website|Social Media|सोशल मीडिया|window|website/social|website||
|56|website|Contact Information|संपर्क जानकारी|window|website/contact|website||
|57|website|Admission Enquiries|प्रवेश पूछताछ|window|website/admission|website||
|58|website|Website Enquiries|वेबसाइट पूछताछ|window|website/enquiries|website||
|59|website|SEO Settings|एसईओ सेटिंग|window|website/seo|website||
|60|website|Preview Website|वेबसाइट पूर्वावलोकन|window|website/preview|website||
|61|website|Publish Website|वेबसाइट प्रकाशित करें|window|website/publish|website||
