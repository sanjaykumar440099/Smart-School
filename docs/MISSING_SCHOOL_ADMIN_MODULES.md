# School ERP capability review

The 30 requested categories contain 334 feature names. This checklist maps requests to their nearest current ERP workspace. A shared workspace can provide a form, report, field or tab without offering a dedicated page. These mappings do not certify every business operation. A separate teacher, parent or platform feature does not establish a School Admin workflow.

## C · Existing API without a corresponding School Lite editor

Timetable Exceptions has list, create, update and delete handlers under /api/v1/school/schedule/exceptions in apps/api/src/timetable/schedule.controller.ts. No corresponding School Lite editor was found. Implement an authorized editor and register its route before linking it.

## D · Missing functionality

Five entire requested categories have no dedicated School Admin workflow in either tier in this review. They are Finance and Accounts, Hostel Management, Certificate Management, Health and Medical, and Help and Support. Fee transactions are distinct from accounting. Platform support and infrastructure health checks are distinct from school help desk and medical records.

Across all categories, 165 individual requests have no dedicated workflow identified. This includes partial domains and specialized dashboards. It is not a count of missing backend services. For example, SectionHomeroom and StaffLeaveRequest exist in Prisma, but database models alone do not provide user-facing workflows.

## Classification by requested feature

A indicates an existing destination or a related area inside that workspace. B identifies the newly exposed admission form. C identifies a specific missing editor. D indicates no corresponding standalone workflow found. F indicates an alias consolidated with another operation. Website tools are detailed in the [verified link map](GREEN_VALLEY_MENU_MAPPING.md). Student ID cards are accessed from a selected student. The school shell presents identity and sign-out actions.

### 01. DASHBOARD

|Requested feature|Class|Location or finding|
|---|---|---|
|Overview|A|Dashboard|
|Today's Activities|A|Dashboard|
|Quick Actions|A|Dashboard|
|Analytics|A|Reports|

### 02. SCHOOL MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|School Profile|A|Settings|
|School Information|A|Settings|
|Academic Year|A|Academic Years|
|School Settings|A|Settings|
|School Branding|A|Settings|
|School Documents|D|No dedicated ERP workflow located|
|Holiday Calendar|A|Notices|

### 03. ADMISSION MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Admission Dashboard|D|No dedicated ERP workflow located|
|Admission Enquiries|A|Website Management|
|Online Applications|D|No dedicated ERP workflow located|
|New Admission|B|New admission|
|Application Verification|D|No dedicated ERP workflow located|
|Admission Approval|D|No dedicated ERP workflow located|
|Admission List|A|Students|
|Admission Reports|A|Reports|

### 04. STUDENT MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Student Dashboard|A|Students|
|All Students|A|Students|
|Add Student|F|New admission|
|Student Profile Search|A|Students|
|Student Import|D|No dedicated ERP workflow located|
|Student Promotion|D|No dedicated ERP workflow located|
|Class Transfer|D|No dedicated ERP workflow located|
|Student Categories|D|No dedicated ERP workflow located|
|Student Groups|D|No dedicated ERP workflow located|
|Student Documents|A|Students|
|Student ID Cards|A|Students|
|Alumni|D|No dedicated ERP workflow located|
|Inactive Students|D|No dedicated ERP workflow located|
|Student Reports|A|Reports|

### 05. PARENT MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Parent List|A|Settings|
|Add Parent|A|Students|
|Guardian Management|A|Settings|
|Parent Student Mapping|A|Settings|
|Parent Login Management|A|Settings|
|Parent Communication|A|Notices|

### 06. TEACHER MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Teacher Dashboard|D|No dedicated ERP workflow located|
|All Teachers|A|Teachers|
|Add Teacher|A|Teachers|
|Teacher Qualifications|D|No dedicated ERP workflow located|
|Teacher Documents|D|No dedicated ERP workflow located|
|Teacher Subject Mapping|A|Teachers|
|Teacher Class Mapping|A|Teachers|
|Class Teacher Assignment|D|No dedicated ERP workflow located|
|Teacher Workload|D|No dedicated ERP workflow located|
|Teacher Timetable|A|Timetable Management|
|Teacher Attendance|A|Attendance|
|Teacher Reports|A|Timetable Management|

### 07. STAFF AND HR MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Staff Dashboard|A|Teachers|
|Staff Directory|A|Teachers|
|Add Staff|A|Teachers|
|Departments|D|No dedicated ERP workflow located|
|Designations|D|No dedicated ERP workflow located|
|Staff Documents|D|No dedicated ERP workflow located|
|Staff Attendance|A|Attendance|
|Leave Types|D|No dedicated ERP workflow located|
|Leave Applications|D|No dedicated ERP workflow located|
|Leave Approval|D|No dedicated ERP workflow located|
|Leave Balance|D|No dedicated ERP workflow located|
|Payroll|D|No dedicated ERP workflow located|
|Salary Structure|D|No dedicated ERP workflow located|
|Salary Slips|D|No dedicated ERP workflow located|
|Staff Reports|D|No dedicated ERP workflow located|

### 08. ACADEMIC MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Academic Dashboard|D|No dedicated ERP workflow located|
|Academic Sessions|A|Academic Years|
|Classes|A|Students|
|Sections|A|Students|
|Subjects|A|Teachers|
|Subject Groups|D|No dedicated ERP workflow located|
|Class Subject Mapping|A|Teachers|
|Classrooms|D|No dedicated ERP workflow located|
|Curriculum|D|No dedicated ERP workflow located|
|Syllabus|D|No dedicated ERP workflow located|
|Lesson Plans|D|No dedicated ERP workflow located|
|Academic Calendar|A|Notices|
|Academic Reports|D|No dedicated ERP workflow located|

### 09. TIMETABLE MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Timetable Dashboard|D|No dedicated ERP workflow located|
|Daily School Routine|A|Timetable Management|
|School Working Days|A|Timetable Management|
|Manage Periods|A|Timetable Management|
|Class Timetable|A|Timetable Management|
|Create Timetable|A|Timetable Management|
|Teacher Timetable|A|Timetable Management|
|Teacher Availability|A|Timetable Management|
|Assign Teachers|A|Timetable Management|
|Substitute Teachers|A|Timetable Management|
|Special Classes|D|No dedicated ERP workflow located|
|Teacher Workload|A|Timetable Management|
|Timetable Exceptions|C|Server capability only|
|Timetable Reports|A|Timetable Management|

### 10. ATTENDANCE MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Attendance Dashboard|D|No dedicated ERP workflow located|
|Student Attendance|A|Attendance|
|Mark Attendance|A|Attendance|
|Class-wise Attendance|A|Attendance|
|Student-wise Attendance|A|Attendance|
|Teacher Attendance|A|Attendance|
|Staff Attendance|A|Attendance|
|Attendance Corrections|A|Attendance|
|Monthly Attendance|A|Attendance|
|Absentee Reports|D|No dedicated ERP workflow located|
|Attendance Reports|A|Attendance|

### 11. HOMEWORK AND ASSIGNMENTS

|Requested feature|Class|Location or finding|
|---|---|---|
|Homework Dashboard|D|No dedicated ERP workflow located|
|Create Homework|A|Homework|
|Homework List|A|Homework|
|Homework Submissions|A|Homework|
|Homework Evaluation|D|No dedicated ERP workflow located|
|Create Assignment|A|Homework|
|Assignment List|A|Homework|
|Assignment Submissions|A|Homework|
|Assignment Evaluation|D|No dedicated ERP workflow located|
|Study Materials|A|Homework|
|Homework Reports|D|No dedicated ERP workflow located|

### 12. EXAMINATION MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Examination Dashboard|D|No dedicated ERP workflow located|
|Examination Types|A|Exams|
|Create Examination|A|Exams|
|Examination List|A|Exams|
|Examination Schedule|A|Exams|
|Subject Marks Configuration|A|Exams|
|Grading System|A|Exams|
|Admit Cards|D|No dedicated ERP workflow located|
|Marks Entry|A|Exams|
|Marks Verification|D|No dedicated ERP workflow located|
|Result Processing|A|Exams|
|Result Approval|D|No dedicated ERP workflow located|
|Publish Results|D|No dedicated ERP workflow located|
|Student Results|A|Exams|
|Report Cards|A|Exams|
|Marksheet Templates|D|No dedicated ERP workflow located|
|Result Settings|A|Website Management|
|Merit List|D|No dedicated ERP workflow located|
|Examination Reports|A|Reports|

### 13. FEES MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Fees Dashboard|D|No dedicated ERP workflow located|
|Fee Categories|A|Fees|
|Fee Heads|D|No dedicated ERP workflow located|
|Fee Structure|A|Fees|
|Assign Fees|A|Fees|
|Fee Installments|D|No dedicated ERP workflow located|
|Fee Collection|A|Fees|
|Online Payments|D|No dedicated ERP workflow located|
|Payment History|A|Fees|
|Payment Receipts|A|Fees|
|Pending Fees|A|Fees|
|Fee Defaulters|D|No dedicated ERP workflow located|
|Discounts and Concessions|A|Fees|
|Scholarships|D|No dedicated ERP workflow located|
|Late Fee Rules|D|No dedicated ERP workflow located|
|Fee Refunds|A|Fees|
|Fee Reminders|D|No dedicated ERP workflow located|
|Fee Reports|A|Fees|

### 14. FINANCE AND ACCOUNTS

|Requested feature|Class|Location or finding|
|---|---|---|
|Finance Dashboard|D|No dedicated ERP workflow located|
|Income Categories|D|No dedicated ERP workflow located|
|Income Management|D|No dedicated ERP workflow located|
|Expense Categories|D|No dedicated ERP workflow located|
|Expense Management|D|No dedicated ERP workflow located|
|Chart of Accounts|D|No dedicated ERP workflow located|
|Bank Accounts|D|No dedicated ERP workflow located|
|Transactions|D|No dedicated ERP workflow located|
|Cash Book|D|No dedicated ERP workflow located|
|Ledger|D|No dedicated ERP workflow located|
|Profit and Loss|D|No dedicated ERP workflow located|
|Balance Sheet|D|No dedicated ERP workflow located|
|Financial Reports|D|No dedicated ERP workflow located|

### 15. LIBRARY MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Library Dashboard|A|Library|
|Book Categories|D|No dedicated ERP workflow located|
|Books|A|Library|
|Add Book|A|Library|
|Authors|D|No dedicated ERP workflow located|
|Publishers|D|No dedicated ERP workflow located|
|Library Members|D|No dedicated ERP workflow located|
|Issue Books|A|Library|
|Return Books|A|Library|
|Reserved Books|D|No dedicated ERP workflow located|
|Overdue Books|D|No dedicated ERP workflow located|
|Library Fines|D|No dedicated ERP workflow located|
|Library Reports|D|No dedicated ERP workflow located|

### 16. TRANSPORT MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Transport Dashboard|D|No dedicated ERP workflow located|
|Vehicles|A|Transport|
|Drivers|A|Transport|
|Transport Routes|A|Transport|
|Pickup Points|A|Transport|
|Student Transport Assignment|A|Transport|
|Transport Fees|D|No dedicated ERP workflow located|
|Vehicle Tracking|D|No dedicated ERP workflow located|
|Vehicle Maintenance|D|No dedicated ERP workflow located|
|Fuel Management|D|No dedicated ERP workflow located|
|Transport Reports|D|No dedicated ERP workflow located|

### 17. HOSTEL MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Hostel Dashboard|D|No dedicated ERP workflow located|
|Hostels|D|No dedicated ERP workflow located|
|Room Types|D|No dedicated ERP workflow located|
|Rooms|D|No dedicated ERP workflow located|
|Room Allocation|D|No dedicated ERP workflow located|
|Hostel Students|D|No dedicated ERP workflow located|
|Hostel Attendance|D|No dedicated ERP workflow located|
|Mess Management|D|No dedicated ERP workflow located|
|Hostel Fees|D|No dedicated ERP workflow located|
|Visitor Management|D|No dedicated ERP workflow located|
|Hostel Reports|D|No dedicated ERP workflow located|

### 18. INVENTORY MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Inventory Dashboard|D|No dedicated ERP workflow located|
|Item Categories|D|No dedicated ERP workflow located|
|Items|A|Inventory|
|Suppliers|A|Inventory|
|Purchase Orders|A|Inventory|
|Stock Management|A|Inventory|
|Issue Items|A|Inventory|
|Return Items|A|Inventory|
|Asset Management|D|No dedicated ERP workflow located|
|Inventory Reports|A|Inventory|

### 19. COMMUNICATION

|Requested feature|Class|Location or finding|
|---|---|---|
|Communication Dashboard|D|No dedicated ERP workflow located|
|Announcements|A|Notices|
|Notice Board|A|Notices|
|Circulars|A|Notices|
|Push Notifications|D|No dedicated ERP workflow located|
|SMS Management|D|No dedicated ERP workflow located|
|Email Management|D|No dedicated ERP workflow located|
|WhatsApp Management|D|No dedicated ERP workflow located|
|Message Templates|D|No dedicated ERP workflow located|
|Parent Communication|A|Notices|
|Teacher Communication|D|No dedicated ERP workflow located|
|Communication History|A|Notices|

### 20. EVENTS AND ACTIVITIES

|Requested feature|Class|Location or finding|
|---|---|---|
|Event Calendar|A|Notices|
|Create Event|A|Notices|
|Event List|A|Notices|
|School Activities|D|No dedicated ERP workflow located|
|Competitions|D|No dedicated ERP workflow located|
|Sports Activities|D|No dedicated ERP workflow located|
|Student Achievements|A|Website Management|
|Awards|D|No dedicated ERP workflow located|
|Event Reports|D|No dedicated ERP workflow located|

### 21. WEBSITE MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Website Dashboard|A|Website Management|
|Website Appearance|A|Website Management|
|Header Management|A|Website Management|
|Menu Management|A|Website Management|
|Banner Management|A|Website Management|
|Homepage Sections|A|Website Management|
|Page Management|A|Website Management|
|About School|A|Website Management|
|Principal's Message|A|Website Management|
|Academics|A|Website Management|
|Admissions|A|Website Management|
|Facilities|A|Website Management|
|Faculty|A|Website Management|
|Media Library|A|Website Management|
|Gallery Management|A|Website Management|
|News and Events|A|Website Management|
|Notice Board|A|Website Management|
|Achievements|A|Website Management|
|Testimonials|A|Website Management|
|Downloads|A|Website Management|
|Result Settings|A|Website Management|
|Footer Management|A|Website Management|
|Social Media|A|Website Management|
|Contact Information|A|Website Management|
|Admission Enquiries|A|Website Management|
|Website Enquiries|A|Website Management|
|SEO Settings|A|Website Management|
|Preview Website|A|Website Management|
|Publish Website|A|Website Management|
|Version History|A|Website Management|

### 22. CERTIFICATE MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Certificate Templates|D|No dedicated ERP workflow located|
|Generate Certificate|D|No dedicated ERP workflow located|
|Transfer Certificate|D|No dedicated ERP workflow located|
|Character Certificate|D|No dedicated ERP workflow located|
|Bonafide Certificate|D|No dedicated ERP workflow located|
|Migration Certificate|D|No dedicated ERP workflow located|
|Achievement Certificate|D|No dedicated ERP workflow located|
|Issued Certificates|D|No dedicated ERP workflow located|

### 23. FRONT OFFICE

|Requested feature|Class|Location or finding|
|---|---|---|
|Reception Dashboard|D|No dedicated ERP workflow located|
|Visitor Management|D|No dedicated ERP workflow located|
|Appointment Management|D|No dedicated ERP workflow located|
|Phone Call Logs|D|No dedicated ERP workflow located|
|Enquiry Management|A|Website Management|
|Gate Pass|D|No dedicated ERP workflow located|
|Complaint Management|D|No dedicated ERP workflow located|
|Front Office Reports|D|No dedicated ERP workflow located|

### 24. HEALTH AND MEDICAL

|Requested feature|Class|Location or finding|
|---|---|---|
|Student Health Records|D|No dedicated ERP workflow located|
|Medical History|D|No dedicated ERP workflow located|
|Vaccination Records|D|No dedicated ERP workflow located|
|Health Checkups|D|No dedicated ERP workflow located|
|Medical Incidents|D|No dedicated ERP workflow located|
|Emergency Contacts|D|No dedicated ERP workflow located|

### 25. REPORTS AND ANALYTICS

|Requested feature|Class|Location or finding|
|---|---|---|
|Student Reports|A|Reports|
|Teacher Reports|D|No dedicated ERP workflow located|
|Attendance Reports|A|Reports|
|Academic Reports|D|No dedicated ERP workflow located|
|Examination Reports|A|Reports|
|Result Analysis|A|Reports|
|Fee Reports|A|Fees|
|Financial Reports|D|No dedicated ERP workflow located|
|Transport Reports|D|No dedicated ERP workflow located|
|Library Reports|D|No dedicated ERP workflow located|
|Staff Reports|D|No dedicated ERP workflow located|
|Custom Reports|D|No dedicated ERP workflow located|
|Export Reports|A|Reports|

### 26. USER AND ACCESS MANAGEMENT

|Requested feature|Class|Location or finding|
|---|---|---|
|Users|A|Settings|
|Add User|A|Settings|
|Roles|D|No dedicated ERP workflow located|
|Permissions|D|No dedicated ERP workflow located|
|Role Permission Mapping|D|No dedicated ERP workflow located|
|User Role Assignment|A|Settings|
|Login History|D|No dedicated ERP workflow located|
|Active Sessions|D|No dedicated ERP workflow located|
|Audit Logs|D|No dedicated ERP workflow located|

### 27. SUBSCRIPTION AND BILLING

|Requested feature|Class|Location or finding|
|---|---|---|
|Current Subscription|A|Billing|
|Available Modules|D|No dedicated ERP workflow located|
|Plan Details|A|Billing|
|Subscription History|D|No dedicated ERP workflow located|
|Invoices|A|Billing|
|Payment History|D|No dedicated ERP workflow located|

### 28. SETTINGS

|Requested feature|Class|Location or finding|
|---|---|---|
|General Settings|A|Settings|
|School Preferences|A|Settings|
|Academic Settings|A|Students|
|Attendance Settings|D|No dedicated ERP workflow located|
|Examination Settings|D|No dedicated ERP workflow located|
|Fee Settings|D|No dedicated ERP workflow located|
|Notification Settings|D|No dedicated ERP workflow located|
|Email Settings|D|No dedicated ERP workflow located|
|SMS Settings|D|No dedicated ERP workflow located|
|Payment Gateway Settings|D|No dedicated ERP workflow located|
|Language Settings|A|School shell|
|Security Settings|D|No dedicated ERP workflow located|
|System Preferences|D|No dedicated ERP workflow located|

### 29. HELP AND SUPPORT

|Requested feature|Class|Location or finding|
|---|---|---|
|Help Center|D|No dedicated ERP workflow located|
|User Guide|D|No dedicated ERP workflow located|
|Raise Support Ticket|D|No dedicated ERP workflow located|
|My Tickets|D|No dedicated ERP workflow located|
|Contact Support|D|No dedicated ERP workflow located|

### 30. MY ACCOUNT

|Requested feature|Class|Location or finding|
|---|---|---|
|My Profile|A|School shell|
|Edit Profile|D|No dedicated ERP workflow located|
|Change Password|D|No dedicated ERP workflow located|
|Security Preferences|D|No dedicated ERP workflow located|
|Logout|A|School shell|
